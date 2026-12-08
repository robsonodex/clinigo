import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { getNativeAssessmentProtocol, NATIVE_ASSESSMENT_PROTOCOLS } from './catalog'
import type { ClinicalAssessmentProtocol } from './types'

const ALLOWED_CLINICAL_ROLES = new Set(['CLINIC_ADMIN', 'DOCTOR', 'SUPER_ADMIN'])

export interface ClinicalAssessmentAuthContext {
    userId: string
    clinicId: string
    role: string
    userName: string
    councilLabel: string | null
    serviceClient: any
}

export async function requireClinicalAssessmentAuth(): Promise<
    | { ok: true; ctx: ClinicalAssessmentAuthContext }
    | { ok: false; status: number; error: string }
> {
    const supabase = await createClient()
    const {
        data: { user },
        error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
        return { ok: false, status: 401, error: 'Não autenticado' }
    }

    const serviceClient = createServiceRoleClient() as any

    const { data: dbUser } = await serviceClient
        .from('users')
        .select('id, clinic_id, role, full_name')
        .eq('id', user.id)
        .maybeSingle()

    const role = String(dbUser?.role || '').toUpperCase()
    if (!ALLOWED_CLINICAL_ROLES.has(role)) {
        return {
            ok: false,
            status: 403,
            error: 'Acesso restrito ao corpo clínico e administração (sigilo clínico CFM/CFP).',
        }
    }

    let clinicId: string | null = dbUser?.clinic_id || null
    if (role === 'SUPER_ADMIN') {
        const cookieStore = await cookies()
        const impersonated = cookieStore.get('impersonation_clinic_id')?.value || null
        if (impersonated) {
            clinicId = impersonated
        }
    }

    if (!clinicId) {
        return { ok: false, status: 400, error: 'Clínica não identificada para este usuário.' }
    }

    let councilLabel: string | null = null
    if (role === 'DOCTOR') {
        const { data: docRow } = await serviceClient
            .from('doctors')
            .select('crm, crm_state, specialty')
            .eq('user_id', user.id)
            .eq('clinic_id', clinicId)
            .maybeSingle()
        if (docRow?.crm) {
            councilLabel = docRow.crm_state ? `${docRow.crm}/${docRow.crm_state}` : String(docRow.crm)
        }
    }

    return {
        ok: true,
        ctx: {
            userId: user.id,
            clinicId,
            role,
            userName: dbUser?.full_name || user.email || 'Profissional',
            councilLabel,
            serviceClient,
        },
    }
}

export async function listAllProtocolsForClinic(
    serviceClient: any,
    clinicId: string
): Promise<ClinicalAssessmentProtocol[]> {
    const { data: customRows } = await serviceClient
        .from('clinical_assessment_protocols')
        .select('*')
        .eq('clinic_id', clinicId)
        .eq('is_active', true)
        .order('created_at', { ascending: false })

    const customProtocols: ClinicalAssessmentProtocol[] = (Array.isArray(customRows) ? customRows : []).map(
        (row: any) => ({
            key: `custom:${row.id}`,
            id: row.id,
            name: row.name,
            shortName: row.name.length > 22 ? `${row.name.slice(0, 20).trim()}...` : row.name,
            specialty: row.specialty || 'custom',
            description: row.description || 'Protocolo personalizado da clínica.',
            isNative: false,
            defaultReassessmentDays: Number(row.default_reassessment_days) || 90,
            levels: Array.isArray(row.levels) ? row.levels : [],
            domains: Array.isArray(row.domains) ? row.domains : [],
            items: Array.isArray(row.items) ? row.items : [],
        })
    )

    return [...NATIVE_ASSESSMENT_PROTOCOLS, ...customProtocols]
}

export async function resolveProtocolByKey(
    serviceClient: any,
    clinicId: string,
    protocolKey: string
): Promise<ClinicalAssessmentProtocol | null> {
    const native = getNativeAssessmentProtocol(protocolKey)
    if (native) return native

    if (protocolKey.startsWith('custom:')) {
        const customId = protocolKey.replace('custom:', '').trim()
        if (!customId) return null
        const { data: row } = await serviceClient
            .from('clinical_assessment_protocols')
            .select('*')
            .eq('id', customId)
            .eq('clinic_id', clinicId)
            .maybeSingle()

        if (!row) return null
        return {
            key: `custom:${row.id}`,
            id: row.id,
            name: row.name,
            shortName: row.name,
            specialty: row.specialty || 'custom',
            description: row.description || 'Protocolo personalizado da clínica.',
            isNative: false,
            defaultReassessmentDays: Number(row.default_reassessment_days) || 90,
            levels: Array.isArray(row.levels) ? row.levels : [],
            domains: Array.isArray(row.domains) ? row.domains : [],
            items: Array.isArray(row.items) ? row.items : [],
        }
    }

    return null
}
