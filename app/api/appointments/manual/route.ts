import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
/**
 * POST /api/appointments/manual
 * Create a manual appointment (walk-in booking by receptionist)
 */
import { NextResponse, type NextRequest } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { v4 as uuidv4 } from 'uuid'
import QRCode from 'qrcode'
import { generateQRToken } from '@/lib/utils/qr-code'
import { isWithinSchedule, resolveAppointmentPrice } from '@/lib/utils/schedule-validation'

// Types
interface QuickPatientRegistration {
    full_name: string
    phone: string
    date_of_birth?: string
    cpf?: string
    email?: string
}

interface ManualPaymentDetails {
    type: 'cash' | 'debit_card' | 'credit_card' | 'pix_presencial' | 'health_insurance' | 'payment_link' | 'courtesy' | 'to_be_paid'
    amount_paid?: number
    health_insurance_id?: string
    insurance_card_number?: string
    insurance_card_validity?: string
    notes?: string
}

interface ScheduleOverrides {
    ignore_schedule_constraints?: boolean
    allow_double_booking?: boolean
    override_blocked_dates?: boolean
    reason?: string
}

interface NotificationSettings {
    send_sms?: boolean
    send_whatsapp?: boolean
    send_email?: boolean
}

interface ManualAppointmentRequest {
    clinic_id: string
    patient_id?: string
    quick_registration?: QuickPatientRegistration
    doctor_id?: string
    co_doctor_id?: string | null
    doctor_ids?: string[] // Múltiplos terapeutas no mesmo compromisso
    appointment_date: string // YYYY-MM-DD
    appointment_time: string // HH:MM
    duration_minutes?: number
    type?: 'presencial' | 'telemedicina'
    payment?: ManualPaymentDetails
    overrides?: ScheduleOverrides
    notifications?: NotificationSettings
    notes?: string
    lock_id?: string // PREMIUM: Anti-overbooking lock ID
    is_block?: boolean // Compromisso/Bloqueio interno (sem paciente)
    block_title?: string // Título do bloqueio (ex: "Reunião de Equipe")
    block_notes?: string // Observação / Motivo detalhado do bloqueio (ex: "Reunião com os pais")
    specialty?: string
    is_supervision?: boolean // Supervisão Técnica/Clínica (sem paciente)
    professional_supervised_id?: string // Profissional que receberá supervisão
    supervision_notes?: string // Anotações e pauta da supervisão
    is_student?: boolean // Aluna / Mentoria (sem paciente e sem prontuário clínico)
    student_id?: string // ID da aluna cadastrada
    mentoring_notes?: string // Pauta e anotações da mentoria
}

function buildTimeVariants(rawTime: string): string[] {
    const trimmed = (rawTime || '').trim()
    if (!trimmed) return []
    const shortTime = trimmed.slice(0, 5)
    const fullTime = shortTime.length === 5 ? `${shortTime}:00` : trimmed
    return Array.from(new Set([shortTime, fullTime]))
}

function logManualRejection(
    status: 400 | 409,
    code: string,
    meta: {
        clinicId?: string | null
        doctorId?: string | null
        appointmentDate?: string | null
        appointmentTime?: string | null
        modality?: string
    } = {}
) {
    const parts = [
        `code=${code}`,
        meta.modality ? `mode=${meta.modality}` : null,
        meta.clinicId ? `clinic=${meta.clinicId}` : null,
        meta.doctorId ? `doctor=${meta.doctorId}` : null,
        meta.appointmentDate ? `date=${meta.appointmentDate}` : null,
        meta.appointmentTime ? `time=${String(meta.appointmentTime).slice(0, 5)}` : null,
    ].filter(Boolean)
    console.warn(`WARN [APPOINTMENTS_MANUAL] ${status} | ${parts.join(' | ')}`)
}

