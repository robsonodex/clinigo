import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { getDoctorLinkedPatientIds, matchesPatientSearch } from '@/lib/patients/doctor-patient-scope'
import {
    formatPatientDbError,
    normalizePatientCpf,
    normalizePatientEmail,
    normalizePatientPhone,
} from '@/lib/patients/patient-input'
import { resolveClinicId } from '@/lib/utils/resolve-clinic-id'

export const dynamic = 'force-dynamic'

const VALID_IMPERSONATED_ROLES = new Set([
    'CLINIC_ADMIN',
    'DOCTOR',
    'RECEPTIONIST',
    'FINANCIAL',
    'READONLY',
])

async function resolvePatientAccessContext(
    supabase: any,
    authUserId: string
): Promise<{
    realRole: string
    effectiveRole: string
    effectiveClinicId: string | null
    effectiveUserId: string
    isImpersonating: boolean
} | null> {
    const { data: userDataRaw } = await supabase
        .from('users')
        .select('clinic_id, role')
        .eq('id', authUserId)
        .single()

    const userData = userDataRaw as { clinic_id: string | null; role: string | null } | null
    if (!userData || !userData.role) {
        return null
    }

    const { clinicId: resolvedClinicId, isImpersonating } = await resolveClinicId({
        profileClinicId: userData.clinic_id,
        profileRole: userData.role,
    })

    if (userData.role === 'SUPER_ADMIN' && isImpersonating && resolvedClinicId) {
        let effectiveRole = 'CLINIC_ADMIN'
        let effectiveUserId = authUserId

        try {
            const cookieStore = await cookies()
            const targetRole = cookieStore.get('impersonation_target_role')?.value
            const targetUserId = cookieStore.get('impersonation_target_user_id')?.value

            if (targetRole && VALID_IMPERSONATED_ROLES.has(targetRole)) {
                effectiveRole = targetRole
            }

            if (targetUserId) {
                const adminDb = createServiceRoleClient() as any
                const { data: targetUser } = await adminDb
                    .from('users')
                    .select('id, role')
                    .eq('id', targetUserId)
                    .eq('clinic_id', resolvedClinicId)
                    .maybeSingle()

                if (targetUser) {
                    effectiveUserId = targetUser.id
                    if (targetUser.role && VALID_IMPERSONATED_ROLES.has(targetUser.role)) {
                        effectiveRole = targetUser.role
                    }
                }
            }
        } catch {
            // Fallback seguro para CLINIC_ADMIN na clínica impersonada
        }

        return {
            realRole: userData.role,
            effectiveRole,
            effectiveClinicId: resolvedClinicId,
            effectiveUserId,
            isImpersonating: true,
        }
    }

    return {
        realRole: userData.role,
        effectiveRole: userData.role,
        effectiveClinicId: resolvedClinicId,
        effectiveUserId: authUserId,
        isImpersonating: false,
    }
}

