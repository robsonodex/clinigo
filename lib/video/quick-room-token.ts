import crypto from 'crypto'

export interface QuickRoomTokenPayload {
    r: string
    role: 'patient' | 'doctor'
    c: string
    cn: string
    cs: string
    pn: string
    dn: string
    exp: number
}

function getSigningSecret(): string {
    const secret =
        process.env.VIDEO_ROOM_SECRET ||
        process.env.SUPABASE_SERVICE_ROLE_KEY ||
        process.env.NEXTAUTH_SECRET
    if (!secret) {
        throw new Error('VIDEO_ROOM_SECRET não configurado no servidor')
    }
    return secret
}

function signPayload(payloadB64: string): string {
    return crypto
        .createHmac('sha256', getSigningSecret())
        .update(payloadB64)
        .digest('base64url')
}

export function issueQuickRoomTokens(input: {
    clinicId: string
    clinicName: string
    clinicSlug: string
    patientName?: string
    doctorName?: string
    ttlHours?: number
}): {
    roomId: string
    patientToken: string
    doctorToken: string
    expiresAt: string
} {
    const roomId = `quick_${crypto.randomBytes(12).toString('hex')}`
    const ttlMs = (input.ttlHours ?? 12) * 60 * 60 * 1000
    const exp = Date.now() + ttlMs

    const basePayload = {
        r: roomId,
        c: input.clinicId,
        cn: (input.clinicName || 'Teleatendimento').slice(0, 120),
        cs: (input.clinicSlug || 'teleatendimento').slice(0, 80),
        pn: (input.patientName?.trim() || 'Atendimento Online Imediato').slice(0, 120),
        dn: (input.doctorName?.trim() || 'Profissional de Saúde').slice(0, 120),
        exp,
    }

    const buildToken = (role: 'patient' | 'doctor') => {
        const payload: QuickRoomTokenPayload = { ...basePayload, role }
        const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
        const sig = signPayload(b64)
        return `${role}_${b64}.${sig}`
    }

    return {
        roomId,
        patientToken: buildToken('patient'),
        doctorToken: buildToken('doctor'),
        expiresAt: new Date(exp).toISOString(),
    }
}

export function verifyQuickRoomToken(
    roomId: string,
    token: string,
    expectedRole: string
): QuickRoomTokenPayload | null {
    if (!roomId.startsWith('quick_')) return null
    if (expectedRole !== 'patient' && expectedRole !== 'doctor') return null

    const prefix = `${expectedRole}_`
    if (!token.startsWith(prefix)) return null

    const raw = token.slice(prefix.length)
    const dotIndex = raw.indexOf('.')
    if (dotIndex <= 0) return null

    const payloadB64 = raw.slice(0, dotIndex)
    const providedSig = raw.slice(dotIndex + 1)
    if (!providedSig) return null

    let expectedSig: string
    try {
        expectedSig = signPayload(payloadB64)
    } catch {
        return null
    }

    const a = Buffer.from(providedSig, 'utf8')
    const b = Buffer.from(expectedSig, 'utf8')
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return null
    }

    try {
        const parsed = JSON.parse(
            Buffer.from(payloadB64, 'base64url').toString('utf8')
        ) as QuickRoomTokenPayload

        if (parsed.r !== roomId) return null
        if (parsed.role !== expectedRole) return null
        if (typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) return null

        return parsed
    } catch {
        return null
    }
}
