import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
/**
 * POST /api/payments/webhook
 * Mercado Pago webhook endpoint - receives payment notifications
 * CRITICAL: This endpoint must be idempotent and always return 200
 */
import { NextResponse, type NextRequest } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'
import {
    getPaymentStatus,
    validateWebhookSignature,
    mapPaymentStatus,
    mapPaymentMethod
} from '@/lib/services/mercadopago'
// Google Meet integration removed in favor of WebRTC
// import { generateMeetLink } from '@/lib/services/google-meet'
import { sendConfirmationEmail, isEmailConfigured } from '@/lib/services/email'
import {
    recordAppointmentPatientQueue,
    updateQueueEmailDeliveryStatus,
} from '@/lib/services/appointment-notifications'
// WhatsApp API removida - usar compartilhamento manual via WhatsAppShareButton
import { formatDateBR } from '@/lib/utils/date'

// Force Node.js runtime for nodemailer and crypto support
export const runtime = 'nodejs'


export const POST = withAxiom(async (request: AxiomRequest) => {
    // CRITICAL: Always return 200 to Mercado Pago
    try {
        const body = await request.json()

        // Log incoming webhook for debugging
        console.log('Mercado Pago Webhook received:', JSON.stringify(body))

        // Validate webhook signature (obrigatório em produção — nunca ignorar ausência de x-signature)
        const xSignature = request.headers.get('x-signature') || ''
        const xRequestId = request.headers.get('x-request-id') || ''
        const dataId = body.data?.id?.toString() || ''

        if ((process.env.NODE_ENV === 'production' || xSignature) && !validateWebhookSignature(xSignature, xRequestId, dataId)) {
            console.warn('Invalid or missing webhook signature')
            return NextResponse.json({ received: true, rejected: true }, { status: 401 })
        }

        // Only process payment notifications
        if (body.type !== 'payment' || !body.data?.id) {
            return NextResponse.json({ received: true, skipped: true }, { status: 200 })
        }

        const paymentId = body.data.id.toString()
        const supabase = createServiceRoleClient()

        // Check if we've already processed this payment (idempotency)
        const { data: existingPayment } = await supabase
            .from('payments')
            .select('id, status, appointment_id')
            .eq('mercadopago_payment_id', paymentId)
            .single()

        // If payment already exists and is not PENDING, skip processing
        if (existingPayment && existingPayment.status !== 'PENDING') {
            console.log(`Payment ${paymentId} already processed with status ${existingPayment.status}`)
            return NextResponse.json({ received: true, already_processed: true }, { status: 200 })
        }

        // Get payment status from Mercado Pago
        let mpPayment
        try {
            mpPayment = await getPaymentStatus(paymentId)
        } catch (mpError) {
        request.log.error('payments/webhook', { error: mpError instanceof Error ? mpError.message : String(mpError) })
            console.error('Failed to get payment status from Mercado Pago:', mpError)
            return NextResponse.json({ received: true, error: 'mp_fetch_failed' }, { status: 200 })
        }

        const newStatus = mapPaymentStatus(mpPayment.status)
        const paymentMethod = mapPaymentMethod(mpPayment.payment_type_id)

        // Find payment by external_reference (appointment_id) if not found by payment_id
        let payment = existingPayment
        if (!payment && mpPayment.external_reference) {
            const { data } = await supabase
                .from('payments')
                .select('id, status, appointment_id, clinic_id')
                .eq('appointment_id', mpPayment.external_reference)
                .single()
            payment = data
        }

        if (!payment) {
            console.warn(`Payment not found for MP payment ${paymentId} or reference ${mpPayment.external_reference}`)
            return NextResponse.json({ received: true, payment_not_found: true }, { status: 200 })
        }

        // Update payment record
        await supabase
            .from('payments')
            .update({
                mercadopago_payment_id: paymentId,
                status: newStatus,
                payment_method: paymentMethod,
                paid_at: newStatus === 'PAID' ? new Date().toISOString() : null,
            })
            .eq('id', payment.id)

        // If payment is confirmed, trigger post-payment actions
        if (newStatus === 'PAID') {
            await handlePaymentConfirmed(supabase, payment.appointment_id)
        }

        return NextResponse.json({ received: true, status: newStatus }, { status: 200 })
    } catch (error) {
        request.log.error('payments/webhook', { error: error instanceof Error ? error.message : String(error) })
        console.error('Webhook processing error:', error)
        // CRITICAL: Always return 200 even on error
        return NextResponse.json({ received: true, error: 'internal_error' }, { status: 200 })
    }
})