// GET /api/patients?search=query
export const GET = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()
        const { data: { user }, error: authError } = await supabase.auth.getUser()

        if (authError || !user) {
            return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
        }

        // OBRIGATÓRIO: Resolver clinic_id e papel efetivos (respeitando impersonação de SUPER_ADMIN)
        const access = await resolvePatientAccessContext(supabase, user.id)

        if (!access) {
            return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 400 })
        }

        const isGlobalSuperAdmin = access.realRole === 'SUPER_ADMIN' && !access.isImpersonating
        if (!access.effectiveClinicId && !isGlobalSuperAdmin) {
            return NextResponse.json({ error: 'Clínica não identificada' }, { status: 400 })
        }

        // Get search params
        const { searchParams } = new URL(request.url)
        const search = searchParams.get('search') || ''

        const dbClient = access.isImpersonating ? (createServiceRoleClient() as any) : supabase

        let query = dbClient
            .from('patients')
            .select(`
        id,
        full_name,
        cpf,
        date_of_birth,
        phone,
        email,
        created_at,
        updated_at,
        billing_type,
        health_insurance_id,
        insurance_card_number,
        insurance_validity,
        insurance_plan_name,
        insurance_holder_name,
        insurance_holder_cpf,
        health_insurances (
            id,
            name,
            code
        )
      `)

        // OBRIGATÓRIO: Filtro estrito por clinic_id (sempre ativo para clínicas e para SUPER_ADMIN em impersonação)
        if (access.effectiveClinicId) {
            query = query.eq('clinic_id', access.effectiveClinicId)
        } else if (!isGlobalSuperAdmin) {
            return NextResponse.json({ patients: [], total: 0 })
        }

        // Não listar pacientes excluídos (soft-deleted)
        query = query.is('deleted_at', null)

        // Por padrao, oculta pacientes inativos. Permite listar com ?include_inactive=true
        const includeInactive = searchParams.get('include_inactive') === 'true'
        if (!includeInactive) {
            query = query.neq('is_active', false)
        }

        // DOCTOR não-coordenador: isolamento estrito de pacientes por profissional
        if (access.effectiveRole === 'DOCTOR') {
            const adminSupabase = createServiceRoleClient() as any
            const { data: userFull } = await adminSupabase
                .from('users')
                .select('is_coordinator')
                .eq('id', access.effectiveUserId)
                .single()

            if (!(userFull as any)?.is_coordinator) {
                // Buscar doctor_id do usuário efetivo dentro da clínica
                let doctorQuery = adminSupabase
                    .from('doctors')
                    .select('id')
                    .eq('user_id', access.effectiveUserId)
                if (access.effectiveClinicId) {
                    doctorQuery = doctorQuery.eq('clinic_id', access.effectiveClinicId)
                }
                const { data: doctor } = await doctorQuery.maybeSingle()

                if (!doctor) {
                    // Fail-closed: se o perfil de profissional não for encontrado, não vaza nenhum paciente da clínica
                    return NextResponse.json({ patients: [], total: 0 })
                }

                // Busca todos os pacientes vinculados via SELECT DISTINCT no PostgreSQL (evita truncamento de 1.000 linhas)
                const patientIds = await getDoctorLinkedPatientIds(adminSupabase, doctor.id, access.effectiveClinicId)

                if (patientIds.length > 0) {
                    query = query.in('id', patientIds)
                } else {
                    return NextResponse.json({ patients: [], total: 0 })
                }
            }
        }

        // Search functionality (filtro sem acentos e espaços duplos aplicado após leitura do escopo da clínica)
        const cleanSearch = search.replace(/[,()]/g, ' ').trim()

        // Limit support (default to 1000 so clinics can see all patients without truncation)
        const limitParam = searchParams.get('limit')
        const limit = limitParam === 'all' ? 10000 : limitParam ? parseInt(limitParam, 10) : 1000

        // Order by name
        query = query.order('full_name', { ascending: true }).limit(cleanSearch ? Math.max(limit, 2000) : limit)

        const { data: patientsRaw, error } = await query

        if (error) {
            console.error('Error fetching patients:', error)
            return NextResponse.json({ error: error.message }, { status: 500 })
        }

        const patients = cleanSearch
            ? (patientsRaw || []).filter((p: any) => matchesPatientSearch(p, cleanSearch)).slice(0, limit)
            : patientsRaw || []

        const sanitizedPatients = (patients || []).map((p: any) => {
            if (access.effectiveRole === 'DOCTOR') {
                return {
                    ...p,
                    billing_type: 'particular',
                    health_insurance_id: null,
                    insurance_card_number: null,
                    insurance_validity: null,
                    insurance_plan_name: null,
                    insurance_holder_name: null,
                    insurance_holder_cpf: null,
                    health_insurances: null,
                }
            }
            return p
        })

        return NextResponse.json({
            patients: sanitizedPatients,
            total: sanitizedPatients.length
        })
    } catch (error) {
        request.log.error('patients', { error: error instanceof Error ? error.message : String(error) })
        console.error('Error in patients API:', error)
        return NextResponse.json({ error: 'Erro ao buscar pacientes' }, { status: 500 })
    }
})