export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()

        // Get current user
        const { data: { user }, error: authError } = await supabase.auth.getUser()

        if (authError || !user) {
            return NextResponse.json(
                { error: 'Não autorizado' },
                { status: 401 }
            )
        }

        // Get user profile to check permissions
        const { data: profile } = await supabase
            .from('users')
            .select('id, role, clinic_id, is_coordinator, email')
            .eq('id', user.id)
            .single()

        if (!profile) {
            return NextResponse.json(
                { error: 'Perfil não encontrado' },
                { status: 404 }
            )
        }

        // Check permissions
        const allowedRoles = ['SUPER_ADMIN', 'CLINIC_ADMIN', 'RECEPTIONIST', 'DOCTOR']
        if (!allowedRoles.includes(profile.role)) {
            return NextResponse.json(
                { error: 'Sem permissão para criar agendamentos manuais' },
                { status: 403 }
            )
        }

        const body: ManualAppointmentRequest = await request.json()
        const modality = body.is_student
            ? 'student'
            : body.is_supervision
                ? 'supervision'
                : body.is_block
                    ? 'block'
                    : 'patient'

        // Extrai lista de profissionais (suporta tanto doctor_ids[] quanto doctor_id singular)
        const requestedDoctorIds: string[] = (
            Array.isArray(body.doctor_ids) && body.doctor_ids.length > 0
                ? body.doctor_ids.filter(Boolean)
                : body.doctor_id ? [body.doctor_id] : []
        )

        const primaryDoctorId = requestedDoctorIds[0]

        // Validate required fields
        if (!primaryDoctorId || !body.appointment_date || !body.appointment_time) {
            logManualRejection(400, 'MISSING_REQUIRED_FIELDS', {
                clinicId: profile.clinic_id,
                doctorId: primaryDoctorId,
                appointmentDate: body.appointment_date,
                appointmentTime: body.appointment_time,
                modality,
            })
            return NextResponse.json(
                { error: 'Médico/Terapeuta, data e hora são obrigatórios' },
                { status: 400 }
            )
        }

        // Validação de exclusividade entre modalidades
        if (body.is_student && body.is_supervision) {
            logManualRejection(400, 'INVALID_MODALITY', {
                clinicId: profile.clinic_id,
                doctorId: primaryDoctorId,
                appointmentDate: body.appointment_date,
                appointmentTime: body.appointment_time,
                modality,
            })
            return NextResponse.json(
                { error: 'Agendamento não pode ser simultaneamente Supervisão e Aluna/Mentoria' },
                { status: 400 }
            )
        }

        if (body.is_student && !body.student_id) {
            logManualRejection(400, 'MISSING_STUDENT', {
                clinicId: profile.clinic_id,
                doctorId: primaryDoctorId,
                appointmentDate: body.appointment_date,
                appointmentTime: body.appointment_time,
                modality,
            })
            return NextResponse.json(
                { error: 'Selecione ou cadastre uma aluna para este agendamento' },
                { status: 400 }
            )
        }

        // Bloqueios internos, supervisão técnica e mentoria de alunas não precisam de paciente
        if (!body.is_block && !body.is_supervision && !body.is_student && !body.patient_id && !body.quick_registration) {
            logManualRejection(400, 'MISSING_PATIENT', {
                clinicId: profile.clinic_id,
                doctorId: primaryDoctorId,
                appointmentDate: body.appointment_date,
                appointmentTime: body.appointment_time,
                modality,
            })
            return NextResponse.json(
                { error: 'Paciente ou dados para cadastro são obrigatórios' },
                { status: 400 }
            )
        }

        // Use clinic from profile (safer) unless SUPER_ADMIN overriding it
        const clinicId = profile.role === 'SUPER_ADMIN' ? (body.clinic_id || profile.clinic_id) : profile.clinic_id

        // Validate all doctors belong to clinic
        const { data: doctorsFound, error: doctorsError } = await supabase
            .from('doctors')
            .select('id, user_id, consultation_price, specialty, allows_supervision, user:users(full_name)')
            .in('id', requestedDoctorIds)
            .eq('clinic_id', clinicId)

        if (doctorsError || !doctorsFound || doctorsFound.length === 0) {
            return NextResponse.json(
                { error: 'Nenhum profissional válido encontrado para esta clínica' },
                { status: 404 }
            )
        }

        const doctor = doctorsFound.find(d => d.id === primaryDoctorId) || doctorsFound[0]

        // Validação específica para Supervisão Técnica
        if (body.is_supervision) {
            if (!doctor.allows_supervision) {
                return NextResponse.json(
                    { error: 'O profissional selecionado não possui permissão para registrar supervisão técnica.' },
                    { status: 403 }
                )
            }

            if (body.professional_supervised_id) {
                const { data: supDoc, error: supErr } = await supabase
                    .from('doctors')
                    .select('id, user:users(full_name)')
                    .eq('id', body.professional_supervised_id)
                    .eq('clinic_id', clinicId)
                    .single()

                if (supErr || !supDoc) {
                    return NextResponse.json(
                        { error: 'Profissional supervisionado não encontrado nesta clínica.' },
                        { status: 404 }
                    )
                }
            }
        }

        // Permissão para bloqueios de agenda / compromissos:
        // SUPER_ADMIN, CLINIC_ADMIN, RECEPTIONIST e coordenadores podem agendar para qualquer profissional da clínica.
        // Se for um DOCTOR comum, ele pode agendar se o seu próprio perfil for um dos participantes do compromisso.
        if (body.is_block) {
            const isAdminOrStaff = (
                profile.role === 'SUPER_ADMIN' ||
                profile.role === 'CLINIC_ADMIN' ||
                profile.role === 'RECEPTIONIST' ||
                (profile as any).is_coordinator === true
            )

            if (!isAdminOrStaff) {
                const isParticipating = doctorsFound.some(d =>
                    d.user_id === user.id ||
                    d.id === user.id ||
                    d.id === profile.id ||
                    d.user_id === profile.id
                )
                if (!isParticipating) {
                    return NextResponse.json(
                        { error: 'Você não tem permissão para incluir compromissos para outros profissionais sem ser administrador ou participante.' },
                        { status: 403 }
                    )
                }
            }
        }

        // Get or create patient (pular para bloqueios internos, supervisão técnica e mentoria de aluna)
        let patientId: string | null = body.patient_id || null
        let patient: any = null
        let studentRecord: any = null

        if (body.is_student && body.student_id) {
            const { data: std, error: stdError } = await supabase
                .from('students')
                .select('id, full_name, contact_phone, contact_email, clinic_id')
                .eq('id', body.student_id)
                .eq('clinic_id', clinicId)
                .single()

            if (stdError || !std) {
                return NextResponse.json(
                    { error: 'Aluna selecionada não encontrada nesta clínica' },
                    { status: 404 }
                )
            }
            studentRecord = std
        }

        if (!body.is_block && !body.is_supervision && !body.is_student) {
            if (!patientId && body.quick_registration) {
                // Quick registration
                const { full_name, phone, date_of_birth, cpf, email } = body.quick_registration

                if (!full_name || !phone) {
                    logManualRejection(400, 'MISSING_QUICK_REGISTRATION_FIELDS', {
                        clinicId,
                        doctorId: primaryDoctorId,
                        appointmentDate: body.appointment_date,
                        appointmentTime: body.appointment_time,
                        modality,
                    })
                    return NextResponse.json(
                        { error: 'Nome e telefone são obrigatórios para cadastro rápido' },
                        { status: 400 }
                    )
                }

                // Check if patient with same phone or CPF exists IN THIS CLINIC
                let existingPatient = null

                if (cpf) {
                    const { data } = await supabase
                        .from('patients')
                        .select('id')
                        .eq('clinic_id', clinicId)
                        .eq('cpf', cpf.replace(/\D/g, ''))
                        .single()
                    existingPatient = data
                }

                if (!existingPatient) {
                    const { data } = await supabase
                        .from('patients')
                        .select('id')
                        .eq('clinic_id', clinicId)
                        .eq('phone', phone.replace(/\D/g, ''))
                        .single()
                    existingPatient = data
                }

                if (existingPatient) {
                    patientId = existingPatient.id
                } else {
                    // Create new patient
                    const { data: newPatient, error: patientError } = await supabase
                        .from('patients')
                        .insert({
                            full_name,
                            phone: phone.replace(/\D/g, ''),
                            date_of_birth: date_of_birth || null,
                            cpf: cpf ? cpf.replace(/\D/g, '') : null,
                            email: email || null,
                            clinic_id: clinicId,
                            created_at: new Date().toISOString(),
                        })
                        .select('id')
                        .single()

                    if (patientError) {
                        console.error('Error creating patient:', patientError)
                        return NextResponse.json(
                            { error: 'Erro ao cadastrar paciente' },
                            { status: 500 }
                        )
                    }

                    patientId = newPatient.id
                }
            }

            // Validate patient exists
            let { data: patientData } = await supabase
                .from('patients')
                .select('id, full_name, email, phone, clinic_id')
                .eq('id', patientId)
                .single()

            // Blindagem: Se o client com RLS falhar pontualmente por contexto de sessão, valida via service role estritamente na mesma clinica
            if (!patientData) {
                const supabaseAdmin = createServiceRoleClient()
                const { data: fallbackPatient } = await supabaseAdmin
                    .from('patients')
                    .select('id, full_name, email, phone, clinic_id')
                    .eq('id', patientId)
                    .eq('clinic_id', clinicId)
                    .single()
                patientData = fallbackPatient
            }

            patient = patientData

            if (!patient) {
                return NextResponse.json(
                    { error: 'Paciente não encontrado' },
                    { status: 404 }
                )
            }

            if (patient.clinic_id !== clinicId) {
                logManualRejection(400, 'PATIENT_CLINIC_MISMATCH', {
                    clinicId,
                    doctorId: primaryDoctorId,
                    appointmentDate: body.appointment_date,
                    appointmentTime: body.appointment_time,
                    modality,
                })
                console.error(`Mismatch: Patient ${patient.id} (Clinic ${patient.clinic_id}) vs Request Clinic ${clinicId}`)
                return NextResponse.json(
                    {
                        error: 'Paciente pertence a outra clínica',
                        details: 'O paciente selecionado não está vinculado a esta clínica. Atualize a página.'
                    },
                    { status: 400 }
                )
            }
        }

        // PREMIUM: Validate lock if provided
        if (body.lock_id) {
            // Verify lock belongs to this user and is still active
            const { data: lock } = await supabase
                .from('appointment_slot_locks')
                .select('id, locked_by, expires_at, lock_status, doctor_id, slot_datetime')
                .eq('id', body.lock_id)
                .single()

            if (!lock) {
                return NextResponse.json(
                    { error: 'Lock de slot inválido ou expirado', code: 'INVALID_LOCK' },
                    { status: 410 } // Gone
                )
            }

            if (lock.locked_by !== user.id) {
                return NextResponse.json(
                    { error: 'Lock pertence a outro usuário', code: 'LOCK_OWNERSHIP' },
                    { status: 403 }
                )
            }

            if (lock.lock_status !== 'ACTIVE') {
                return NextResponse.json(
                    { error: `Lock já foi ${lock.lock_status.toLowerCase()}`, code: 'LOCK_USED' },
                    { status: 410 }
                )
            }

            if (new Date(lock.expires_at) < new Date()) {
                return NextResponse.json(
                    { error: 'Lock expirou. Tente reservar o horário novamente', code: 'LOCK_EXPIRED' },
                    { status: 410 }
                )
            }

            // Verify lock matches the appointment details
            const lockDateTime = new Date(lock.slot_datetime)
            const requestDateTime = new Date(`${body.appointment_date}T${body.appointment_time}`)

            if (lock.doctor_id !== body.doctor_id || lockDateTime.getTime() !== requestDateTime.getTime()) {
                logManualRejection(400, 'LOCK_MISMATCH', {
                    clinicId,
                    doctorId: primaryDoctorId,
                    appointmentDate: body.appointment_date,
                    appointmentTime: body.appointment_time,
                    modality,
                })
                return NextResponse.json(
                    { error: 'Lock não corresponde aos dados do agendamento', code: 'LOCK_MISMATCH' },
                    { status: 400 }
                )
            }
        }

        // TRAVA DE HORÁRIO: Validate appointment time against doctor's configured schedule
        const WORLDSENSORY_CLINIC_ID = '4c13e586-5390-4393-a180-2c9dd7ed81c7'
        const JESSICA_USER_ID = 'd9c6ac75-bc7c-431a-ba76-73ecb268fef8'
        const isJessicaWorldSensory = (user.id === JESSICA_USER_ID || profile.email?.toLowerCase() === 'wsadm.jessica@gmail.com') && profile.clinic_id === WORLDSENSORY_CLINIC_ID

        if (!body.is_block && !body.overrides?.ignore_schedule_constraints && !isJessicaWorldSensory) {
            const scheduleCheck = await isWithinSchedule(
                supabase,
                primaryDoctorId,
                body.appointment_date,
                body.appointment_time,
                body.duration_minutes || 30
            )

            if (!scheduleCheck.valid) {
                logManualRejection(400, 'OUTSIDE_SCHEDULE', {
                    clinicId,
                    doctorId: primaryDoctorId,
                    appointmentDate: body.appointment_date,
                    appointmentTime: body.appointment_time,
                    modality,
                })
                return NextResponse.json(
                    {
                        error: scheduleCheck.message,
                        code: 'OUTSIDE_SCHEDULE',
                        message: scheduleCheck.message
                    },
                    { status: 400 }
                )
            }
        }

        // Liberar slots que possuam agendamentos previamente CANCELADOS para qualquer dos profissionais envolvidos,
        // garantindo que não ocorra violação da constraint única (appointments_doctor_id_appointment_date_appointment_time_key)
        const timeVariants = buildTimeVariants(body.appointment_time || '')
        try {
            const serviceClient = createServiceRoleClient() as any
            const { data: cancelledSlots } = await serviceClient
                .from('appointments')
                .select('id')
                .eq('clinic_id', clinicId)
                .in('doctor_id', requestedDoctorIds)
                .eq('appointment_date', body.appointment_date)
                .in('appointment_time', timeVariants)
                .eq('status', 'CANCELLED')

            if (cancelledSlots && cancelledSlots.length > 0) {
                const cancelledIds = cancelledSlots.map((s: { id: string }) => s.id)
                await serviceClient.from('patient_checkin_events').delete().in('appointment_id', cancelledIds)
                await serviceClient.from('appointment_qr_codes').delete().in('appointment_id', cancelledIds)
                await serviceClient.from('video_rooms').delete().in('appointment_id', cancelledIds)
                await serviceClient.from('appointments').delete().in('id', cancelledIds).eq('status', 'CANCELLED')
            }
        } catch (cleanErr) {
        request.log.error('appointments/manual', { error: cleanErr instanceof Error ? cleanErr.message : String(cleanErr) })
            console.warn('[appointments/manual] Aviso ao liberar slots cancelados residuais:', cleanErr)
        }

        // Check for schedule conflicts (alinhado ao índice único parcial: exclui CANCELLED, COMPLETED e NO_SHOW; permite encaixe sobre BLOCK)
        if (!body.is_block && !body.overrides?.allow_double_booking && !body.lock_id) {
            const conflictClient = createServiceRoleClient() as any
            const { data: existingSlots } = await conflictClient
                .from('appointments')
                .select('id, appointment_type, status')
                .eq('clinic_id', clinicId)
                .eq('doctor_id', primaryDoctorId)
                .eq('appointment_date', body.appointment_date)
                .in('appointment_time', timeVariants)
                .not('status', 'in', '("CANCELLED","COMPLETED","NO_SHOW")')

            const activeConflicts = (existingSlots || []).filter((slot: any) => slot.appointment_type !== 'BLOCK')
            const blockConflicts = (existingSlots || []).filter((slot: any) => slot.appointment_type === 'BLOCK')

            if (activeConflicts.length > 0) {
                logManualRejection(409, 'CONFLICT_APPOINTMENT', {
                    clinicId,
                    doctorId: primaryDoctorId,
                    appointmentDate: body.appointment_date,
                    appointmentTime: body.appointment_time,
                    modality,
                })
                return NextResponse.json(
                    {
                        error: 'Horário já ocupado na agenda',
                        conflict: true,
                        conflict_type: 'APPOINTMENT',
                        message: 'Já existe um atendimento agendado para este profissional nesta data e horário. Escolha outro horário disponível.',
                    },
                    { status: 409 }
                )
            }

            if (blockConflicts.length > 0 && !body.overrides?.ignore_schedule_constraints) {
                logManualRejection(409, 'CONFLICT_BLOCK', {
                    clinicId,
                    doctorId: primaryDoctorId,
                    appointmentDate: body.appointment_date,
                    appointmentTime: body.appointment_time,
                    modality,
                })
                return NextResponse.json(
                    {
                        error: 'Horário reservado por bloqueio interno',
                        conflict: true,
                        conflict_type: 'BLOCK',
                        message: 'Este horário possui um compromisso ou bloqueio interno na agenda. Escolha outro horário ou marque como encaixe autorizado.',
                    },
                    { status: 409 }
                )
            }

            if (body.co_doctor_id) {
                const { data: coSlots } = await conflictClient
                    .from('appointments')
                    .select('id, appointment_type, status')
                    .eq('clinic_id', clinicId)
                    .or(`doctor_id.eq.${body.co_doctor_id},co_doctor_id.eq.${body.co_doctor_id}`)
                    .eq('appointment_date', body.appointment_date)
                    .in('appointment_time', timeVariants)
                    .not('status', 'in', '("CANCELLED","COMPLETED","NO_SHOW")')

                const activeCoConflicts = (coSlots || []).filter((slot: any) => slot.appointment_type !== 'BLOCK')

                if (activeCoConflicts.length > 0) {
                    logManualRejection(409, 'CONFLICT_CO_DOCTOR', {
                        clinicId,
                        doctorId: primaryDoctorId,
                        appointmentDate: body.appointment_date,
                        appointmentTime: body.appointment_time,
                        modality,
                    })
                    return NextResponse.json(
                        {
                            error: 'Conflito de horário do co-terapeuta',
                            conflict: true,
                            conflict_type: 'CO_DOCTOR',
                            message: 'O co-terapeuta já possui um atendimento agendado nesta data e horário. Escolha outro horário ou profissional.',
                        },
                        { status: 409 }
                    )
                }
            }
        }

        // Calculate price - check schedule_price_ranges first, fallback to doctor default
        const priceResult = await resolveAppointmentPrice(
            supabase,
            primaryDoctorId,
            body.appointment_date,
            body.appointment_time,
            doctor.consultation_price || 0
        )
        let price = priceResult.price

        let resolvedInsurancePlanId: string | null = null
        if (body.payment?.type === 'health_insurance' && body.payment?.health_insurance_id) {
            const rawInsuranceId = body.payment.health_insurance_id
            const adminLookup = createServiceRoleClient() as any

            const { data: existingPlan } = await adminLookup
                .from('health_insurance_plans')
                .select('id')
                .or(`id.eq.${rawInsuranceId},health_insurance_id.eq.${rawInsuranceId}`)
                .limit(1)
                .maybeSingle()

            if (existingPlan?.id) {
                resolvedInsurancePlanId = existingPlan.id
            } else {
                const { data: insuranceRow } = await adminLookup
                    .from('health_insurances')
                    .select('id, name')
                    .eq('id', rawInsuranceId)
                    .maybeSingle()

                if (insuranceRow?.id) {
                    const { data: createdPlan } = await adminLookup
                        .from('health_insurance_plans')
                        .upsert(
                            {
                                id: insuranceRow.id,
                                health_insurance_id: insuranceRow.id,
                                name: insuranceRow.name || 'Plano Padrão',
                            },
                            { onConflict: 'id' }
                        )
                        .select('id')
                        .maybeSingle()

                    resolvedInsurancePlanId = createdPlan?.id || null
                }
            }

            if (resolvedInsurancePlanId) {
                // Get insurance price if different
                const { data: insurancePrice } = await supabase
                    .from('doctor_health_insurances')
                    .select('consultation_price')
                    .eq('doctor_id', primaryDoctorId)
                    .eq('health_insurance_plan_id', resolvedInsurancePlanId)
                    .maybeSingle()

                if (insurancePrice) {
                    price = insurancePrice.consultation_price
                }
            }
        }

        if (body.payment?.type === 'courtesy' || body.is_block) {
            price = 0
        }

        // Create appointment
        const appointmentId = uuidv4()

        // For walk-ins happening RIGHT NOW, ensure the time is slightly in the future
        // to bypass the future_appointment constraint
        let appointmentDate = body.appointment_date
        let appointmentTime = body.appointment_time

        // Using client date/time directly - no server adjustment

        // Build appointment data with correct column names (from working route.ts)
        const allDoctorNames = doctorsFound.map(d => (d as any).user?.full_name).filter(Boolean).join(', ')
        const hasMultipleDoctors = doctorsFound.length > 1

        let finalNotes: string | null = null
        if (body.is_student) {
            finalNotes = body.mentoring_notes ? `[Aluna / Mentoria] ${body.mentoring_notes}` : `[Aluna / Mentoria] ${studentRecord?.full_name || ''}`.trim()
        } else if (body.is_supervision) {
            finalNotes = body.supervision_notes ? `[Supervisão Técnica] ${body.supervision_notes}` : '[Supervisão Técnica]'
        } else if (body.is_block) {
            const rawTitle = body.block_title || 'Compromisso Interno'
            const rawNotes = body.block_notes ? ` • ${body.block_notes}` : ''
            finalNotes = `${rawTitle}${rawNotes}`
            if (hasMultipleDoctors) {
                finalNotes = `${finalNotes} (Equipe: ${allDoctorNames})`
            }
        } else {
            finalNotes = body.notes || null
            if (hasMultipleDoctors) {
                finalNotes = finalNotes ? `${finalNotes} [Equipe: ${allDoctorNames}]` : `[Equipe: ${allDoctorNames}]`
            }
        }

        const isNonPatient = !!(body.is_block || body.is_supervision || body.is_student)

        const appointmentData: Record<string, unknown> = {
            id: appointmentId,
            clinic_id: clinicId,
            doctor_id: primaryDoctorId,
            co_doctor_id: body.co_doctor_id || null,
            patient_id: isNonPatient ? null : patientId,
            student_id: body.is_student ? (body.student_id || null) : null,
            appointment_date: appointmentDate,
            appointment_time: appointmentTime,
            status: 'CONFIRMED',
            payment_type: isNonPatient ? 'PARTICULAR' : (body.payment?.type === 'health_insurance' ? 'CONVENIO' : 'PARTICULAR'),
            appointment_type: body.is_student ? 'STUDENT' : (body.is_supervision ? 'SUPERVISION' : (body.is_block ? 'BLOCK' : (body.type === 'telemedicina' ? 'online' : 'presencial'))),
            professional_supervised_id: body.is_supervision ? (body.professional_supervised_id || null) : null,
            supervision_notes: body.is_supervision ? (body.supervision_notes || null) : null,
            mentoring_notes: body.is_student ? (body.mentoring_notes || null) : null,
            schedule_overrides: {
                ...(body.overrides || {}),
                block_title: body.block_title || 'Compromisso Interno',
                block_notes: body.block_notes || null,
            },
            waiting_room_notes: finalNotes,
            reception_notes: body.is_block ? (body.block_notes || null) : (body.specialty ? `[ESP:${body.specialty}]` : null),
        }

        // Generate video link for telemedicine appointments
        if (body.type === 'telemedicina') {
            const { generateVideoRoomUrl } = await import('@/lib/utils/video')
            appointmentData.video_link = generateVideoRoomUrl(appointmentId)
        }

        // Add optional insurance fields if using health insurance
        if (body.payment?.type === 'health_insurance' && body.payment?.health_insurance_id) {
            if (resolvedInsurancePlanId) {
                appointmentData.health_insurance_plan_id = resolvedInsurancePlanId
                appointmentData.insurance_card_number = body.payment.insurance_card_number || null
            } else {
                appointmentData.insurance_card_number = body.payment.insurance_card_number || null
            }
        }


        let { error: appointmentError } = await supabase
            .from('appointments')
            .insert(appointmentData)

        if (appointmentError && appointmentError.code === '23505') {
            try {
                const serviceClient = createServiceRoleClient() as any
                const { data: residualCancelled } = await serviceClient
                    .from('appointments')
                    .select('id')
                    .eq('clinic_id', clinicId)
                    .eq('doctor_id', primaryDoctorId)
                    .eq('appointment_date', appointmentDate)
                    .in('appointment_time', timeVariants)
                    .eq('status', 'CANCELLED')
                    .maybeSingle()

                if (residualCancelled) {
                    await serviceClient.from('patient_checkin_events').delete().eq('appointment_id', residualCancelled.id)
                    await serviceClient.from('appointment_qr_codes').delete().eq('appointment_id', residualCancelled.id)
                    await serviceClient.from('video_rooms').delete().eq('appointment_id', residualCancelled.id)
                    await serviceClient.from('appointments').delete().eq('id', residualCancelled.id)

                    const retryResult = await supabase
                        .from('appointments')
                        .insert(appointmentData)

                    appointmentError = retryResult.error
                }
            } catch {
                // Melhor esforço de limpeza de registro cancelado residual; erro original 23505 tratado abaixo
            }
        }

        if (appointmentError) {
            const isUniqueViolation = appointmentError.code === '23505'
            if (isUniqueViolation) {
                logManualRejection(409, 'CONFLICT_UNIQUE_23505', {
                    clinicId,
                    doctorId: primaryDoctorId,
                    appointmentDate,
                    appointmentTime,
                    modality,
                })
            } else {
                console.error('Error creating appointment:', JSON.stringify(appointmentError, null, 2))
            }
            return NextResponse.json(
                {
                    error: isUniqueViolation 
                        ? 'Já existe um atendimento ou compromisso agendado para este profissional nesta data e horário.' 
                        : 'Erro ao criar agendamento',
                    details: isUniqueViolation 
                        ? 'O horário selecionado já está ocupado na agenda. Verifique os horários disponíveis antes de prosseguir.' 
                        : appointmentError.message,
                    hint: isUniqueViolation ? 'Selecione outro horário na grade.' : (appointmentError.hint || undefined)
                },
                { status: isUniqueViolation ? 409 : 500 }
            )
        }

        // Se houver mais terapeutas participantes (reunião de equipe ou atendimento multidisciplinar),
        // cria os registros espelhados para cada profissional adicional na mesma clínica/horário
        if (hasMultipleDoctors) {
            const additionalAppointments = requestedDoctorIds.slice(1).map(addDocId => ({
                id: uuidv4(),
                clinic_id: clinicId,
                doctor_id: addDocId,
                patient_id: isNonPatient ? null : patientId,
                student_id: body.is_student ? (body.student_id || null) : null,
                appointment_date: appointmentDate,
                appointment_time: appointmentTime,
                status: 'CONFIRMED',
                payment_type: isNonPatient ? 'PARTICULAR' : (body.payment?.type === 'health_insurance' ? 'CONVENIO' : 'PARTICULAR'),
                appointment_type: body.is_student ? 'STUDENT' : (body.is_supervision ? 'SUPERVISION' : (body.is_block ? 'BLOCK' : (body.type === 'telemedicina' ? 'online' : 'presencial'))),
                professional_supervised_id: body.is_supervision ? (body.professional_supervised_id || null) : null,
                supervision_notes: body.is_supervision ? (body.supervision_notes || null) : null,
                mentoring_notes: body.is_student ? (body.mentoring_notes || null) : null,
                schedule_overrides: {
                    ...(body.overrides || {}),
                    block_title: body.block_title || 'Compromisso Interno',
                    block_notes: body.block_notes || null,
                },
                waiting_room_notes: finalNotes,
                reception_notes: body.is_block ? (body.block_notes || null) : (body.specialty ? `[ESP:${body.specialty}]` : null),
                video_link: appointmentData.video_link || null
            }))

            const { error: addError } = await supabase
                .from('appointments')
                .insert(additionalAppointments)

            if (addError) {
                // Fallback resiliente: se o insert em lote falhar por conflito pontual de um profissional,
                // insere individualmente para garantir que os demais membros da equipe recebam o compromisso.
                for (const singleItem of additionalAppointments) {
                    const { error: singleErr } = await supabase
                        .from('appointments')
                        .insert(singleItem)
                    if (singleErr && singleErr.code !== '23505') {
                        console.warn('Aviso: Erro ao inserir compromisso individual para equipe:', singleErr)
                    }
                }
            }
        }

        // Create video_room for telemedicine appointments (CRITICAL: needed for drawer display)
        let videoRoom = null
        if (body.type === 'telemedicina') {
            const roomId = `room_${appointmentId.substring(0, 8)}_${Date.now()}`
            const patientToken = `patient_${Math.random().toString(36).substring(2, 15)}${Math.random().toString(36).substring(2, 15)}`
            const doctorToken = `doctor_${Math.random().toString(36).substring(2, 15)}${Math.random().toString(36).substring(2, 15)}`

            // Use service role for video room creation to bypass RLS (authenticated users only have SELECT permission)
            const serviceClient = createServiceRoleClient()
            const { data: createdRoom, error: roomError } = await serviceClient
                .from('video_rooms')
                .insert({
                    appointment_id: appointmentId,
                    room_id: roomId,
                    patient_token: patientToken,
                    doctor_token: doctorToken,
                })
                .select()
                .single()

            if (roomError) {
                console.error('[VIDEO_ROOM] Error creating room:', roomError)
                // Don't fail the appointment creation, just log the error
            } else {
                videoRoom = createdRoom
                console.log('[VIDEO_ROOM] Created video room for telemedicina appointment:', roomId)
            }
        }

        // Create financial entry if payment was made at counter (skip for blocks, supervision and student mentoring)
        if (!body.is_block && !body.is_supervision && !body.is_student) {
            try {
                const paidAtCounter = body.payment?.type ? ['cash', 'debit_card', 'credit_card', 'pix_presencial'].includes(body.payment.type) : false

                if (paidAtCounter && price > 0 && body.payment) {
                    await supabase
                        .from('financial_entries')
                        .insert({
                            clinic_id: clinicId,
                            type: 'INCOME',
                            entry_type: 'INCOME',
                            category: 'consultation',
                            description: `Consulta - ${patient?.full_name || 'Paciente'}`,
                            amount: body.payment.amount_paid || price,
                            payment_method: body.payment.type.toUpperCase(),
                            status: 'PAID',
                            paid_at: new Date().toISOString(),
                            due_date: appointmentDate || new Date().toISOString().split('T')[0],
                            reference_type: 'appointment',
                            reference_id: appointmentId,
                            created_by: user.id,
                        })
                }
            } catch (finError) {
        request.log.error('appointments/manual', { error: finError instanceof Error ? finError.message : String(finError) })
                console.warn('Non-critical: Failed to create financial entry (schema mismatch?)', finError)
            }
        }

        // PREMIUM: Confirm lock if provided
        if (body.lock_id) {
            try {
                await supabase.rpc('confirm_slot_lock', {
                    p_lock_id: body.lock_id,
                    p_appointment_id: appointmentId
                })

                // Audit log
                await supabase.from('appointment_lock_audit').insert({
                    lock_id: body.lock_id,
                    action: 'CONFIRMED',
                    user_id: user.id,
                    metadata: { appointment_id: appointmentId }
                })
            } catch (lockError) {
        request.log.error('appointments/manual', { error: lockError instanceof Error ? lockError.message : String(lockError) })
                console.warn('Non-critical: Failed to confirm lock (schema mismatch?)', lockError)
            }
        }

        // Generate QR Code automatically (apenas para consultas presenciais de pacientes)
        let qrCodeData = null
        if (!isNonPatient) {
            try {
                const qrToken = generateQRToken(appointmentId)
                const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.clinigo.app'
                const checkinUrl = `${baseUrl}/checkin/${appointmentId}`

                // Generate QR code image as base64 data URL
                const qrImageDataUrl = await QRCode.toDataURL(checkinUrl, {
                    width: 400,
                    margin: 2,
                    color: {
                        dark: '#000000',
                        light: '#FFFFFF'
                    },
                    errorCorrectionLevel: 'M'
                })

                // Build QR data payload
                const qrData = {
                    appointmentId,
                    patientId,
                    doctorId: body.doctor_id,
                    clinicId,
                    scheduledDate: appointmentDate,
                    scheduledTime: appointmentTime,
                    checkinUrl,
                    qrCodeImage: qrImageDataUrl
                }

                // Save QR code to database
                const scheduledDateTime = new Date(`${appointmentDate}T${appointmentTime}`)
                const { data: qrRecord, error: qrError } = await supabase
                    .from('appointment_qr_codes')
                    .insert({
                        appointment_id: appointmentId,
                        clinic_id: clinicId,
                        qr_token: qrToken,
                        qr_data: qrData,
                        expires_at: scheduledDateTime.toISOString() // Expires at appointment time
                    } as any)
                    .select()
                    .single()

                if (!qrError && qrRecord) {
                    const qr = qrRecord as any
                    qrCodeData = {
                        id: qr.id,
                        token: qrToken,
                        image: qrImageDataUrl,
                        url: checkinUrl,
                        expires_at: qr.expires_at
                    }
                } else {
                    console.warn('Non-critical: Failed to create QR code', qrError)
                }
            } catch (qrGenerationError) {
        request.log.error('appointments/manual', { error: qrGenerationError instanceof Error ? qrGenerationError.message : String(qrGenerationError) })
                console.warn('Non-critical: QR code generation failed', qrGenerationError)
            }
        }

        // Fetch complete appointment data with relations for the response
        const { data: fullAppointment } = await supabase
            .from('appointments')
            .select(`
                *,
                patient:patients!appointments_patient_id_fkey(id, full_name, email, phone),
                student:students!appointments_student_id_fkey(id, full_name, contact_phone, contact_email, program),
                doctor:doctors!appointments_doctor_id_fkey(id, user:users(full_name)),
                clinic:clinics!appointments_clinic_id_fkey(id, name)
            `)
            .eq('id', appointmentId)
            .single()

        const appointmentWithRelations = fullAppointment as any

        // Send email notification if enabled (skip for blocks, supervision and student mentoring)
        if (!body.is_block && !body.is_supervision && !body.is_student && body.notifications?.send_email && patient?.email) {
            try {
                const { sendEmailMultiTenant } = await import('@/lib/services/email-multi-tenant')
                const doctorFullName = appointmentWithRelations?.doctor?.user?.full_name || (doctor as any).user?.full_name || 'Médico'
                const clinicName = appointmentWithRelations?.clinic?.name || 'Clínica'
                const checkinUrl = qrCodeData?.url || `${process.env.NEXT_PUBLIC_APP_URL || 'https://www.clinigo.app'}/checkin/${appointmentId}`

                // Generate QR code image for presencial appointments
                let qrCodeImageHtml = ''
                const isTelemedicina = body.type === 'telemedicina'

                if (!isTelemedicina && qrCodeData?.image) {
                    // Use the QR API URL instead of base64 data URL for better email client compatibility
                    const qrBaseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://clinigo.app'
                    const qrImageUrl = `${qrBaseUrl}/api/qr?id=${appointmentId}`
                    qrCodeImageHtml = `
                        <div style="text-align: center; margin: 20px 0;">
                            <img src="${qrImageUrl}" alt="QR Code Check-in" width="200" height="200" style="width: 200px; height: 200px;"/>
                            <p style="color: #6b7280; font-size: 12px; margin-top: 8px;">Escaneie o QR Code no dia da consulta para fazer check-in</p>
                        </div>
                    `
                }

                // Video link section for telemedicine
                let videoLinkHtml = ''
                if (isTelemedicina && videoRoom) {
                    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.clinigo.app'
                    const videoUrl = `${baseUrl}/video/${appointmentId}?token=${(videoRoom as any).patient_token}`
                    videoLinkHtml = `
                        <div style="background: #dbeafe; padding: 16px; border-radius: 8px; margin: 16px 0; border-left: 4px solid #3b82f6;">
                            <h3 style="color: #1e40af; margin: 0 0 8px 0;">Link da Teleconsulta</h3>
                            <p style="margin: 0 0 12px 0;">Acesse o link abaixo no horário da consulta:</p>
                            <p style="text-align: center;">
                                <a href="${videoUrl}" style="display: inline-block; background: #3b82f6; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold;">
                                    Acessar Consulta Online
                                </a>
                            </p>
                        </div>
                    `
                }

                // Pre-checkin section for in-person appointments
                let checkinHtml = ''
                if (!isTelemedicina) {
                    checkinHtml = `
                        <h3 style="color: #3b82f6;">Faça seu Pré-Check-in Online</h3>
                        <p>Agilize seu atendimento fazendo o pré-check-in antes da consulta:</p>
                        <p style="text-align: center;">
                            <a href="${checkinUrl}" style="display: inline-block; background: #10b981; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold;">
                                Fazer Pré-Check-in
                            </a>
                        </p>
                        ${qrCodeImageHtml}
                    `
                }

                await sendEmailMultiTenant({
                    clinicId,
                    to: patient.email,
                    subject: `Consulta Confirmada - ${appointmentDate} às ${appointmentTime}`,
                    html: `
                        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
                            <h2 style="color: #10b981;">Agendamento Confirmado</h2>
                            <p>Olá <strong>${patient.full_name}</strong>,</p>
                            <p>Sua consulta foi agendada com sucesso:</p>
                            <div style="background: #f3f4f6; padding: 16px; border-radius: 8px; margin: 16px 0;">
                                <p style="margin: 4px 0;"><strong>Médico:</strong> Dr(a). ${doctorFullName}</p>
                                <p style="margin: 4px 0;"><strong>Data:</strong> ${appointmentDate}</p>
                                <p style="margin: 4px 0;"><strong>Horário:</strong> ${appointmentTime}</p>
                                <p style="margin: 4px 0;"><strong>Clínica:</strong> ${clinicName}</p>
                                <p style="margin: 4px 0;"><strong>Tipo:</strong> ${isTelemedicina ? 'Teleconsulta' : 'Presencial'}</p>
                            </div>
                            ${videoLinkHtml}
                            ${checkinHtml}
                            <p style="color: #6b7280; font-size: 14px; margin-top: 24px;">
                                Este e-mail foi enviado automaticamente. Caso precise cancelar ou reagendar, entre em contato com a clínica.
                            </p>
                        </div>
                    `,
                })
                console.info('[NOTIFICATION] E-mail de confirmacao enviado | appointmentId=' + appointmentId)
            } catch (emailError) {
        request.log.error('appointments/manual', { error: emailError instanceof Error ? emailError.message : String(emailError) })
                console.error('[NOTIFICATION] Email send failed:', emailError)
                // Non-blocking - don't fail the appointment creation
            }
        }

        // Send WhatsApp notification if enabled (skip for blocks, supervision and student mentoring)
        if (!body.is_block && !body.is_supervision && !body.is_student && body.notifications?.send_whatsapp && patient?.phone) {
            try {
                const { sendWhatsAppMessage, checkInstanceStatus } = await import('@/lib/whatsapp/service')
                const doctorFullName = appointmentWithRelations?.doctor?.user?.full_name || (doctor as any).user?.full_name || 'Médico'
                const clinicName = appointmentWithRelations?.clinic?.name || 'Clínica'
                const isTelemedicina = body.type === 'telemedicina'

                let message = `*Agendamento Confirmado*\n\n`
                message += `Olá *${patient.full_name}*!\n\n`
                message += `Sua consulta foi agendada com sucesso:\n\n`
                message += `*Médico(a):* Dr(a). ${doctorFullName}\n`
                message += `*Data:* ${appointmentDate}\n`
                message += `*Horário:* ${appointmentTime}\n`
                message += `*Clínica:* ${clinicName}\n`
                message += `*Tipo:* ${isTelemedicina ? 'Teleconsulta' : 'Presencial'}\n`

                if (isTelemedicina && videoRoom) {
                    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.clinigo.app'
                    const videoUrl = `${baseUrl}/video/${appointmentId}?role=patient&token=${(videoRoom as any).patient_token}`
                    message += `\n*Link da Teleconsulta:*\n${videoUrl}\n`
                    message += `\n_Acesse o link acima no horário da consulta._`
                } else {
                    const checkinUrl = qrCodeData?.url || `${process.env.NEXT_PUBLIC_APP_URL || 'https://www.clinigo.app'}/checkin/${appointmentId}`
                    message += `\n*Faça seu pré-check-in:*\n${checkinUrl}\n`
                    message += `\n_Agilize seu atendimento fazendo o check-in antes da consulta._`
                }

                message += `\n\n_CliniGo - Plataforma Integrada de Saúde_`

                let sectorToSend = ''
                const doctorUserId = (doctor as any)?.user_id
                if (doctorUserId) {
                    try {
                        const status = await checkInstanceStatus(clinicId, doctorUserId)
                        if (status.connected) {
                            sectorToSend = doctorUserId
                        }
                    } catch (err) {
        request.log.error('appointments/manual', { error: err instanceof Error ? err.message : String(err) })
                        console.error(`[WhatsApp Routing Manual] Erro para terapeuta ${doctorUserId}:`, err)
                    }
                }

                if (sectorToSend) {
                    await sendWhatsAppMessage(clinicId, patient.phone, message, 'appointment_confirmation', sectorToSend)
                    console.info('[NOTIFICATION] WhatsApp enviado | appointmentId=' + appointmentId + ' | channel=' + sectorToSend)
                } else {
                    console.info('[NOTIFICATION] WhatsApp nao enviado (terapeuta desconectado sem fallback) | appointmentId=' + appointmentId)
                }
            } catch (whatsappError: any) {
        request.log.error('appointments/manual', { error: whatsappError instanceof Error ? whatsappError.message : String(whatsappError) })
                if (whatsappError.message?.includes('não conectado')) {
                    console.info('[NOTIFICATION] WhatsApp nao conectado para esta clinica | appointmentId=' + appointmentId)
                } else {
                    console.error('[NOTIFICATION] WhatsApp send failed:', whatsappError)
                }
                // Non-blocking - don't fail the appointment creation
            }
        }

        return NextResponse.json({
            success: true,
            appointment: {
                id: appointmentId,
                patient_id: (body.is_block || body.is_supervision) ? null : patientId,
                doctor_id: primaryDoctorId,
                appointment_date: appointmentDate,
                appointment_time: appointmentTime,
                status: 'CONFIRMED',
                appointment_type: body.is_supervision ? 'SUPERVISION' : (body.is_block ? 'BLOCK' : (body.type === 'telemedicina' ? 'telemedicina' : 'presencial')),
                notes: finalNotes,
                professional_supervised_id: body.is_supervision ? (body.professional_supervised_id || null) : null,
                supervision_notes: body.is_supervision ? (body.supervision_notes || null) : null,
                patient: (body.is_block || body.is_supervision) ? null : (appointmentWithRelations?.patient || { full_name: patient?.full_name, phone: patient?.phone, email: patient?.email }),
                doctor: appointmentWithRelations?.doctor || { user: { full_name: (doctor as any).user?.full_name || 'Médico' } },
                clinic: appointmentWithRelations?.clinic,
                qr_code: (body.is_block || body.is_supervision) ? null : qrCodeData
            },
            message: body.is_supervision ? 'Supervisão técnica agendada com sucesso' : (body.is_block ? 'Bloqueio/Compromisso criado com sucesso' : 'Agendamento criado com sucesso'),
        })

    } catch (error) {
        request.log.error('appointments/manual', { error: error instanceof Error ? error.message : String(error) })
        console.error('Manual appointment error:', error)
        return NextResponse.json(
            { error: 'Erro interno do servidor' },
            { status: 500 }
        )
    }
})
