import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
/**
 * POST /api/appointments/recurring - Create recurring appointment series
 * GET /api/appointments/recurring - List recurring series for the clinic
 */
import { NextResponse, type NextRequest } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { resolveClinicId } from '@/lib/utils/resolve-clinic-id'
import { v4 as uuidv4 } from 'uuid'

interface RecurringSeriesRequest {
    patient_id?: string
    student_id?: string
    is_student?: boolean
    mentoring_notes?: string
    specialty?: string
    doctor_id: string
    co_doctor_id?: string | null
    days_of_week: number[]       // [1, 3] = Monday + Wednesday
    appointment_time: string     // "08:00"
    therapy_type?: string        // "ABA", "Fono", etc.
    start_date: string           // "2026-01-01"
    end_date: string             // "2026-12-31"
    payment_type?: string        // "PARTICULAR" | "CONVENIO"
    appointment_type?: string    // "presencial" | "online"
    health_insurance_plan_id?: string
    notes?: string
    recurrence_interval?: number // 1 = Semanal, 2 = Quinzenal (15 em 15 dias), 4 = Mensal
    frequency?: string           // "weekly" | "biweekly" | "monthly"
    skip_conflicts?: boolean     // Quando true, pula datas ocupadas e cria as demais sessões livres
}

function buildTimeVariants(rawTime: string): string[] {
    const trimmed = (rawTime || '').trim()
    if (!trimmed) return []
    const shortTime = trimmed.slice(0, 5)
    const fullTime = shortTime.length === 5 ? `${shortTime}:00` : trimmed
    return Array.from(new Set([shortTime, fullTime]))
}

/**
 * Generate all dates matching days_of_week between start and end,
 * respecting recurrence interval (1 = weekly / toda semana, 2 = biweekly / de 15 em 15 dias, 4 = monthly).
 */
function generateDatesForSeries(
    daysOfWeek: number[],
    startDate: string,
    endDate: string,
    recurrenceInterval: number = 1
): string[] {
    const dates: string[] = []
    const start = new Date(startDate + 'T00:00:00')
    const end = new Date(endDate + 'T00:00:00')

    const interval = Math.max(1, recurrenceInterval || 1)

    // Base week start (Sunday of the start date week)
    const baseWeekStart = new Date(start)
    baseWeekStart.setDate(start.getDate() - start.getDay())
    baseWeekStart.setHours(0, 0, 0, 0)

    const current = new Date(start)
    while (current <= end) {
        const dayOfWeek = current.getDay() // 0=Sunday, 1=Monday, etc.
        if (daysOfWeek.includes(dayOfWeek)) {
            // Calculate calendar week index relative to baseWeekStart
            const currentWeekStart = new Date(current)
            currentWeekStart.setDate(current.getDate() - current.getDay())
            currentWeekStart.setHours(0, 0, 0, 0)

            const diffDays = Math.round((currentWeekStart.getTime() - baseWeekStart.getTime()) / (1000 * 60 * 60 * 24))
            const diffWeeks = Math.floor(diffDays / 7)

            if (diffWeeks % interval === 0) {
                const yyyy = current.getFullYear()
                const mm = String(current.getMonth() + 1).padStart(2, '0')
                const dd = String(current.getDate()).padStart(2, '0')
                dates.push(`${yyyy}-${mm}-${dd}`)
            }
        }
        current.setDate(current.getDate() + 1)
    }

    return dates
}

