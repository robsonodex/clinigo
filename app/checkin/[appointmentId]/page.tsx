import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { PreCheckinWizard } from '@/components/checkin/PreCheckinWizard'
import { Card, CardContent } from '@/components/ui/card'
import { Loader2, Heart, AlertCircle } from 'lucide-react'

// Force dynamic rendering for this route - fixes 404 in production
export const dynamic = 'force-dynamic'
export const dynamicParams = true
export const runtime = 'nodejs'

export const metadata = {
    title: 'Pré-Check-in | CliniGo',
    description: 'Preencha o formulário de pré-check-in para agilizar seu atendimento',
}

interface PageProps {
    params: Promise<{ appointmentId: string }>
    searchParams: Promise<{ clinic?: string }>
}

async function getAppointmentData(appointmentId: string) {
    const supabase = createServiceRoleClient()

    // Try finding in appointments first - without clinics join (no FK relation)
    console.log('[CheckinPage] Searching for appointment:', appointmentId)
    const { data: appointment, error } = await supabase
        .from('appointments')
        .select(`
            id,
            appointment_date,
            appointment_time,
            status,
            clinic_id,
            patient_id,
            patients (
                id,
                full_name,
                phone,
                email
            ),
            doctors!appointments_doctor_id_fkey (
                id,
                user:users(full_name)
            )
        `)
        .eq('id', appointmentId)
        .single()

    console.log('[CheckinPage] Query result:', { hasData: !!appointment, error: error?.message || null })

    if (!error && appointment) {
        // Fetch clinic data separately
        const appointmentData = appointment as any
        let clinicData = null
        if (appointmentData.clinic_id) {
            const { data: clinic } = await supabase
                .from('clinics')
                .select('id, name, logo_url')
                .eq('id', appointmentData.clinic_id)
                .single()
            clinicData = clinic
            console.log('[CheckinPage] Clinic data:', { clinicId: appointmentData.clinic_id, found: !!clinicData })
        }

        return {
            ...appointmentData,
            clinics: clinicData || { id: 'unknown', name: 'Clínica', logo_url: null }
        }
    }

    // If not found, try walk_in_registrations
    const walkInResult = await supabase
        .from('walk_in_registrations')
        .select(`
            id,
            created_at,
            status,
            patient_id,
            doctor_id,
            patients (
                id,
                full_name,
                phone,
                email
            ),
            doctors (
                id,
                user:users(full_name)
            )
        `)
        .eq('id', appointmentId)
        .single()

    const walkIn = walkInResult.data as any
    const walkInError = walkInResult.error

    if (walkInError || !walkIn) {
        return null
    }

    let clinicId = null
    let clinicData = null

    if (walkIn.doctor_id) {
        const { data: doctorUser } = await supabase
            .from('doctors')
            .select('user_id')
            .eq('id', walkIn.doctor_id)
            .single()

        if (doctorUser) {
            const { data: userData } = await supabase.from('users').select('clinic_id').eq('id', (doctorUser as any).user_id).single()
            clinicId = userData?.clinic_id
        }
    }

    if (clinicId) {
        const { data: c } = await supabase.from('clinics').select('id, name, logo_url').eq('id', clinicId).single()
        clinicData = c
    }

    const createdDate = new Date(walkIn.created_at)

    return {
        id: walkIn.id,
        appointment_date: createdDate.toISOString().split('T')[0],
        appointment_time: createdDate.toTimeString().split(' ')[0],
        status: walkIn.status === 'waiting' ? 'CONFIRMED' : walkIn.status,
        clinic_id: clinicId,
        patient_id: walkIn.patient_id,
        patients: walkIn.patients,
        doctors: walkIn.doctors,
        clinics: clinicData || { id: 'unknown', name: 'Clínica', logo_url: null }
    }
}