/**
 * Handle post-payment actions
 */
async function handlePaymentConfirmed(
    supabase: ReturnType<typeof createServiceRoleClient>,
    appointmentId: string
) {
    try {
        // Get appointment with all related data
        const { data: appointment, error } = await supabase
            .from('appointments')
            .select(`
        *,
        doctor:doctors!appointments_doctor_id_fkey(
          id, specialty,
          user:users(full_name)
        ),
        patient:patients(id, full_name, email, phone),
        clinic:clinics(id, name)
      `)
            .eq('id', appointmentId)
            .single()

        if (error || !appointment) {
            console.error('Failed to fetch appointment for post-payment:', error)
            return
        }

        // Skip if already confirmed (idempotency)
        if (appointment.status === 'CONFIRMED') {
            console.log(`Appointment ${appointmentId} already confirmed`)
            return
        }

        // Generate video link logic (WebRTC placeholder)
        let videoLink = appointment.video_link
        if (!videoLink) {
            videoLink = '' // Placeholder - will be dynamic
        }

        // Update appointment status to CONFIRMED
        await supabase
            .from('appointments')
            .update({ status: 'CONFIRMED' })
            .eq('id', appointmentId)

        // Create notification records in notification_queue
        const patient = appointment.patient as { id: string; full_name: string; email: string; phone: string } | null
        const emailWillAttemptSync = Boolean(isEmailConfigured() && videoLink && patient?.email)

        const { emailQueueId } = patient
            ? await recordAppointmentPatientQueue(supabase, {
                  clinicId: appointment.clinic_id,
                  appointmentId,
                  patientId: patient.id,
                  patientName: patient.full_name || null,
                  patientEmail: patient.email || null,
                  patientPhone: patient.phone || null,
                  eventType: 'CONFIRMATION',
                  subject: 'Consulta Confirmada',
                  templateId: 'APPOINTMENT_CONFIRMED',
                  emailInitialStatus: emailWillAttemptSync ? 'PENDING' : 'CANCELLED',
              })
            : { emailQueueId: null }

        // Send email notification
        if (emailWillAttemptSync && patient) {
            const doctor = appointment.doctor as { specialty: string; user: { full_name: string } }
            const clinic = appointment.clinic as { name: string }
            const appointmentDate = new Date(appointment.appointment_date)

            try {
                await sendConfirmationEmail({
                    patient_email: patient.email,
                    patient_name: patient.full_name,
                    doctor_name: doctor?.user?.full_name || 'Médico',
                    specialty: doctor?.specialty || 'Especialidade',
                    clinic_name: clinic?.name || 'CliniGo',
                    appointment_date: formatDateBR(appointmentDate),
                    appointment_time: appointment.appointment_time.substring(0, 5),
                    video_link: videoLink,
                    appointment_id: appointmentId,
                })

                await updateQueueEmailDeliveryStatus(supabase, emailQueueId, true)
            } catch (emailError) {
                console.error('Failed to send confirmation email:', emailError)
                await updateQueueEmailDeliveryStatus(
                    supabase,
                    emailQueueId,
                    false,
                    emailError instanceof Error ? emailError.message : String(emailError)
                )
            }
        }

        // WhatsApp notification - API removida, compartilhamento manual requerido
        console.log(`[WhatsApp] Compartilhamento manual requerido para appointment ${appointmentId}`)

        console.log(`Payment confirmed and notifications sent for appointment ${appointmentId}`)
    } catch (error) {
        console.error('Failed to handle payment confirmation:', error)
    }
}