export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = (await createClient()) as any

        // Auth
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (authError || !user) {
            return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
        }

        const { data: profile } = await supabase
            .from('users')
            .select('role, clinic_id')
            .eq('id', user.id)
            .single()

        if (!profile) {
            return NextResponse.json({ error: 'Perfil não encontrado' }, { status: 404 })
        }

        const allowedRoles = ['SUPER_ADMIN', 'CLINIC_ADMIN', 'RECEPTIONIST', 'DOCTOR']
        if (!allowedRoles.includes(profile.role)) {
            return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })
        }

        const body: RecurringSeriesRequest = await request.json()

        const headerClinicId = request.headers.get('x-clinic-id')
        const { clinicId: resolvedClinicId } = await resolveClinicId({
            profileClinicId: profile.clinic_id,
            profileRole: profile.role,
        })
        const clinicId = headerClinicId || resolvedClinicId || profile.clinic_id

        if (!clinicId) {
            return NextResponse.json(
                { error: 'Clínica não identificada para a série recorrente' },
                { status: 400 }
            )
        }

        const isStudent = !!(body.is_student || body.student_id)

        // Validate required fields
        if ((!isStudent && !body.patient_id) || (isStudent && !body.student_id) || !body.doctor_id || !body.days_of_week?.length || !body.appointment_time || !body.start_date || !body.end_date) {
            return NextResponse.json(
                { error: isStudent ? 'Mentorando(a), profissional, dias da semana, horário, data início e data fim são obrigatórios' : 'Paciente, médico, dias da semana, horário, data início e data fim são obrigatórios' },
                { status: 400 }
            )
        }

        // Validate days_of_week values
        const validDays = body.days_of_week.every(d => d >= 0 && d <= 6)
        if (!validDays) {
            return NextResponse.json(
                { error: 'Dias da semana inválidos. Use 0=Domingo a 6=Sábado' },
                { status: 400 }
            )
        }

        // Validate date range
        if (new Date(body.end_date) <= new Date(body.start_date)) {
            return NextResponse.json(
                { error: 'Data fim deve ser posterior à data início' },
                { status: 400 }
            )
        }

        // Validate doctor belongs to clinic
        const { data: doctor } = await supabase
            .from('doctors')
            .select('id, consultation_price, user:users(full_name)')
            .eq('id', body.doctor_id)
            .eq('clinic_id', clinicId)
            .single()

        if (!doctor) {
            return NextResponse.json(
                { error: 'Médico/Terapeuta não encontrado nesta clínica' },
                { status: 404 }
            )
        }

        let patient: any = null
        let studentRecord: any = null

        if (isStudent) {
            // Validate student belongs to clinic
            const { data: st } = await supabase
                .from('students')
                .select('id, full_name, contact_phone, program')
                .eq('id', body.student_id)
                .eq('clinic_id', clinicId)
                .single()

            if (!st) {
                return NextResponse.json(
                    { error: 'Mentorando(a) / Formando(a) não encontrado(a) nesta clínica' },
                    { status: 404 }
                )
            }
            studentRecord = st
        } else {
            // Validate patient belongs to clinic
            const { data: pt } = await supabase
                .from('patients')
                .select('id, full_name')
                .eq('id', body.patient_id)
                .eq('clinic_id', clinicId)
                .single()

            if (!pt) {
                return NextResponse.json(
                    { error: 'Paciente não encontrado nesta clínica' },
                    { status: 404 }
                )
            }
            patient = pt
        }

        // Validate co_doctor if provided
        if (body.co_doctor_id) {
            if (body.co_doctor_id === body.doctor_id) {
                return NextResponse.json(
                    { error: 'O co-terapeuta não pode ser o mesmo profissional que o terapeuta principal' },
                    { status: 400 }
                )
            }

            const { data: coDoctor } = await supabase
                .from('doctors')
                .select('id')
                .eq('id', body.co_doctor_id)
                .eq('clinic_id', clinicId)
                .single()

            if (!coDoctor) {
                return NextResponse.json(
                    { error: 'Co-terapeuta não encontrado nesta clínica' },
                    { status: 404 }
                )
            }
        }

        const recurrenceInterval = body.recurrence_interval || (body.frequency === 'biweekly' ? 2 : body.frequency === 'monthly' ? 4 : 1)
        const frequency = body.frequency || (recurrenceInterval === 2 ? 'biweekly' : recurrenceInterval === 4 ? 'monthly' : 'weekly')

        // Generate all dates for the series
        const allDates = generateDatesForSeries(body.days_of_week, body.start_date, body.end_date, recurrenceInterval)

        if (allDates.length === 0) {
            return NextResponse.json(
                { error: 'Nenhuma data encontrada para os dias da semana selecionados no período informado' },
                { status: 400 }
            )
        }

        // Check ALL dates for conflicts for primary doctor (alinhado ao índice único parcial: exclui CANCELLED, COMPLETED, NO_SHOW e BLOCK)
        const allDatesSet = new Set(allDates)
        const conflictDb = createServiceRoleClient() as any
        const timeVariants = buildTimeVariants(body.appointment_time || '')

        const { data: primaryRangeAppointments } = await conflictDb
            .from('appointments')
            .select('appointment_date, appointment_time, status, appointment_type')
            .eq('clinic_id', clinicId)
            .eq('doctor_id', body.doctor_id)
            .in('appointment_time', timeVariants)
            .gte('appointment_date', body.start_date)
            .lte('appointment_date', body.end_date)
            .not('status', 'in', '("CANCELLED","COMPLETED","NO_SHOW")')

        const primaryConflicts = (primaryRangeAppointments || []).filter(
            (appt: any) => allDatesSet.has(appt.appointment_date) && appt.appointment_type !== 'BLOCK'
        )

        let allConflicts: any[] = primaryConflicts || []

        // Check conflicts for co-doctor if specified (sem encadear dois .or() e com isolamento por clinic_id)
        if (body.co_doctor_id) {
            const { data: coRangeAppointments } = await conflictDb
                .from('appointments')
                .select('appointment_date, appointment_time, status, appointment_type')
                .eq('clinic_id', clinicId)
                .or(`doctor_id.eq.${body.co_doctor_id},co_doctor_id.eq.${body.co_doctor_id}`)
                .in('appointment_time', timeVariants)
                .gte('appointment_date', body.start_date)
                .lte('appointment_date', body.end_date)
                .not('status', 'in', '("CANCELLED","COMPLETED","NO_SHOW")')

            const coConflicts = (coRangeAppointments || []).filter(
                (appt: any) => allDatesSet.has(appt.appointment_date) && appt.appointment_type !== 'BLOCK'
            )

            if (coConflicts && coConflicts.length > 0) {
                allConflicts = [...allConflicts, ...coConflicts]
            }
        }

        const conflictDates = Array.from(new Set(allConflicts.map((c: any) => c.appointment_date))).sort()
        const conflictDatesSet = new Set(conflictDates)
        const datesToCreate = body.skip_conflicts
            ? allDates.filter((date) => !conflictDatesSet.has(date))
            : allDates

        if (conflictDates.length > 0 && (!body.skip_conflicts || datesToCreate.length === 0)) {
            const availableCount = allDates.length - conflictDates.length
            return NextResponse.json(
                {
                    error:
                        availableCount > 0
                            ? `Existem ${conflictDates.length} data(s) já ocupada(s) neste horário. Você pode ajustar o horário ou pular as datas ocupadas para agendar as ${availableCount} sessões livres.`
                            : 'Todas as datas selecionadas já possuem agendamentos neste horário. Escolha outro horário ou período.',
                    conflict: true,
                    conflicting_dates: conflictDates,
                    total_conflicts: conflictDates.length,
                    total_planned: allDates.length,
                    available_dates_count: availableCount,
                },
                { status: 409 }
            )
        }

        // Create the series record
        const seriesId = uuidv4()
        const { error: seriesError } = await supabase
            .from('recurring_appointment_series')
            .insert({
                id: seriesId,
                clinic_id: clinicId,
                patient_id: isStudent ? null : body.patient_id,
                student_id: isStudent ? body.student_id : null,
                mentoring_notes: isStudent ? (body.mentoring_notes || null) : null,
                doctor_id: body.doctor_id,
                co_doctor_id: body.co_doctor_id || null,
                days_of_week: body.days_of_week,
                appointment_time: body.appointment_time,
                therapy_type: isStudent ? (body.therapy_type || 'Mentoria Clínica') : (body.therapy_type || null),
                start_date: body.start_date,
                end_date: body.end_date,
                payment_type: isStudent ? 'PARTICULAR' : (body.payment_type || 'PARTICULAR'),
                appointment_type: isStudent ? 'STUDENT' : (body.appointment_type || 'presencial'),
                health_insurance_plan_id: isStudent ? null : (body.health_insurance_plan_id || null),
                notes: isStudent ? (body.mentoring_notes || null) : (body.notes || null),
                recurrence_interval: recurrenceInterval,
                frequency: frequency,
                is_active: true,
                created_by: user.id,
            })

        if (seriesError) {
            console.error('Error creating recurring series:', seriesError)
            return NextResponse.json(
                { error: 'Erro ao criar série recorrente', details: seriesError.message },
                { status: 500 }
            )
        }

        // Remove CANCELLED appointments residuais com limpeza de FKs filhas (executado em chunks de 25 datas).
        const CLEANUP_CHUNK_SIZE = 25
        for (let i = 0; i < datesToCreate.length; i += CLEANUP_CHUNK_SIZE) {
            const dateChunk = datesToCreate.slice(i, i + CLEANUP_CHUNK_SIZE)
            const adminDb = createServiceRoleClient() as any
            try {
                const { data: cancelledSlots } = await adminDb
                    .from('appointments')
                    .select('id')
                    .eq('clinic_id', clinicId)
                    .eq('doctor_id', body.doctor_id)
                    .in('appointment_time', timeVariants)
                    .in('appointment_date', dateChunk)
                    .eq('status', 'CANCELLED')

                if (cancelledSlots && cancelledSlots.length > 0) {
                    const cancelledIds = cancelledSlots.map((s: { id: string }) => s.id)
                    await adminDb.from('patient_checkin_events').delete().in('appointment_id', cancelledIds)
                    await adminDb.from('appointment_qr_codes').delete().in('appointment_id', cancelledIds)
                    await adminDb.from('video_rooms').delete().in('appointment_id', cancelledIds)
                    const { error: cleanupError } = await adminDb
                        .from('appointments')
                        .delete()
                        .in('id', cancelledIds)
                        .eq('status', 'CANCELLED')
                    if (cleanupError) {
                        console.warn('[appointments/recurring] Aviso ao limpar cancelados residuais:', cleanupError.message)
                    }
                }
            } catch (cleanupErr) {
                console.warn('[appointments/recurring] Aviso ao liberar slots cancelados residuais:', cleanupErr)
            }
        }

        const mentoringTag = body.mentoring_notes 
            ? `[Aluna / Mentoria] ${body.mentoring_notes}` 
            : `[Aluna / Mentoria] ${studentRecord?.full_name || ''}`.trim()

        // Generate all appointments in batch
        const appointmentRecords = datesToCreate.map(date => ({
            id: uuidv4(),
            clinic_id: clinicId,
            doctor_id: body.doctor_id,
            co_doctor_id: body.co_doctor_id || null,
            patient_id: isStudent ? null : body.patient_id,
            student_id: isStudent ? body.student_id : null,
            appointment_date: date,
            appointment_time: body.appointment_time,
            status: 'CONFIRMED' as const,
            payment_type: isStudent ? 'PARTICULAR' : (body.payment_type === 'CONVENIO' ? 'CONVENIO' : 'PARTICULAR'),
            appointment_type: isStudent ? 'STUDENT' : (body.appointment_type || 'presencial'),
            health_insurance_plan_id: isStudent ? null : (body.health_insurance_plan_id || null),
            mentoring_notes: isStudent ? (body.mentoring_notes || null) : null,
            waiting_room_notes: isStudent ? mentoringTag : (body.notes || null),
            reception_notes: body.specialty ? `[ESP:${body.specialty}]` : null,
            series_id: seriesId,
        }))

        // Insert in batches of 100 to avoid payload limits
        const batchSize = 100
        let totalCreated = 0
        const errors: string[] = []

        for (let i = 0; i < appointmentRecords.length; i += batchSize) {
            const batch = appointmentRecords.slice(i, i + batchSize)
            const adminDb = createServiceRoleClient()
            const { error: batchError } = await adminDb
                .from('appointments')
                .insert(batch as any)

            if (batchError) {
                console.error(`Batch error (${i}-${i + batch.length}):`, batchError)
                errors.push(`Lote ${Math.floor(i / batchSize) + 1}: ${batchError.message}`)
            } else {
                totalCreated += batch.length
            }
        }

        if (totalCreated === 0) {
            // Rollback: delete the series if no appointments were created
            const adminDb = createServiceRoleClient()
            await adminDb
                .from('recurring_appointment_series')
                .delete()
                .eq('id', seriesId)

            return NextResponse.json(
                {
                    error: errors.some(e => e.includes('23505') || e.includes('duplicate key') || e.includes('already exists'))
                        ? 'Um ou mais horários selecionados já estão ocupados na agenda para este profissional. Atualize a página para visualizar os agendamentos existentes.'
                        : 'Nenhum agendamento foi criado',
                    details: errors,
                },
                { status: errors.some(e => e.includes('23505') || e.includes('duplicate key') || e.includes('already exists')) ? 409 : 500 }
            )
        }

        const skippedDates = body.skip_conflicts ? conflictDates : []

        return NextResponse.json({
            success: true,
            series_id: seriesId,
            total_created: totalCreated,
            total_planned: allDates.length,
            total_skipped: skippedDates.length,
            skipped_dates: skippedDates.length > 0 ? skippedDates : undefined,
            patient_name: isStudent ? null : patient?.full_name,
            student_name: isStudent ? studentRecord?.full_name : null,
            doctor_name: (doctor as any).user?.full_name || 'Terapeuta',
            therapy_type: isStudent ? 'Mentoria Clínica' : body.therapy_type,
            errors: errors.length > 0 ? errors : undefined,
            message:
                skippedDates.length > 0
                    ? `${totalCreated} agendamentos criados (${skippedDates.length} data(s) já ocupada(s) foram puladas).`
                    : `${totalCreated} agendamentos criados com sucesso para a série recorrente.`,
        })

    } catch (error) {
        request.log.error('appointments/recurring', { error: error instanceof Error ? error.message : String(error) })
        console.error('Recurring appointment error:', error)
        return NextResponse.json(
            { error: 'Erro interno do servidor' },
            { status: 500 }
        )
    }
})