const optionalEmailSchema = z.preprocess(
    (value) => {
        if (value === null || value === undefined) return null
        if (typeof value === 'string') {
            const trimmed = value.trim()
            return trimmed === '' ? null : trimmed
        }
        return value
    },
    z.string().email('Informe um endereço de e-mail válido ou deixe o campo em branco.').nullable().optional()
)

const createPatientSchema = z.object({
    full_name: z.string().trim().min(3, 'Nome completo deve ter pelo menos 3 caracteres.'),
    cpf: z.string().nullable().optional().or(z.literal('')),
    email: optionalEmailSchema,
    phone: z.string().nullable().optional().or(z.literal('')),
    date_of_birth: z.string().nullable().optional().or(z.literal('')),
    gender: z.string().nullable().optional().or(z.literal('')),
    address: z.any().optional(),
    address_street: z.string().optional().or(z.literal('')),
    address_number: z.string().optional().or(z.literal('')),
    address_complement: z.string().optional().or(z.literal('')),
    address_neighborhood: z.string().optional().or(z.literal('')),
    address_city: z.string().optional().or(z.literal('')),
    address_state: z.string().optional().or(z.literal('')),
    address_zip_code: z.string().optional().or(z.literal('')),
    insurance_holder_name: z.string().optional().or(z.literal('')),
    insurance_holder_cpf: z.string().optional().or(z.literal('')),
    billing_type: z.enum(['particular', 'convenio', 'ambos']).optional().default('particular'),
    health_insurance_id: z.string().uuid().optional().nullable().or(z.literal('')),
    insurance_card_number: z.string().optional().or(z.literal('')),
    insurance_validity: z.string().optional().or(z.literal('')),
    insurance_plan_name: z.string().optional().or(z.literal('')),
    clinic_id: z.string().optional()
})

