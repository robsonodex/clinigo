import crypto from 'node:crypto'

export type GuardIdentifierType = 'EMAIL' | 'DOCUMENT' | 'PHONE'
export type GuardStatus = 'ACTIVE' | 'TRIAL_USED' | 'SUSPENDED' | 'TERMINATED' | 'DELETED'
export type RegistrationMode = 'trial' | 'paid'

export interface GuardRecordInput {
    clinicId?: string | null
    status: GuardStatus
    reason?: string | null
    source: string
    updatedBy?: string | null
    emails?: Array<string | null | undefined>
    document?: string | null
    phones?: Array<string | null | undefined>
    allowReregistration?: boolean
}

export interface GuardCheckInput {
    email?: string | null
    document?: string | null
    phone?: string | null
    responsiblePhone?: string | null
    mode: RegistrationMode
}

export interface GuardCheckResult {
    blocked: boolean
    status?: GuardStatus
    matchedType?: GuardIdentifierType
    code?: string
    message?: string
}

interface GuardRow {
    identifier_type: GuardIdentifierType
    identifier_hash: string
    status: GuardStatus
    allow_reregistration: boolean
}

const STATUS_SEVERITY: Record<GuardStatus, number> = {
    ACTIVE: 1,
    TRIAL_USED: 2,
    SUSPENDED: 3,
    TERMINATED: 4,
    DELETED: 4,
}

const IDENTIFIER_PRIORITY: Record<GuardIdentifierType, number> = {
    EMAIL: 3,
    DOCUMENT: 2,
    PHONE: 1,
}

export function normalizeEmailForGuard(email?: string | null): string | null {
    if (!email || typeof email !== 'string') return null
    const trimmed = email.trim().toLowerCase()
    const atIndex = trimmed.indexOf('@')
    if (atIndex <= 0 || atIndex === trimmed.length - 1) return null

    let local = trimmed.slice(0, atIndex)
    let domain = trimmed.slice(atIndex + 1)

    const plusIndex = local.indexOf('+')
    if (plusIndex >= 0) {
        local = local.slice(0, plusIndex)
    }

    if (domain === 'gmail.com' || domain === 'googlemail.com') {
        local = local.replace(/\./g, '')
        domain = 'gmail.com'
    }

    if (!local || !domain || !domain.includes('.')) return null
    return `${local}@${domain}`
}

export function normalizeDocumentForGuard(doc?: string | null): string | null {
    if (!doc || typeof doc !== 'string') return null
    const digits = doc.replace(/\D/g, '')
    if (digits.length !== 11 && digits.length !== 14) return null
    if (/^(\d)\1+$/.test(digits)) return null
    return digits
}

export function normalizePhoneForGuard(phone?: string | null): string | null {
    if (!phone || typeof phone !== 'string') return null
    let digits = phone.replace(/\D/g, '')
    if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
        digits = digits.slice(2)
    }
    if (digits.length < 10) return null
    return digits
}

export function maskEmailForGuard(canonicalEmail: string): string {
    const [local, domain] = canonicalEmail.split('@')
    if (!local || !domain) return '***'
    return `${local.slice(0, 1)}***@${domain}`
}

export function maskDocumentForGuard(digits: string): string {
    if (digits.length === 11) {
        return `***.***.*${digits.slice(-4)}`
    }
    return `**.***.***/${digits.slice(-6)}`
}

export function maskPhoneForGuard(digits: string): string {
    return `(${digits.slice(0, 2)}) *****-${digits.slice(-4)}`
}

export function hashGuardIdentifier(type: GuardIdentifierType, canonical: string): string {
    const prefix =
        type === 'EMAIL'
            ? 'clinigo:guard:v1:email:'
            : type === 'DOCUMENT'
              ? 'clinigo:guard:v1:doc:'
              : 'clinigo:guard:v1:phone:'
    return crypto.createHash('sha256').update(`${prefix}${canonical}`).digest('hex')
}

