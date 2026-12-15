import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { resolveClinicId } from '@/lib/utils/resolve-clinic-id'
import { getDoctorLinkedPatientIds } from '@/lib/patients/doctor-patient-scope'

const ALLOWED_PEI_ROLES = new Set(['SUPER_ADMIN', 'CLINIC_ADMIN', 'DOCTOR'])

export interface PeiAuthContext {
    userId: string
    clinicId: string
    role: string
    isCoordinator: boolean
    doctorId: string | null
    userName: string
    serviceClient: any
}

/**
 * Autenticação + RBAC estrito + isolamento multi-tenant via `resolveClinicId`
 * + verificação de vínculo profissional-paciente (`doctor-patient-scope`) para o Gerador de PEI.
 * Bloqueia RECEPTIONIST, FINANCIAL e READONLY com HTTP 403.
 */
export async function requirePeiClinicalAuth(patientId: string): Promise<
    | { ok: true; ctx: PeiAuthContext }
    | { ok: false; status: number; error: string }
> {
    const supabase = await createClient()
    const {
        data: { user },
        error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
        return { ok: false, status: 401, error: 'Não autenticado.' }
    }

    const serviceClient = createServiceRoleClient() as any

    const { data: dbUser } = await serviceClient
        .from('users')
        .select('id, clinic_id, role, full_name, is_coordinator')
        .eq('id', user.id)
        .maybeSingle()

    const role = String(dbUser?.role || '').toUpperCase()
    if (!ALLOWED_PEI_ROLES.has(role)) {
        return {
            ok: false,
            status: 403,
            error: 'Acesso restrito a profissionais clínicos habilitados e administração (sigilo clínico LGPD).',
        }
    }

    const { clinicId } = await resolveClinicId({
        profileClinicId: dbUser?.clinic_id,
        profileRole: role,
    })

    if (!clinicId) {
        return { ok: false, status: 400, error: 'Clínica não identificada para este usuário.' }
    }

    let doctorId: string | null = null
    const isCoordinator = Boolean(dbUser?.is_coordinator)

    if (role === 'DOCTOR') {
        const { data: docRow } = await serviceClient
            .from('doctors')
            .select('id')
            .eq('user_id', user.id)
            .eq('clinic_id', clinicId)
            .maybeSingle()

        doctorId = docRow?.id || null

        if (!isCoordinator) {
            // Verifica se o profissional possui vínculo real com o paciente (agenda, evolução, prontuário ou autoria da avaliação)
            const linkedIds = doctorId
                ? await getDoctorLinkedPatientIds(serviceClient, doctorId, clinicId)
                : []

            let hasAccess = linkedIds.includes(patientId)

            if (!hasAccess) {
                const { data: ownAssessment } = await serviceClient
                    .from('patient_clinical_assessments')
                    .select('id')
                    .eq('clinic_id', clinicId)
                    .eq('patient_id', patientId)
                    .eq('evaluator_id', user.id)
                    .limit(1)
                    .maybeSingle()

                hasAccess = Boolean(ownAssessment?.id)
            }

            if (!hasAccess) {
                return {
                    ok: false,
                    status: 403,
                    error: 'Acesso negado: este paciente não está vinculado ao seu escopo clínico.',
                }
            }
        }
    }

    return {
        ok: true,
        ctx: {
            userId: user.id,
            clinicId,
            role,
            isCoordinator,
            doctorId,
            userName: dbUser?.full_name || user.email || 'Profissional',
            serviceClient,
        },
    }
}
