// lib/realtime/patient-arrival.ts
// Dispara alerta visual em tempo real (Supabase Realtime Broadcast) para o profissional
// sempre que a recepção ou terminal realiza o check-in de um paciente.
// 100% não bloqueante: falhas de rede/realtime nunca impedem a confirmação do check-in.

import { createServiceRoleClient } from '@/lib/supabase/server'
import { sendRealtimeBroadcast } from '@/lib/realtime/broadcast'
import { extractClinicDevicePolicy } from '@/lib/auth/staff-device-auth'

export type PatientArrivalSource =
    | 'reception'
    | 'qr'
    | 'facial_reception'
    | 'kiosk'
    | 'walk_in'

export interface PatientArrivalPayload {
    id: string
    appointment_id: string | null
    patient_id: string | null
    patient_name: string
    scheduled_time: string | null
    room_label: string | null
    notes: string | null
    checkin_source: PatientArrivalSource
    arrived_at: string
    is_walk_in: boolean
}

export function buildTherapistArrivalChannel(clinicId: string, doctorUserId: string): string {
    return `therapist-arrivals:${clinicId}:${doctorUserId}`
}

type NotifyByAppointmentParams = {
    appointmentId: string
    clinicId?: string | null
    checkinSource: Exclude<PatientArrivalSource, 'walk_in'>
    notes?: string | null
    adminDb?: any
}

type NotifyByWalkInParams = {
    walkInId: string
    clinicId?: string | null
    doctorId: string
    patientId?: string | null
    patientName?: string | null
    notes?: string | null
    checkinSource: 'walk_in'
    adminDb?: any
}

export type NotifyPatientArrivalParams = NotifyByAppointmentParams | NotifyByWalkInParams

function normalizeTimeLabel(rawTime?: string | null): string | null {
    if (!rawTime) return null
    const str = String(rawTime).trim()
    if (str.length >= 5) return str.slice(0, 5)
    return str || null
}

export async function notifyTherapistPatientArrived(
    params: NotifyPatientArrivalParams
): Promise<boolean> {
    try {
        const adminDb = params.adminDb || createServiceRoleClient()
        const arrivedAt = new Date().toISOString()

        if (params.checkinSource === 'walk_in') {
            const { data: doctor } = await (adminDb as any)
                .from('doctors')
                .select('id, user_id, clinic_id')
                .eq('id', params.doctorId)
                .maybeSingle()

            const effectiveClinicId = params.clinicId || doctor?.clinic_id
            const doctorUserId = doctor?.user_id
            if (!effectiveClinicId || !doctorUserId) return false

            const { data: clinic } = await (adminDb as any)
                .from('clinics')
                .select('checkin_settings')
                .eq('id', effectiveClinicId)
                .maybeSingle()

            const policy = extractClinicDevicePolicy(clinic?.checkin_settings)
            if (!policy.patient_arrival_alerts_enabled) return false

            const payload: PatientArrivalPayload = {
                id: `walkin:${params.walkInId}`,
                appointment_id: null,
                patient_id: params.patientId || null,
                patient_name: params.patientName?.trim() || 'Paciente (Encaixe)',
                scheduled_time: null,
                room_label: null,
                notes: params.notes?.trim() ? params.notes.trim().slice(0, 220) : null,
                checkin_source: 'walk_in',
                arrived_at: arrivedAt,
                is_walk_in: true,
            }

            return await sendRealtimeBroadcast(
                buildTherapistArrivalChannel(effectiveClinicId, doctorUserId),
                'patient_arrived',
                payload
            )
        }

        // Fluxo padrão por agendamento
        const { data: appointment } = await (adminDb as any)
            .from('appointments')
            .select(`
                id,
                clinic_id,
                doctor_id,
                patient_id,
                appointment_time,
                waiting_room_notes,
                consulting_room_id,
                patient:patients(id, full_name),
                doctor:doctors!appointments_doctor_id_fkey(id, user_id)
            `)
            .eq('id', params.appointmentId)
            .maybeSingle()

        if (!appointment) return false

        const effectiveClinicId = params.clinicId || appointment.clinic_id
        let doctorUserId: string | null = appointment.doctor?.user_id || null

        if (!doctorUserId && appointment.doctor_id) {
            const { data: doctorFallback } = await (adminDb as any)
                .from('doctors')
                .select('user_id')
                .eq('id', appointment.doctor_id)
                .maybeSingle()
            doctorUserId = doctorFallback?.user_id || null
        }

        if (!effectiveClinicId || !doctorUserId) return false

        const { data: clinic } = await (adminDb as any)
            .from('clinics')
            .select('checkin_settings')
            .eq('id', effectiveClinicId)
            .maybeSingle()

        const policy = extractClinicDevicePolicy(clinic?.checkin_settings)
        if (!policy.patient_arrival_alerts_enabled) return false

        let roomLabel: string | null = null
        if (appointment.consulting_room_id) {
            const { data: room } = await (adminDb as any)
                .from('consulting_rooms')
                .select('display_name, name, room_number')
                .eq('id', appointment.consulting_room_id)
                .maybeSingle()

            if (room) {
                roomLabel =
                    room.display_name ||
                    room.name ||
                    (room.room_number ? `Sala ${room.room_number}` : null)
            }
        }

        const effectiveNotes = (params.notes ?? appointment.waiting_room_notes ?? '').trim()

        const payload: PatientArrivalPayload = {
            id: `apt:${appointment.id}`,
            appointment_id: appointment.id,
            patient_id: appointment.patient_id || appointment.patient?.id || null,
            patient_name: appointment.patient?.full_name?.trim() || 'Paciente',
            scheduled_time: normalizeTimeLabel(appointment.appointment_time),
            room_label: roomLabel,
            notes: effectiveNotes ? effectiveNotes.slice(0, 220) : null,
            checkin_source: params.checkinSource,
            arrived_at: arrivedAt,
            is_walk_in: false,
        }

        return await sendRealtimeBroadcast(
            buildTherapistArrivalChannel(effectiveClinicId, doctorUserId),
            'patient_arrived',
            payload
        )
    } catch (err) {
        console.warn('[PatientArrival] Falha não-bloqueante ao notificar chegada:', err)
        return false
    }
}