export function buildGuardErrorMessage(
    status: GuardStatus,
    matchedType: GuardIdentifierType
): { code: string; message: string } {
    const isEmail = matchedType === 'EMAIL'

    if (status === 'DELETED' || status === 'TERMINATED') {
        return {
            code: status === 'DELETED' ? 'ACCOUNT_PREVIOUSLY_DELETED' : 'ACCOUNT_TERMINATED',
            message: isEmail
                ? 'Uma conta já foi registrada anteriormente com este e-mail e encontra-se encerrada. Não é possível iniciar um novo cadastro automático com este endereço. Caso deseje contratar um plano, fale com nossa equipe em contato@clinigo.app.'
                : 'Uma conta já foi registrada anteriormente com estes dados e encontra-se encerrada. Não é possível iniciar um novo cadastro automático. Caso deseje contratar um plano, fale com nossa equipe em contato@clinigo.app.',
        }
    }

    if (status === 'SUSPENDED') {
        return {
            code: 'ACCOUNT_SUSPENDED',
            message: isEmail
                ? 'Este e-mail está vinculado a uma conta com acesso temporariamente suspenso. Para regularizar ou esclarecer a situação, entre em contato em contato@clinigo.app.'
                : 'Estes dados estão vinculados a uma conta com acesso temporariamente suspenso. Para regularizar ou esclarecer a situação, entre em contato em contato@clinigo.app.',
        }
    }

    return {
        code: status === 'TRIAL_USED' ? 'TRIAL_ALREADY_USED' : 'ACCOUNT_ALREADY_EXISTS',
        message: isEmail
            ? 'Uma conta já foi registrada com este e-mail. Acesse o sistema pelo login ou fale com nossa equipe em contato@clinigo.app.'
            : 'Uma conta já foi registrada com este CPF/CNPJ ou telefone. Acesse o sistema pelo login ou fale com nossa equipe em contato@clinigo.app.',
    }
}

export function evaluateGuardMatches(
    rows: GuardRow[],
    mode: RegistrationMode
): GuardCheckResult {
    const blockingRows = rows.filter((row) => {
        if (row.allow_reregistration) return false
        if (mode === 'paid') {
            return (
                row.status === 'SUSPENDED' ||
                row.status === 'TERMINATED' ||
                row.status === 'DELETED' ||
                row.status === 'ACTIVE'
            )
        }
        return true
    })

    if (blockingRows.length === 0) {
        return { blocked: false }
    }

    blockingRows.sort((a, b) => {
        const severityDiff = STATUS_SEVERITY[b.status] - STATUS_SEVERITY[a.status]
        if (severityDiff !== 0) return severityDiff
        return IDENTIFIER_PRIORITY[b.identifier_type] - IDENTIFIER_PRIORITY[a.identifier_type]
    })

    const top = blockingRows[0]
    const err = buildGuardErrorMessage(top.status, top.identifier_type)
    return {
        blocked: true,
        status: top.status,
        matchedType: top.identifier_type,
        code: err.code,
        message: err.message,
    }
}

export function resolveLiveClinicGuardStatus(clinic: {
    is_active?: boolean | null
    block_type?: string | null
    approval_status?: string | null
}): GuardStatus {
    const blockType = String(clinic.block_type || '').toUpperCase()
    const approvalStatus = String(clinic.approval_status || '').toLowerCase()

    if (blockType === 'TERMINATED_LGPD') {
        return 'TERMINATED'
    }
    if (
        clinic.is_active === false &&
        blockType !== 'TRIAL_EXPIRED' &&
        approvalStatus !== 'expired'
    ) {
        return 'SUSPENDED'
    }
    if (approvalStatus === 'trial' || approvalStatus === 'expired' || blockType === 'TRIAL_EXPIRED') {
        return 'TRIAL_USED'
    }
    return 'ACTIVE'
}

