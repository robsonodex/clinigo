import crypto from 'crypto'
import type { NextRequest } from 'next/server'

export const STAFF_DEVICE_COOKIE_NAME = 'clinigo_authorized_device'
export const STAFF_DEVICE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365 // 365 dias
const COOKIE_PREFIX = 'sd1'

export interface ClinicDevicePolicy {
    require_authorized_device_for_checkin: boolean
    require_authorized_device_for_start: boolean
    patient_arrival_alerts_enabled: boolean
}

export interface VerifyStaffDeviceResult {
    allowed: boolean
    reason:
        | 'policy_disabled'
        | 'admin_bypass'
        | 'emergency_bypass'
        | 'authorized_device'
        | 'missing_cookie'
        | 'invalid_cookie'
        | 'device_revoked_or_unmatched'
    deviceId?: string
    deviceLabel?: string
    bypassUntil?: string
    errorMessage?: string
}

function getSigningSecret(): string {
    const secret =
        process.env.STAFF_DEVICE_SECRET ||
        process.env.VIDEO_ROOM_SECRET ||
        process.env.SUPABASE_SERVICE_ROLE_KEY ||
        process.env.NEXTAUTH_SECRET
    if (!secret) {
        throw new Error('STAFF_DEVICE_SECRET não configurado no servidor')
    }
    return secret
}

function signCookieBody(body: string): string {
    return crypto.createHmac('sha256', getSigningSecret()).update(body).digest('base64url')
}

export function generateActivationCode(): string {
    return crypto.randomBytes(24).toString('base64url')
}

export function hashActivationCode(rawCode: string): string {
    return crypto.createHash('sha256').update(rawCode.trim()).digest('hex')
}

export function createStaffDeviceCookieValue(deviceId: string, deviceToken: string): string {
    const body = `${COOKIE_PREFIX}.${deviceId}.${deviceToken}`
    const sig = signCookieBody(body)
    return `${body}.${sig}`
}

export function parseAndVerifyStaffDeviceCookie(
    rawCookie: string | null | undefined
): { deviceId: string; deviceToken: string } | null {
    if (!rawCookie || typeof rawCookie !== 'string') return null
    const trimmed = rawCookie.trim()
    const parts = trimmed.split('.')
    if (parts.length !== 4) return null

    const [prefix, deviceId, deviceToken, providedSig] = parts
    if (prefix !== COOKIE_PREFIX || !deviceId || !deviceToken || !providedSig) return null

    const body = `${prefix}.${deviceId}.${deviceToken}`
    let expectedSig: string
    try {
        expectedSig = signCookieBody(body)
    } catch {
        return null
    }

    const a = Buffer.from(providedSig, 'utf8')
    const b = Buffer.from(expectedSig, 'utf8')
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return null
    }

    return { deviceId, deviceToken }
}

export function getStaffDeviceCookieOptions() {
    return {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax' as const,
        path: '/',
        maxAge: STAFF_DEVICE_COOKIE_MAX_AGE,
    }
}

export function formatUserAgentLabel(ua?: string | null): string {
    if (!ua) return 'Navegador Web'
    const s = String(ua)
    let browser = 'Navegador'
    if (s.includes('Edg/')) browser = 'Edge'
    else if (s.includes('OPR/') || s.includes('Opera')) browser = 'Opera'
    else if (s.includes('Chrome/') && !s.includes('Edg/')) browser = 'Chrome'
    else if (s.includes('Firefox/')) browser = 'Firefox'
    else if (s.includes('Safari/') && !s.includes('Chrome/')) browser = 'Safari'

    let os = 'Computador'
    if (s.includes('iPhone')) os = 'iPhone'
    else if (s.includes('iPad')) os = 'iPad'
    else if (s.includes('Android')) os = 'Android'
    else if (s.includes('Windows')) os = 'Windows'
    else if (s.includes('Mac OS X') || s.includes('Macintosh')) os = 'Mac'
    else if (s.includes('Linux')) os = 'Linux'

    return `${browser} (${os})`
}

export function extractClinicDevicePolicy(
    checkinSettings?: Record<string, any> | null
): ClinicDevicePolicy {
    const settings = checkinSettings && typeof checkinSettings === 'object' ? checkinSettings : {}
    return {
        require_authorized_device_for_checkin: Boolean(settings.require_authorized_device_for_checkin),
        require_authorized_device_for_start: Boolean(settings.require_authorized_device_for_start),
        patient_arrival_alerts_enabled: settings.patient_arrival_alerts_enabled !== false,
    }
}

function readCookieFromRequest(request: Request | NextRequest): string | null {
    const maybeNext = request as NextRequest
    if (maybeNext.cookies && typeof maybeNext.cookies.get === 'function') {
        const val = maybeNext.cookies.get(STAFF_DEVICE_COOKIE_NAME)?.value
        if (val) return val
    }
    const header = request.headers.get('cookie')
    if (!header) return null
    const prefix = `${STAFF_DEVICE_COOKIE_NAME}=`
    for (const part of header.split(';')) {
        const trimmed = part.trim()
        if (trimmed.startsWith(prefix)) {
            return decodeURIComponent(trimmed.slice(prefix.length))
        }
    }
    return null
}

