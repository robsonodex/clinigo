import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { fetchClinicLockdownById, isClinicEffectivelyBlocked } from '@/lib/auth/clinic-lockdown'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * GET /api/totem/face-patients?clinicId=<uuid>[&patientId=<uuid>]
 * Endpoint dedicado do Totem de Check-in Facial.
 * Substitui leituras anônimas diretas nas tabelas patients/appointments no browser,
 * permitindo endurecimento estrito das políticas RLS (LGPD) sem quebrar o Totem.
 */
export const GET = withAxiom(async (request: AxiomRequest) => {
    try {
        const { searchParams } = new URL(request.url)
        const clinicId = (searchParams.get('clinicId') || '').trim()
        const patientIdFilter = (searchParams.get('patientId') || '').trim()

        if (!UUID_REGEX.test(clinicId)) {
            return NextResponse.json(
                { error: 'Identificador de clínica inválido.' },
                { status: 400 }
            )
        }

        if (patientIdFilter && !UUID_REGEX.test(patientIdFilter)) {
            return NextResponse.json(
                { error: 'Identificador de paciente inválido.' },
                { status: 400 }
            )
        }

        const adminDb = createServiceRoleClient() as any

        // Valida que a clínica existe e não está bloqueada/encerrada
        const clinicLockdown = await fetchClinicLockdownById(adminDb, clinicId)
        if (!clinicLockdown || isClinicEffectivelyBlocked(clinicLockdown)) {
            return NextResponse.json(
                { error: 'Clínica indisponível para check-in.' },
                { status: 403 }
            )
        }

        const todayBrt = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
        const todayUtc = new Date().toISOString().split('T')[0]
        const validDates = Array.from(new Set([todayBrt, todayUtc]))

        // Modo pontual: localizar agendamento ativo do dia para um paciente específico da clínica
        if (patientIdFilter) {
            const { data: aptData } = await adminDb
                .from('appointments')
                .select('id')
                .eq('clinic_id', clinicId)
                .eq('patient_id', patientIdFilter)
                .in('appointment_date', validDates)
                .in('status', ['SCHEDULED', 'CONFIRMED', 'WAITING', 'WAITING_ROOM', 'PENDING_PAYMENT', 'PAYMENT_PENDING'])
                .order('appointment_time', { ascending: true })
                .limit(1)

            return NextResponse.json({
                appointmentId: aptData?.[0]?.id || null,
            })
        }

        const { data: appointments } = await adminDb
            .from('appointments')
            .select('id, patient_id')
            .eq('clinic_id', clinicId)
            .in('appointment_date', validDates)
            .in('status', ['SCHEDULED', 'CONFIRMED', 'WAITING', 'WAITING_ROOM', 'PENDING_PAYMENT', 'PAYMENT_PENDING'])
            .limit(50)

        if (!appointments || appointments.length === 0) {
            return NextResponse.json({ patients: [] })
        }

        const patientIds = Array.from(
            new Set(appointments.map((a: any) => a.patient_id).filter(Boolean))
        ) as string[]

        if (patientIds.length === 0) {
            return NextResponse.json({ patients: [] })
        }

        const [{ data: patientsData }, { data: biometricsData }] = await Promise.all([
            adminDb
                .from('patients')
                .select('id, full_name')
                .eq('clinic_id', clinicId)
                .in('id', patientIds),
            adminDb
                .from('patient_face_biometrics')
                .select('patient_id, reference_image_url')
                .in('patient_id', patientIds),
        ])

        const patientMap = new Map<string, string>()
        for (const p of patientsData || []) {
            patientMap.set(p.id, p.full_name || 'Paciente')
        }

        const bioMap = new Map<string, string>()
        for (const b of biometricsData || []) {
            if (b.patient_id && b.reference_image_url) {
                bioMap.set(b.patient_id, b.reference_image_url)
            }
        }

        const patients: Array<{
            patientId: string
            name: string
            photoUrl: string
            appointmentId: string
        }> = []

        for (const apt of appointments) {
            if (!apt.patient_id) continue
            const photoUrl = bioMap.get(apt.patient_id)
            const name = patientMap.get(apt.patient_id)
            if (photoUrl && name) {
                patients.push({
                    patientId: apt.patient_id,
                    name,
                    photoUrl,
                    appointmentId: apt.id,
                })
            }
        }

        return NextResponse.json({ patients })
    } catch (error) {
        request.log.error('totem/face-patients', {
            error: error instanceof Error ? error.message : String(error),
        })
        console.error('[GET /api/totem/face-patients] Error:', error)
        return NextResponse.json(
            { error: 'Não foi possível carregar os pacientes do totem.' },
            { status: 500 }
        )
    }
})
