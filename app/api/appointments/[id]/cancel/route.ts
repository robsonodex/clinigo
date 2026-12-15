import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
/**
 * POST /api/appointments/[appointmentId]/cancel
 * Cancel an appointment with optional refund
 */
import { type NextRequest } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { handleApiError, NotFoundError, ForbiddenError, BadRequestError, UnauthorizedError } from '@/lib/utils/errors'
import { successResponse } from '@/lib/utils/responses'
import { cancelAppointmentSchema } from '@/lib/validations/appointment'
import { createRefund } from '@/lib/services/mercadopago'
import { sendCancellationNoticeEmail, isEmailConfigured } from '@/lib/services/email'
import {
    recordAppointmentPatientQueue,
    updateQueueEmailDeliveryStatus,
} from '@/lib/services/appointment-notifications'
// WhatsApp API removida - usar compartilhamento manual via WhatsAppShareButton
import { formatDateBR } from '@/lib/utils/date'

// Force Node.js runtime for nodemailer and mercadopago support
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteParams {
    params: Promise<{ id: string }>
}

export const POST = withAxiom(async (request: AxiomRequest, { params }: RouteParams) => {
    try {
        const { id: appointmentId } = await params

        const supabase = await createClient() as any
        const { data: { user: authUser }, error: authError } = await supabase.auth.getUser()
        if (authError || !authUser) {
            throw new UnauthorizedError('Autenticação obrigatória para cancelar agendamento')
        }

        const adminClient = createServiceRoleClient() as any
        const { data: currentUser } = await adminClient
            .from('users')
            .select('id, role, clinic_id, is_coordinator')
            .eq('id', authUser.id)
            .single()

        if (!currentUser) {
            throw new ForbiddenError('Perfil não encontrado')
        }

        const userId = currentUser.id
        const userRole = currentUser.role

        if (!['SUPER_ADMIN', 'CLINIC_ADMIN', 'RECEPTIONIST', 'DOCTOR'].includes(userRole)) {
            throw new ForbiddenError('Acesso negado')
        }

        const body = await request.json()
        const { cancellation_reason } = cancelAppointmentSchema.parse(body)

        // Get appointment with related data
        const { data: appointment, error: fetchError } = await adminClient
            .from('appointments')
            .select(`
        *,
        doctor:doctors!appointments_doctor_id_fkey(
          id, clinic_id,
          user:users(id, full_name)
        ),
        patient:patients!appointments_patient_id_fkey(id, full_name, email, phone),
        payment:payments!payments_appointment_id_fkey(id, status, mercadopago_payment_id, amount),
        clinic:clinics!appointments_clinic_id_fkey(id, name, mercadopago_access_token)
      `)
            .eq('id', appointmentId)
            .single()

        if (fetchError || !appointment) {
            throw new NotFoundError('Agendamento')
        }

        // Check if already cancelled or completed
        if (['CANCELLED', 'COMPLETED', 'NO_SHOW'].includes(appointment.status)) {
            throw new BadRequestError(`Agendamento já está ${appointment.status.toLowerCase()}`)
        }

        // Check authorization (fail-closed: nunca pula se userRole estiver ausente)
        if (userRole !== 'SUPER_ADMIN') {
            if (!currentUser.clinic_id || currentUser.clinic_id !== appointment.clinic_id) {
                throw new ForbiddenError('Acesso negado')
            }

            // Doctors não-coordenadores só podem cancelar seus próprios agendamentos
            if (userRole === 'DOCTOR' && !currentUser.is_coordinator) {
                const doctor = appointment.doctor as { user: { id: string } }
                if (doctor?.user?.id !== userId) {
                    throw new ForbiddenError('Acesso negado')
                }
            }
        }

        // Check cancellation policy using database function
        const { data: cancellationCheck, error: checkError } = await adminClient
            .rpc('can_cancel_appointment', {
                p_appointment_id: appointmentId,
            })

        if (checkError) throw checkError

        const canCancel = cancellationCheck?.[0]

        if (!canCancel?.can_cancel) {
            throw new BadRequestError(canCancel?.reason || 'Não é possível cancelar este agendamento')
        }

        let refundStatus: 'refunded' | 'not_eligible' | 'pending' = 'not_eligible'
        const payment = appointment.payment as {
            id: string
            status: string
            mercadopago_payment_id: string | null
            amount: number
        } | null

        // Process refund if eligible and payment was made
        if (
            canCancel.eligible_for_refund &&
            payment?.status === 'PAID' &&
            payment?.mercadopago_payment_id
        ) {
            const clinic = appointment.clinic as { mercadopago_access_token: string | null }

            try {
                await createRefund(
                    payment.mercadopago_payment_id,
                    undefined, // Full refund
                    clinic?.mercadopago_access_token || undefined
                )

                // Update payment status
                await adminClient
                    .from('payments')
                    .update({
                        status: 'REFUNDED',
                        refund_reason: cancellation_reason,
                        refund_amount: payment.amount,
                    })
                    .eq('id', payment.id)

                refundStatus = 'refunded'
            } catch (refundError) {
        request.log.error('appointments/[id]/cancel', { error: refundError instanceof Error ? refundError.message : String(refundError) })
                console.error('Refund failed:', refundError)
                refundStatus = 'pending' // Mark for manual processing
            }
        }

        // Update appointment status
        const cancellationNote = !canCancel.eligible_for_refund
            ? `${cancellation_reason} [Cancelamento com menos de 24h - sem reembolso]`
            : cancellation_reason

        const { error: updateError } = await adminClient
            .from('appointments')
            .update({
                status: 'CANCELLED',
                cancellation_reason: cancellationNote,
                cancelled_by: userId || null,
            })
            .eq('id', appointmentId)

        if (updateError) throw updateError

        // Send notifications (apenas se houver paciente vinculado)
        const patient = appointment.patient as { id?: string; full_name?: string; email?: string; phone?: string } | null
        const doctor = appointment.doctor as { user?: { full_name?: string } } | null
        const clinic = appointment.clinic as { name?: string } | null
        const appointmentDate = appointment.appointment_date ? new Date(appointment.appointment_date) : new Date()
        const targetPatientId = appointment.patient_id || patient?.id

        if (targetPatientId && patient) {
            const { emailQueueId } = await recordAppointmentPatientQueue(adminClient, {
                clinicId: appointment.clinic_id,
                appointmentId,
                patientId: targetPatientId,
                patientName: patient.full_name || null,
                patientEmail: patient.email || null,
                patientPhone: patient.phone || null,
                eventType: 'CANCELLATION',
                subject: 'Consulta Cancelada',
                templateId: 'APPOINTMENT_CANCELLED',
                emailInitialStatus: isEmailConfigured() ? 'PENDING' : 'CANCELLED',
                metadata: { cancellation_reason },
            })

            // Send email notification
            if (isEmailConfigured() && patient.email) {
                try {
                    await sendCancellationNoticeEmail({
                        patient_email: patient.email,
                        patient_name: patient.full_name || 'Paciente',
                        doctor_name: doctor?.user?.full_name || 'Médico',
                        clinic_name: clinic?.name || 'Clínica',
                        appointment_date: formatDateBR(appointmentDate),
                        appointment_time: (appointment as any).appointment_time?.substring(0, 5) || '',
                        reason: cancellation_reason,
                        refund_status: refundStatus,
                    })
                    await updateQueueEmailDeliveryStatus(adminClient, emailQueueId, true)
                } catch (emailError) {
                    await updateQueueEmailDeliveryStatus(
                        adminClient,
                        emailQueueId,
                        false,
                        emailError instanceof Error ? emailError.message : String(emailError)
                    )
                    request.log.error('appointments/[id]/cancel', { error: emailError instanceof Error ? emailError.message : String(emailError) })
                    console.error('Failed to send cancellation email:', emailError)
                }
            }
        }

        console.log(`[WhatsApp] Compartilhamento manual requerido para cancelamento de appointment ${appointmentId}`)

        return successResponse({
            appointment_id: appointmentId,
            status: 'CANCELLED',
            refund_status: refundStatus,
            message: refundStatus === 'refunded'
                ? 'Agendamento cancelado. O reembolso será processado em até 10 dias úteis.'
                : refundStatus === 'not_eligible'
                    ? 'Agendamento cancelado. Cancelamentos com menos de 24h não têm direito a reembolso.'
                    : 'Agendamento cancelado. O reembolso está sendo processado.',
        })
    } catch (error) {
        request.log.error('appointments/[id]/cancel', { error: error instanceof Error ? error.message : String(error) })
        return handleApiError(error)
    }
})