export async function checkRegistrationGuard(
    supabaseAdmin: any,
    input: GuardCheckInput
): Promise<GuardCheckResult> {
    const conditions: string[] = []
    const emailCanon = normalizeEmailForGuard(input.email)
    const docCanon = normalizeDocumentForGuard(input.document)
    const phoneSet = new Set<string>()

    const p1 = normalizePhoneForGuard(input.phone)
    const p2 = normalizePhoneForGuard(input.responsiblePhone)
    if (p1) phoneSet.add(p1)
    if (p2) phoneSet.add(p2)

    if (emailCanon) {
        const hash = hashGuardIdentifier('EMAIL', emailCanon)
        conditions.push(`and(identifier_type.eq.EMAIL,identifier_hash.eq.${hash})`)
    }
    if (docCanon) {
        const hash = hashGuardIdentifier('DOCUMENT', docCanon)
        conditions.push(`and(identifier_type.eq.DOCUMENT,identifier_hash.eq.${hash})`)
    }
    for (const phoneCanon of phoneSet) {
        const hash = hashGuardIdentifier('PHONE', phoneCanon)
        conditions.push(`and(identifier_type.eq.PHONE,identifier_hash.eq.${hash})`)
    }

    if (conditions.length === 0) {
        return { blocked: false }
    }

    const { data, error } = await supabaseAdmin
        .from('account_registration_guard')
        .select('identifier_type, identifier_hash, status, allow_reregistration')
        .or(conditions.join(','))

    if (error || !Array.isArray(data)) {
        return { blocked: false }
    }

    return evaluateGuardMatches(data as GuardRow[], input.mode)
}

export async function recordClinicIdentifiersInGuard(
    supabaseAdmin: any,
    input: GuardRecordInput
): Promise<number> {
    const now = new Date().toISOString()
    const deduped = new Map<string, Record<string, unknown>>()

    const addEntry = (type: GuardIdentifierType, canonical: string | null, masked: string) => {
        if (!canonical) return
        const hash = hashGuardIdentifier(type, canonical)
        const key = `${type}:${hash}`
        if (deduped.has(key)) return
        deduped.set(key, {
            identifier_type: type,
            identifier_hash: hash,
            identifier_masked: masked,
            status: input.status,
            allow_reregistration: input.allowReregistration ?? false,
            reason: input.reason || null,
            source: input.source,
            last_clinic_id: input.clinicId || null,
            updated_by: input.updatedBy || null,
            updated_at: now,
        })
    }

    for (const rawEmail of input.emails || []) {
        const canon = normalizeEmailForGuard(rawEmail)
        if (canon) addEntry('EMAIL', canon, maskEmailForGuard(canon))
    }

    const docCanon = normalizeDocumentForGuard(input.document)
    if (docCanon) addEntry('DOCUMENT', docCanon, maskDocumentForGuard(docCanon))

    for (const rawPhone of input.phones || []) {
        const canon = normalizePhoneForGuard(rawPhone)
        if (canon) addEntry('PHONE', canon, maskPhoneForGuard(canon))
    }

    const rows = Array.from(deduped.values())
    if (rows.length === 0) return 0

    const { error } = await supabaseAdmin
        .from('account_registration_guard')
        .upsert(rows, { onConflict: 'identifier_type,identifier_hash' })

    if (error) {
        console.error('[registration-guard] Erro ao gravar identificadores:', error.message)
        return 0
    }

    return rows.length
}

export async function snapshotClinicIdentifiers(
    supabaseAdmin: any,
    clinicId: string
): Promise<{
    emails: string[]
    document: string | null
    phones: string[]
}> {
    const [{ data: clinic }, { data: users }] = await Promise.all([
        supabaseAdmin
            .from('clinics')
            .select('email, cnpj, phone, responsible_phone')
            .eq('id', clinicId)
            .maybeSingle(),
        supabaseAdmin
            .from('users')
            .select('email, role')
            .eq('clinic_id', clinicId),
    ])

    const emails: string[] = []
    if (clinic?.email) emails.push(clinic.email)
    for (const u of users || []) {
        if (u?.email && String(u?.role || '').toUpperCase() !== 'SUPER_ADMIN') {
            emails.push(u.email)
        }
    }

    const phones: string[] = []
    if (clinic?.phone) phones.push(clinic.phone)
    if (clinic?.responsible_phone) phones.push(clinic.responsible_phone)

    return {
        emails,
        document: clinic?.cnpj || null,
        phones,
    }
}