async function CheckinContent({ appointmentId }: { appointmentId: string }) {
    const appointment = await getAppointmentData(appointmentId)

    if (!appointment) {
        return (
            <Card className="max-w-lg mx-auto">
                <CardContent className="pt-6 text-center">
                    <AlertCircle className="w-16 h-16 mx-auto mb-4 text-red-500" />
                    <h2 className="text-xl font-semibold text-red-700">Agendamento não encontrado</h2>
                    <p className="text-muted-foreground mt-2">
                        O link de check-in pode ter expirado ou o agendamento foi cancelado.
                    </p>
                </CardContent>
            </Card>
        )
    }

    const validStatuses = ['CONFIRMED', 'SCHEDULED', 'PENDING_PAYMENT', 'PENDING']
    if (!validStatuses.includes(appointment.status)) {
        return (
            <Card className="max-w-lg mx-auto">
                <CardContent className="pt-6 text-center">
                    <AlertCircle className="w-16 h-16 mx-auto mb-4 text-amber-500" />
                    <h2 className="text-xl font-semibold text-amber-700">Check-in não disponível</h2>
                    <p className="text-muted-foreground mt-2">
                        {appointment.status === 'WAITING_ROOM' || appointment.status === 'CHECKED_IN'
                            ? 'Você já realizou o check-in para este agendamento.'
                            : appointment.status === 'COMPLETED'
                                ? 'Esta consulta já foi realizada.'
                                : appointment.status === 'CANCELLED'
                                    ? 'Este agendamento foi cancelado.'
                                    : `Status atual: ${appointment.status}`
                        }
                    </p>
                </CardContent>
            </Card>
        )
    }

    // Check if pre-checkin was already completed
    const supabase = createServiceRoleClient()
    const { data: existingCheckin } = await supabase
        .from('pre_checkin_submissions')
        .select('id, status, checked_in_at')
        .eq('appointment_id', appointmentId)
        .single()

    if (existingCheckin && (existingCheckin as any).status === 'completed') {
        return (
            <Card className="max-w-lg mx-auto">
                <CardContent className="pt-6 text-center">
                    <div className="w-16 h-16 mx-auto mb-4 bg-green-100 rounded-full flex items-center justify-center">
                        <Heart className="w-8 h-8 text-green-600" />
                    </div>
                    <h2 className="text-xl font-semibold text-green-700">Pré-Check-in já realizado!</h2>
                    <p className="text-muted-foreground mt-2">
                        Você já completou o pré-check-in para este agendamento.
                    </p>
                    <p className="text-sm text-muted-foreground mt-4">
                        Apresente-se na recepção no dia da consulta.
                    </p>
                </CardContent>
            </Card>
        )
    }

    const rawDate = String(appointment.appointment_date || '')
    const appointmentDate = new Date(
        /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? `${rawDate}T12:00:00` : rawDate
    )
    const formattedDate = appointmentDate.toLocaleDateString('pt-BR', {
        weekday: 'long',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
    })

    const resolvedDoctorName =
        (appointment.doctors as any)?.user?.full_name ||
        (appointment.doctors as any)?.full_name

    return (
        <PreCheckinWizard
            appointmentId={appointment.id}
            clinicId={appointment.clinic_id}
            patientName={(appointment.patients as any)?.full_name}
            doctorName={resolvedDoctorName}
            appointmentDate={formattedDate}
            appointmentTime={appointment.appointment_time?.substring(0, 5)}
        />
    )
}

export default async function CheckinPage({ params }: PageProps) {
    const { appointmentId } = await params

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    if (!uuidRegex.test(appointmentId)) {
        notFound()
    }

    return (
        <div className="min-h-screen bg-gradient-to-br from-green-50 via-white to-blue-50">
            {/* Header */}
            <header className="bg-white/80 backdrop-blur-sm border-b py-4">
                <div className="container mx-auto px-4 flex items-center justify-center">
                    <img
                        src="/logo_black.svg"
                        alt="CliniGo"
                        className="h-10 w-auto"
                    />
                </div>
            </header>

            {/* Main Content */}
            <main className="container mx-auto px-4 py-8">
                <Suspense
                    fallback={
                        <div className="flex flex-col items-center justify-center py-12">
                            <Loader2 className="w-10 h-10 animate-spin text-primary mb-4" />
                            <p className="text-muted-foreground">Carregando dados do agendamento...</p>
                        </div>
                    }
                >
                    <CheckinContent appointmentId={appointmentId} />
                </Suspense>
            </main>

            {/* Footer */}
            <footer className="mt-auto py-6 text-center text-sm text-muted-foreground">
                <p>© 2026 CliniGo. Todos os direitos reservados.</p>
                <p className="mt-1">
                    Seus dados estão protegidos pela LGPD.
                </p>
            </footer>
        </div>
    )
}