export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()
        const { data: { user }, error: authError } = await supabase.auth.getUser()

        if (authError || !user) {
            return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
        }

        const body = await request.json()
        const data = createPatientSchema.parse(body)

        // Normalizar campos opcionais (evita string vazia colidir na UNIQUE de CPF ou na CHECK de e-mail)
        const cleanCPF = normalizePatientCpf(data.cpf)
        const cleanEmail = normalizePatientEmail(data.email)
        const cleanPhone = normalizePatientPhone(data.phone)

        // Resolver clínica e perfil efetivos (impede body.clinic_id arbitrário para não-SUPER_ADMIN e respeita impersonação)
        const access = await resolvePatientAccessContext(supabase, user.id)
        if (!access) {
            return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 400 })
        }

        const isGlobalSuperAdmin = access.realRole === 'SUPER_ADMIN' && !access.isImpersonating
        const clinicId = isGlobalSuperAdmin
            ? (data.clinic_id || access.effectiveClinicId)
            : access.effectiveClinicId
        const userRole = access.effectiveRole

        if (!clinicId) {
            return NextResponse.json({ error: 'Clínica não identificada' }, { status: 400 })
        }

        // Montar objeto de endereço JSONB estruturado (compatível com a tela de edição)
        let addressObj: any = null
        if (data.address && typeof data.address === 'object') {
            addressObj = data.address
        } else {
            const obj: any = {}
            if (data.address_street?.trim()) obj.street = data.address_street.trim()
            if (data.address_number?.trim()) obj.number = data.address_number.trim()
            if (data.address_complement?.trim()) obj.complement = data.address_complement.trim()
            if (data.address_neighborhood?.trim()) obj.neighborhood = data.address_neighborhood.trim()
            if (data.address_city?.trim()) obj.city = data.address_city.trim()
            if (data.address_state?.trim()) obj.state = data.address_state.trim().toUpperCase()
            if (data.address_zip_code?.trim()) obj.zip_code = data.address_zip_code.replace(/\D/g, '')

            if (Object.keys(obj).length > 0) {
                addressObj = obj
            } else if (typeof data.address === 'string' && data.address.trim()) {
                addressObj = { street: data.address.trim() }
            }
        }

        // Mapear também para colunas separadas para consistência total
        const addressNumber = addressObj?.number || data.address_number || null
        const addressComplement = addressObj?.complement || data.address_complement || null
        const neighborhood = addressObj?.neighborhood || data.address_neighborhood || null
        const city = addressObj?.city || data.address_city || null
        const state = addressObj?.state || data.address_state || null
        const zipCode = addressObj?.zip_code || (data.address_zip_code ? data.address_zip_code.replace(/\D/g, '') : null)

        const isDoctor = userRole === 'DOCTOR'
        const isConvenioOrBoth = !isDoctor && (data.billing_type === 'convenio' || data.billing_type === 'ambos')
        const billingType = isDoctor ? 'particular' : (['particular', 'convenio', 'ambos'].includes(data.billing_type as string)
            ? data.billing_type
            : 'particular')
        const healthInsuranceId = isConvenioOrBoth && data.health_insurance_id ? data.health_insurance_id : null
        const insuranceCardNumber = isConvenioOrBoth ? (data.insurance_card_number?.trim() || null) : null
        const insuranceValidity = isConvenioOrBoth && data.insurance_validity ? data.insurance_validity : null
        const insurancePlanName = isConvenioOrBoth ? (data.insurance_plan_name?.trim() || null) : null
        const insuranceHolderName = isDoctor ? null : (data.insurance_holder_name || null)
        const insuranceHolderCpf = isDoctor ? null : (data.insurance_holder_cpf ? data.insurance_holder_cpf.replace(/\D/g, '') : null)

        const insertData = {
            full_name: data.full_name,
            cpf: cleanCPF,
            email: cleanEmail,
            phone: cleanPhone,
            date_of_birth: data.date_of_birth || null,
            gender: data.gender || null,
            billing_type: billingType,
            health_insurance_id: healthInsuranceId,
            insurance_card_number: insuranceCardNumber,
            insurance_validity: insuranceValidity,
            insurance_plan_name: insurancePlanName,
            insurance_holder_name: insuranceHolderName,
            insurance_holder_cpf: insuranceHolderCpf,
            health_insurance: {
                billing_type: billingType,
                health_insurance_id: healthInsuranceId,
                insurance_card_number: insuranceCardNumber,
                insurance_validity: insuranceValidity,
                insurance_plan_name: insurancePlanName,
                insurance_holder_name: insuranceHolderName,
                insurance_holder_cpf: insuranceHolderCpf,
            },
            clinic_id: clinicId,
            address: addressObj,
            address_number: addressNumber,
            address_complement: addressComplement,
            neighborhood: neighborhood,
            city: city,
            state: state,
            zip_code: zipCode,
            updated_at: new Date().toISOString()
        } as any

        const writeClient = access.isImpersonating ? (createServiceRoleClient() as any) : supabase

        const { data: patient, error } = await writeClient
            .from('patients')
            .insert(insertData)
            .select()
            .single()

        if (error) {
            console.error('Error creating patient:', { code: error.code, message: error.message })
            return NextResponse.json({ error: formatPatientDbError(error) }, { status: 400 })
        }

        if (isDoctor && patient) {
            patient.billing_type = 'particular'
            patient.health_insurance_id = null
            patient.insurance_card_number = null
            patient.insurance_validity = null
            patient.insurance_plan_name = null
            patient.insurance_holder_name = null
            patient.insurance_holder_cpf = null
            patient.health_insurances = null
            patient.health_insurance = null
        }

        return NextResponse.json(patient)

    } catch (error) {
        request.log.error('patients', { error: error instanceof Error ? error.message : String(error) })
        console.error('Error in patients POST:', error)
        if (error instanceof z.ZodError) {
            const firstMessage = error.errors?.[0]?.message || 'Verifique os campos informados no cadastro do paciente.'
            return NextResponse.json({ error: firstMessage, details: error.errors }, { status: 400 })
        }
        return NextResponse.json({ error: 'Erro ao criar paciente' }, { status: 500 })
    }
})
