import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'

export const dynamic = 'force-dynamic'

function getSaoPauloTodayIso(): string {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(new Date())
    const year = parts.find((p) => p.type === 'year')?.value || '2026'
    const month = parts.find((p) => p.type === 'month')?.value || '01'
    const day = parts.find((p) => p.type === 'day')?.value || '01'
    return `${year}-${month}-${day}`
}

const ALLOWED_ROLES = new Set(['DOCTOR', 'CLINIC_ADMIN', 'SUPER_ADMIN'])

export async function GET(request: Request) {
    try {
        const supabase = await createClient()
        const {
            data: { user },
            error: authError,
        } = await supabase.auth.getUser()

        if (authError || !user) {
            return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
        }

        const { data: userRow } = (await supabase
            .from('users')
            .select('clinic_id, role, full_name')
            .eq('id', user.id)
            .maybeSingle()) as {
            data: { clinic_id: string | null; role: string | null; full_name: string | null } | null
        }

        const role = (userRow?.role || '').toUpperCase()
        if (!ALLOWED_ROLES.has(role)) {
            return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })
        }

        let clinicId = userRow?.clinic_id || null
        if (role === 'SUPER_ADMIN') {
            const cookieStore = await cookies()
            const impersonatedClinicId = cookieStore.get('impersonation_clinic_id')?.value || null
            if (impersonatedClinicId) {
                clinicId = impersonatedClinicId
            }
        }

        if (!clinicId) {
            return NextResponse.json({ error: 'Clínica não identificada' }, { status: 403 })
        }

        const todayIso = getSaoPauloTodayIso()
        const { searchParams } = new URL(request.url)
        const dateParam = searchParams.get('date')
        const targetDate =
            dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
                ? dateParam
                : todayIso

        const serviceClient = createServiceRoleClient() as any

        // Descobrir doctor_id vinculado ao usuário logado nesta clínica
        const { data: doctorRow } = await serviceClient
            .from('doctors')
            .select('id, specialty')
            .eq('user_id', user.id)
            .eq('clinic_id', clinicId)
            .maybeSingle()

        if (role === 'DOCTOR' && !doctorRow?.id) {
            return NextResponse.json({
                success: true,
                data: {
                    date: targetDate,
                    todayIso,
                    isClinicWideView: false,
                    doctorName: userRow?.full_name || 'Profissional',
                    specialty: null,
                    summary: { total: 0, completed: 0, signed: 0, pendingSignature: 0 },
                    sessions: [],
                },
            })
        }

        const selectCols =
            'id, appointment_date, appointment_time, status, appointment_type, therapy_modality, patient_id, doctor_id, co_doctor_id, patients:patient_id(id, full_name, phone, date_of_birth)'

        let aptList: any[] = []
        if (doctorRow?.id) {
            const [primaryRes, coRes] = await Promise.all([
                serviceClient
                    .from('appointments')
                    .select(selectCols)
                    .eq('clinic_id', clinicId)
                    .eq('appointment_date', targetDate)
                    .eq('doctor_id', doctorRow.id)
                    .not('patient_id', 'is', null)
                    .not('status', 'in', '("CANCELLED","NO_SHOW")')
                    .order('appointment_time', { ascending: true })
                    .limit(100),
                serviceClient
                    .from('appointments')
                    .select(selectCols)
                    .eq('clinic_id', clinicId)
                    .eq('appointment_date', targetDate)
                    .eq('co_doctor_id', doctorRow.id)
                    .not('patient_id', 'is', null)
                    .not('status', 'in', '("CANCELLED","NO_SHOW")')
                    .order('appointment_time', { ascending: true })
                    .limit(100),
            ])

            if (primaryRes.error) throw primaryRes.error
            if (coRes.error) throw coRes.error

            const mergedById = new Map<string, any>()
            for (const row of [...(primaryRes.data || []), ...(coRes.data || [])]) {
                if (row?.id && !mergedById.has(row.id)) {
                    mergedById.set(row.id, row)
                }
            }
            aptList = Array.from(mergedById.values()).sort((a, b) =>
                String(a.appointment_time || '').localeCompare(String(b.appointment_time || ''))
            )
        } else {
            const { data: appointments, error: aptErr } = await serviceClient
                .from('appointments')
                .select(selectCols)
                .eq('clinic_id', clinicId)
                .eq('appointment_date', targetDate)
                .not('patient_id', 'is', null)
                .not('status', 'in', '("CANCELLED","NO_SHOW")')
                .order('appointment_time', { ascending: true })
                .limit(120)

            if (aptErr) throw aptErr
            aptList = Array.isArray(appointments) ? appointments : []
        }

        const appointmentIds = aptList.map((a: any) => a.id).filter(Boolean)
        const patientIds = Array.from(
            new Set(aptList.map((a: any) => a.patient_id).filter(Boolean))
        )
        const doctorIds = Array.from(
            new Set(aptList.map((a: any) => a.doctor_id).filter(Boolean))
        )

        const [recordsRes, biometricsRes, doctorsRes] = await Promise.all([
            appointmentIds.length > 0
                ? serviceClient
                      .from('medical_records')
                      .select('id, appointment_id, patient_id, signed_at, signature_hash')
                      .eq('clinic_id', clinicId)
                      .in('appointment_id', appointmentIds)
                : Promise.resolve({ data: [] }),
            patientIds.length > 0
                ? serviceClient
                      .from('patient_face_biometrics')
                      .select('patient_id')
                      .eq('clinic_id', clinicId)
                      .in('patient_id', patientIds)
                : Promise.resolve({ data: [] }),
            doctorIds.length > 0
                ? serviceClient
                      .from('doctors')
                      .select('id, specialty, user:users(full_name)')
                      .eq('clinic_id', clinicId)
                      .in('id', doctorIds)
                : Promise.resolve({ data: [] }),
        ])

        const recordByAppointment = new Map<string, any>()
        for (const rec of Array.isArray(recordsRes.data) ? recordsRes.data : []) {
            if (rec.appointment_id) recordByAppointment.set(rec.appointment_id, rec)
        }

        const biometricPatientSet = new Set<string>(
            (Array.isArray(biometricsRes.data) ? biometricsRes.data : []).map(
                (b: any) => b.patient_id
            )
        )

        const doctorById = new Map<string, { name: string | null; specialty: string | null }>()
        for (const doc of Array.isArray(doctorsRes.data) ? doctorsRes.data : []) {
            const docUser = Array.isArray(doc.user) ? doc.user[0] : doc.user
            doctorById.set(doc.id, {
                name: docUser?.full_name || null,
                specialty: doc.specialty || null,
            })
        }

        const sessions = aptList.map((apt: any) => {
            const patient = Array.isArray(apt.patients) ? apt.patients[0] : apt.patients
            const rec = recordByAppointment.get(apt.id) || null
            const isSigned = Boolean(rec?.signed_at)
            const hasDraft = Boolean(rec && !rec.signed_at)
            const docInfo = apt.doctor_id ? doctorById.get(apt.doctor_id) || null : null

            return {
                appointmentId: apt.id,
                patientId: apt.patient_id,
                patientName: patient?.full_name || 'Paciente',
                patientBirthDate: patient?.date_of_birth || null,
                patientPhone: patient?.phone || null,
                doctorId: apt.doctor_id || null,
                doctorName: docInfo?.name || null,
                doctorSpecialty: docInfo?.specialty || null,
                therapyModality: apt.therapy_modality || null,
                time: String(apt.appointment_time || '').slice(0, 5),
                status: String(apt.status || 'SCHEDULED'),
                appointmentType: String(apt.appointment_type || 'presencial'),
                evolutionSigned: isSigned,
                evolutionDraft: hasDraft,
                hasBiometrics: biometricPatientSet.has(apt.patient_id),
            }
        })

        const completedCount = sessions.filter((s) => s.status === 'COMPLETED').length
        const signedCount = sessions.filter((s) => s.evolutionSigned).length
        const pendingSignatureCount = sessions.filter((s) => !s.evolutionSigned).length

        return NextResponse.json({
            success: true,
            data: {
                date: targetDate,
                todayIso,
                isClinicWideView: !doctorRow?.id,
                doctorName: userRow?.full_name || 'Profissional',
                specialty: doctorRow?.specialty || null,
                summary: {
                    total: sessions.length,
                    completed: completedCount,
                    signed: signedCount,
                    pendingSignature: pendingSignatureCount,
                },
                sessions,
            },
        })
    } catch (error) {
        console.error('[DOCTOR-MY-DAY] Erro:', error)
        return NextResponse.json(
            { error: 'Não foi possível carregar sua agenda clínica de hoje.' },
            { status: 500 }
        )
    }
}