/**
 * Valida se o aparelho atual está autorizado para o profissional conforme a política da clínica.
 * - Se o interruptor correspondente estiver desligado -> libera sem impacto.
 * - Administradores (CLINIC_ADMIN / SUPER_ADMIN) nunca são bloqueados.
 * - Se houver liberação emergencial 24h ativa para o profissional -> libera.
 * - Caso contrário, exige cookie HttpOnly assinado correspondente a um registro ativo em clinic_devices.
 */
export async function verifyAuthorizedStaffDevice(params: {
    adminDb: any
    request: Request | NextRequest
    clinicId: string
    userId: string
    userRole: string
    requirement: 'checkin' | 'start'
    checkinSettings?: Record<string, any> | null
}): Promise<VerifyStaffDeviceResult> {
    const { adminDb, request, clinicId, userId, userRole, requirement } = params

    let settingsObj = params.checkinSettings
    if (settingsObj === undefined) {
        const { data: clinic } = await adminDb
            .from('clinics')
            .select('checkin_settings')
            .eq('id', clinicId)
            .maybeSingle()
        settingsObj = clinic?.checkin_settings || {}
    }

    const policy = extractClinicDevicePolicy(settingsObj)
    const isRequired =
        requirement === 'checkin'
            ? policy.require_authorized_device_for_checkin
            : policy.require_authorized_device_for_start

    if (!isRequired) {
        return { allowed: true, reason: 'policy_disabled' }
    }

    if (userRole === 'CLINIC_ADMIN' || userRole === 'SUPER_ADMIN') {
        return { allowed: true, reason: 'admin_bypass' }
    }

    const nowIso = new Date().toISOString()

    // 1. Verifica se o profissional possui contingência emergencial ativa (24h)
    const { data: bypassDevice } = await adminDb
        .from('clinic_devices')
        .select('id, room_label, emergency_bypass_until')
        .eq('clinic_id', clinicId)
        .eq('device_scope', 'staff_device')
        .eq('assigned_user_id', userId)
        .gt('emergency_bypass_until', nowIso)
        .limit(1)
        .maybeSingle()

    if (bypassDevice?.emergency_bypass_until) {
        return {
            allowed: true,
            reason: 'emergency_bypass',
            deviceId: bypassDevice.id,
            deviceLabel: bypassDevice.room_label,
            bypassUntil: bypassDevice.emergency_bypass_until,
        }
    }

    // 2. Valida cookie HttpOnly assinado
    const rawCookie = readCookieFromRequest(request)
    if (!rawCookie) {
        return {
            allowed: false,
            reason: 'missing_cookie',
            errorMessage:
                'Este aparelho não está autorizado pela clínica. Solicite ao administrador o link ou QR Code de autorização em Configurações > Dispositivos Pareados.',
        }
    }

    const parsed = parseAndVerifyStaffDeviceCookie(rawCookie)
    if (!parsed) {
        return {
            allowed: false,
            reason: 'invalid_cookie',
            errorMessage:
                'A autorização deste aparelho é inválida ou expirou. Solicite um novo link de pareamento ao administrador da clínica.',
        }
    }

    const { data: device } = await adminDb
        .from('clinic_devices')
        .select('id, room_label, device_token, status, last_seen_at')
        .eq('id', parsed.deviceId)
        .eq('clinic_id', clinicId)
        .eq('device_scope', 'staff_device')
        .eq('assigned_user_id', userId)
        .eq('status', 'active')
        .maybeSingle()

    if (!device || !device.device_token) {
        return {
            allowed: false,
            reason: 'device_revoked_or_unmatched',
            errorMessage:
                'O acesso deste aparelho foi revogado ou pertence a outro profissional. Solicite nova autorização ao administrador da clínica.',
        }
    }

    const tokenA = Buffer.from(parsed.deviceToken, 'utf8')
    const tokenB = Buffer.from(String(device.device_token), 'utf8')
    if (tokenA.length !== tokenB.length || !crypto.timingSafeEqual(tokenA, tokenB)) {
        return {
            allowed: false,
            reason: 'device_revoked_or_unmatched',
            errorMessage:
                'A credencial deste aparelho foi renovada pelo administrador. Refaça a autorização com o novo link.',
        }
    }

    // Atualiza last_seen_at com throttle de 5 minutos para evitar sobrecarga de writes
    const lastSeenMs = device.last_seen_at ? new Date(device.last_seen_at).getTime() : 0
    if (Date.now() - lastSeenMs > 5 * 60 * 1000) {
        void adminDb
            .from('clinic_devices')
            .update({ last_seen_at: nowIso })
            .eq('id', device.id)
            .then(() => {})
            .catch(() => {})
    }

    return {
        allowed: true,
        reason: 'authorized_device',
        deviceId: device.id,
        deviceLabel: device.room_label,
    }
}
