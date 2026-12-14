/**
 * Guarda central de bloqueio definitivo e agendado de clínicas (LGPD / Encerramento).
 * Compatível com Edge Runtime (middleware.ts), Server Components, Route Handlers e Client Components.
 */

export type ClinicBlockType = 'SUSPENDED_BILLING' | 'TERMINATED_LGPD' | 'MANUAL_LOCK' | 'TRIAL_EXPIRED'

export interface ClinicLockdownState {
    id?: string | null
    name?: string | null
    is_active?: boolean | null
    is_demo?: boolean | null
    approval_status?: string | null
    trial_ends_at?: string | null
    payment_confirmed?: boolean | null
    scheduled_block_at?: string | null
    block_type?: string | null
    manual_unlock_only?: boolean | null
    block_notice_message?: string | null
    blocked_reason?: string | null
    blocked_at?: string | null
}

export const DEFAULT_TERMINATED_MESSAGE =
    'O ambiente desta clínica no CliniGo foi desativado definitivamente em atendimento à solicitação de encerramento da conta e conclusão do protocolo LGPD.'

export const DEFAULT_SCHEDULED_BANNER_MESSAGE =
    'Em atendimento à solicitação formal de encerramento do contrato e ao protocolo de exportação LGPD, o acesso ao sistema desta unidade será desativado definitivamente no horário programado. Caso precise consultar alguma informação pontual, conclua antes desse horário.'

export const DEFAULT_TRIAL_EXPIRED_MESSAGE =
    'O período de teste grátis de 7 dias desta clínica foi encerrado. Seus dados permanecem preservados — escolha um plano para contratar e liberar o acesso automaticamente.'

export const CLINIC_LOCKDOWN_SELECT_EXTENDED =
    'id, name, is_active, is_demo, approval_status, trial_ends_at, payment_confirmed, blocked_at, blocked_reason, scheduled_block_at, block_type, manual_unlock_only, block_notice_message'

export const CLINIC_LOCKDOWN_SELECT_LEGACY =
    'id, name, is_active, is_demo, approval_status, trial_ends_at, payment_confirmed, blocked_at, blocked_reason'

function formatBrtYmd(date: Date): string {
    try {
        if (typeof Intl !== 'undefined') {
            return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(date)
        }
    } catch {
        // fallback below
    }
    return date.toISOString().split('T')[0]
}

export function getTodayBrtYmd(nowMs: number = Date.now()): string {
    return formatBrtYmd(new Date(nowMs))
}

export function toBrtYmd(isoOrDate?: string | null): string | null {
    if (!isoOrDate) return null
    const str = String(isoOrDate).trim()
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str
    const parsed = new Date(str)
    if (Number.isNaN(parsed.getTime())) return null
    return formatBrtYmd(parsed)
}

/**
 * Retorna true quando a clínica estava em teste grátis de 7 dias e atingiu
 * o dia de vencimento (corte automático às 00:00 no fuso America/Sao_Paulo)
 * ou já foi marcada como expirada (approval_status='expired' / block_type='TRIAL_EXPIRED').
 * Nunca classifica clínicas encerradas definitivamente (TERMINATED_LGPD) nem contas demo.
 */
export function isClinicTrialExpired(
    clinic: ClinicLockdownState | null | undefined,
    nowMs: number = Date.now()
): boolean {
    if (!clinic) return false
    if (clinic.is_demo === true) return false
    if (isClinicTerminated(clinic)) return false

    const approvalStatus = String(clinic.approval_status || '').trim().toLowerCase()
    const blockType = String(clinic.block_type || '').trim().toUpperCase()

    // Clínica já paga e ativa nunca é bloqueada por expiração de trial
    if (clinic.payment_confirmed === true && approvalStatus === 'active' && clinic.is_active !== false) {
        return false
    }

    if (blockType === 'TRIAL_EXPIRED' || approvalStatus === 'expired') {
        return true
    }

    if (approvalStatus === 'trial' && clinic.trial_ends_at) {
        const trialEndBrt = toBrtYmd(clinic.trial_ends_at)
        const todayBrt = getTodayBrtYmd(nowMs)
        if (trialEndBrt && todayBrt >= trialEndBrt) {
            return true
        }
    }

    return false
}

export function isClinicEffectivelyBlocked(
    clinic: ClinicLockdownState | null | undefined,
    nowMs: number = Date.now()
): boolean {
    if (!clinic) return false
    if (clinic.is_active === false) return true
    if (clinic.scheduled_block_at) {
        const scheduledMs = new Date(clinic.scheduled_block_at).getTime()
        if (!Number.isNaN(scheduledMs) && scheduledMs <= nowMs) {
            return true
        }
    }
    if (isClinicTrialExpired(clinic, nowMs)) {
        return true
    }
    return false
}

export function isClinicTerminated(clinic: ClinicLockdownState | null | undefined): boolean {
    if (!clinic) return false
    const normalizedType = String(clinic.block_type || '').toUpperCase()
    if (normalizedType === 'TERMINATED_LGPD' || normalizedType === 'MANUAL_LOCK') {
        return true
    }
    if (clinic.manual_unlock_only === true) {
        return true
    }
    const reason = String(clinic.blocked_reason || '')
    return /lgpd|encerrad|cancelad|desativad|novo contrato/i.test(reason)
}

