import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { verifyQuickRoomToken } from '@/lib/video/quick-room-token'

export const dynamic = 'force-dynamic'

/**
 * POST /api/video/validate-token
 * Validates patient/doctor token for video room access.
 * Uses Service Role Client to bypass RLS because patients access via token URL.
 */
export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        const { roomId, token, role } = await request.json()

        if (!roomId || !token) {
            return NextResponse.json(
                { error: 'roomId e token são obrigatórios' },
                { status: 400 }
            )
        }

        const supabase = createServiceRoleClient()

        // Salas instantâneas avulsas: exige assinatura HMAC-SHA256 válida e não expirada emitida pelo servidor
        if (typeof roomId === 'string' && roomId.startsWith('quick_')) {
            const verified = typeof token === 'string' ? verifyQuickRoomToken(roomId, token, String(role || '')) : null

            if (!verified) {
                return NextResponse.json(
                    { error: 'Token inválido ou expirado para sala instantânea' },
                    { status: 401 }
                )
            }

            return NextResponse.json({
                valid: true,
                role: verified.role,
                roomId,
                appointmentId: roomId,
                appointment: {
                    id: roomId,
                    date: new Date().toISOString().split('T')[0],
                    time: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
                    status: 'CONFIRMED',
                    type: 'online',
                    patient: { full_name: verified.pn, email: '' },
                    doctor: { full_name: verified.dn, specialty: 'Teleatendimento' },
                    clinic: { id: verified.c, name: verified.cn, slug: verified.cs }
                }
            })
        }

        // Find video room by room_id or appointment_id and validate token
        const selectFields = `
            id,
            room_id,
            appointment_id,
            patient_token,
            doctor_token,
            appointment:appointments (
                id,
                appointment_date,
                appointment_time,
                status,
                appointment_type,
                patient:patients (
                    id,
                    full_name,
                    email
                ),
                doctor:doctors!appointments_doctor_id_fkey (
                    id,
                    specialty,
                    user:users!doctors_user_id_fkey (
                        full_name
                    )
                ),
                clinic:clinics!appointments_clinic_id_fkey (
                    id,
                    name,
                    slug
                )
            )
        `

        let { data: videoRoom, error: roomError } = await (supabase
            .from('video_rooms') as any)
            .select(selectFields)
            .eq('room_id', roomId)
            .maybeSingle()

        if (!videoRoom) {
            const { data: byApt } = await (supabase
                .from('video_rooms') as any)
                .select(selectFields)
                .eq('appointment_id', roomId)
                .maybeSingle()
            if (byApt) {
                videoRoom = byApt
                roomError = null
            }
        }

        if (roomError || !videoRoom) {
            console.error('[VALIDATE-TOKEN] Room not found:', roomError)
            return NextResponse.json(
                { error: 'Sala de vídeo não encontrada' },
                { status: 404 }
            )
        }

        // Validate token based on role
        const isPatient = role === 'patient' && token === videoRoom.patient_token
        const isDoctor = role === 'doctor' && token === videoRoom.doctor_token

        if (!isPatient && !isDoctor) {
            console.error('[VALIDATE-TOKEN] Invalid token for role:', role)
            return NextResponse.json(
                { error: 'Token inválido' },
                { status: 401 }
            )
        }

        const appointment = videoRoom.appointment
        if (!appointment) {
            return NextResponse.json(
                { error: 'Consulta não encontrada' },
                { status: 404 }
            )
        }

        const doctor = appointment.doctor
        const normalizedDoctor = doctor ? {
            id: doctor.id,
            full_name: doctor.user?.full_name || 'Médico',
            specialty: doctor.specialty
        } : null

        return NextResponse.json({
            valid: true,
            role: isPatient ? 'patient' : 'doctor',
            roomId: videoRoom.room_id,
            appointmentId: videoRoom.appointment_id,
            appointment: {
                id: appointment.id,
                date: appointment.appointment_date,
                time: appointment.appointment_time,
                status: appointment.status,
                type: appointment.appointment_type,
                patient: appointment.patient,
                doctor: normalizedDoctor,
                clinic: appointment.clinic
            }
        })

    } catch (error) {
        request.log.error('video/validate-token', { error: error instanceof Error ? error.message : String(error) })
        console.error('[VALIDATE-TOKEN] Error:', error)
        return NextResponse.json(
            { error: 'Erro interno do servidor' },
            { status: 500 }
        )
    }
})