export const GET = withAxiom(async (request: AxiomRequest) => {
    try {
        const headerUserId = request.headers.get('x-user-id')
        const headerRole = request.headers.get('x-user-role')
        const headerClinicId = request.headers.get('x-clinic-id')
        const allowedRoles = ['SUPER_ADMIN', 'CLINIC_ADMIN', 'RECEPTIONIST', 'DOCTOR']

        let effectiveClinicId: string | null = null
        let effectiveRole: string | null = headerRole

        // Fast-path: aproveita contexto autenticado e sanitizado pelo middleware sem round-trips duplicados
        if (headerUserId && headerRole && headerClinicId) {
            if (!allowedRoles.includes(headerRole)) {
                return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })
            }
            effectiveClinicId = headerClinicId
        } else {
            const supabaseAuth = (await createClient()) as any
            const { data: { user }, error: authError } = await supabaseAuth.auth.getUser()
            if (authError || !user) {
                return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
            }

            const { data: profile } = await supabaseAuth
                .from('users')
                .select('role, clinic_id')
                .eq('id', user.id)
                .single()

            if (!profile) {
                return NextResponse.json({ error: 'Perfil não encontrado' }, { status: 404 })
            }

            effectiveRole = profile.role
            if (!effectiveRole || !allowedRoles.includes(effectiveRole)) {
                return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })
            }

            const { clinicId: resolvedClinicId } = await resolveClinicId({
                profileClinicId: profile.clinic_id,
                profileRole: profile.role,
            })
            effectiveClinicId = headerClinicId || resolvedClinicId || profile.clinic_id
        }

        if (!effectiveClinicId) {
            return NextResponse.json([])
        }

        const { searchParams } = new URL(request.url)
        const activeOnly = searchParams.get('active') !== 'false'
        const patientId = searchParams.get('patient_id')
        const studentId = searchParams.get('student_id')
        const doctorId = searchParams.get('doctor_id')

        const adminClient = createServiceRoleClient() as any
        let query = adminClient
            .from('recurring_appointment_series')
            .select(`
                *,
                patient:patients(id, full_name, phone),
                student:students!recurring_appointment_series_student_id_fkey(id, full_name, contact_phone, program),
                doctor:doctors!recurring_appointment_series_doctor_id_fkey(id, user:users(full_name), specialty),
                co_doctor:doctors!recurring_appointment_series_co_doctor_id_fkey(id, user:users(full_name), specialty),
                created_by_user:users!recurring_appointment_series_created_by_fkey(full_name)
            `)
            .eq('clinic_id', effectiveClinicId)
            .order('created_at', { ascending: false })

        if (activeOnly) {
            query = query.eq('is_active', true)
        }
        if (patientId) {
            query = query.eq('patient_id', patientId)
        }
        if (studentId) {
            query = query.eq('student_id', studentId)
        }
        if (doctorId) {
            query = query.or(`doctor_id.eq.${doctorId},co_doctor_id.eq.${doctorId}`)
        }

        const { data: series, error } = await query

        if (error) {
            console.error('Error fetching recurring series:', error)
            return NextResponse.json(
                { error: 'Erro ao buscar séries recorrentes' },
                { status: 500 }
            )
        }

        return NextResponse.json(series || [])

    } catch (error) {
        request.log.error('appointments/recurring', { error: error instanceof Error ? error.message : String(error) })
        console.error('Recurring series list error:', error)
        return NextResponse.json(
            { error: 'Erro interno do servidor' },
            { status: 500 }
        )
    }
})