export function getClinicBlockedRedirectPath(
    clinic: ClinicLockdownState | null | undefined,
    options?: { isStaff?: boolean; nowMs?: number }
): string {
    if (isClinicTerminated(clinic)) {
        return '/conta-bloqueada?type=terminated'
    }
    if (isClinicTrialExpired(clinic, options?.nowMs)) {
        return options?.isStaff
            ? '/conta-bloqueada?type=trial_expired&role=staff'
            : '/conta-bloqueada?type=trial_expired'
    }
    return '/conta-bloqueada'
}

export function hasPendingScheduledBlock(
    clinic: ClinicLockdownState | null | undefined,
    nowMs: number = Date.now()
): boolean {
    if (!clinic) return false
    if (clinic.is_active === false) return false
    if (!clinic.scheduled_block_at) return false
    const scheduledMs = new Date(clinic.scheduled_block_at).getTime()
    return !Number.isNaN(scheduledMs) && scheduledMs > nowMs
}

export function formatScheduledBlockBrt(isoDate: string): string {
    try {
        const date = new Date(isoDate)
        if (Number.isNaN(date.getTime())) return isoDate
        const datePart = new Intl.DateTimeFormat('pt-BR', {
            timeZone: 'America/Sao_Paulo',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
        }).format(date)
        const timePart = new Intl.DateTimeFormat('pt-BR', {
            timeZone: 'America/Sao_Paulo',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
        }).format(date)
        return `${datePart} às ${timePart.replace(':', 'h')}`
    } catch {
        return isoDate
    }
}

export function buildClinicBlockedErrorPayload(
    clinic: ClinicLockdownState | null | undefined,
    options?: { isStaff?: boolean; nowMs?: number }
) {
    const terminated = isClinicTerminated(clinic)
    const trialExpired = !terminated && isClinicTrialExpired(clinic, options?.nowMs)
    const redirectUrl = getClinicBlockedRedirectPath(clinic, options)
    return {
        success: false,
        error: {
            code: 'CLINIC_INACTIVE',
            block_type: terminated
                ? 'TERMINATED_LGPD'
                : trialExpired
                    ? 'TRIAL_EXPIRED'
                    : 'SUSPENDED_BILLING',
            manual_unlock_only: Boolean(clinic?.manual_unlock_only || terminated),
            redirect_url: redirectUrl,
            message: terminated
                ? DEFAULT_TERMINATED_MESSAGE
                : trialExpired
                    ? DEFAULT_TRIAL_EXPIRED_MESSAGE
                    : 'O acesso a esta clínica está bloqueado pela administração do CliniGo.',
        },
    }
}

function isMissingColumnError(error: any): boolean {
    if (!error) return false
    const code = String(error.code || '')
    const msg = String(error.message || '')
    return code === '42703' || msg.includes('scheduled_block_at') || msg.includes('block_type') || msg.includes('manual_unlock_only')
}

export async function fetchClinicLockdownById(
    supabase: any,
    clinicId: string | null | undefined
): Promise<ClinicLockdownState | null> {
    if (!clinicId) return null
    const { data, error } = await supabase
        .from('clinics')
        .select(CLINIC_LOCKDOWN_SELECT_EXTENDED)
        .eq('id', clinicId)
        .maybeSingle()

    if (!error) {
        return (data as ClinicLockdownState | null) || null
    }

    if (isMissingColumnError(error)) {
        const { data: legacy } = await supabase
            .from('clinics')
            .select(CLINIC_LOCKDOWN_SELECT_LEGACY)
            .eq('id', clinicId)
            .maybeSingle()
        return (legacy as ClinicLockdownState | null) || null
    }

    return null
}

export async function fetchClinicLockdownByUserId(
    supabase: any,
    userId: string | null | undefined
): Promise<{ role: string | null; clinicId: string | null; clinic: ClinicLockdownState | null }> {
    if (!userId) return { role: null, clinicId: null, clinic: null }
    const { data: profile } = await supabase
        .from('users')
        .select('role, clinic_id')
        .eq('id', userId)
        .maybeSingle()

    if (!profile?.clinic_id || profile.role === 'SUPER_ADMIN') {
        return { role: profile?.role || null, clinicId: profile?.clinic_id || null, clinic: null }
    }

    const clinic = await fetchClinicLockdownById(supabase, profile.clinic_id)
    return { role: profile.role || null, clinicId: profile.clinic_id, clinic }
}

export async function fetchClinicLockdownByUserEmail(
    supabase: any,
    email: string | null | undefined
): Promise<{ userId: string | null; fullName: string | null; role: string | null; clinicId: string | null; clinic: ClinicLockdownState | null }> {
    if (!email) return { userId: null, fullName: null, role: null, clinicId: null, clinic: null }
    const normalizedEmail = email.trim().toLowerCase()
    const { data: profile } = await supabase
        .from('users')
        .select('id, full_name, role, clinic_id')
        .ilike('email', normalizedEmail)
        .maybeSingle()

    if (!profile) {
        return { userId: null, fullName: null, role: null, clinicId: null, clinic: null }
    }

    if (!profile.clinic_id || profile.role === 'SUPER_ADMIN') {
        return { userId: profile.id, fullName: profile.full_name || null, role: profile.role || null, clinicId: profile.clinic_id || null, clinic: null }
    }

    const clinic = await fetchClinicLockdownById(supabase, profile.clinic_id)
    return { userId: profile.id, fullName: profile.full_name || null, role: profile.role || null, clinicId: profile.clinic_id, clinic }
}

