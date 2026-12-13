import {
    STAFF_DEVICE_COOKIE_NAME,
    createStaffDeviceCookieValue,
    parseAndVerifyStaffDeviceCookie,
    generateActivationCode,
    hashActivationCode,
    extractClinicDevicePolicy,
    formatUserAgentLabel,
    verifyAuthorizedStaffDevice,
} from '@/lib/auth/staff-device-auth'
import {
    buildTherapistArrivalChannel,
    notifyTherapistPatientArrived,
} from '@/lib/realtime/patient-arrival'

jest.mock('@/lib/realtime/broadcast', () => ({
    sendRealtimeBroadcast: jest.fn().mockResolvedValue(true),
}))

import { sendRealtimeBroadcast } from '@/lib/realtime/broadcast'

function buildMockRequest(cookieValue?: string): Request {
    const headers = new Headers()
    if (cookieValue !== undefined) {
        headers.set('cookie', `${STAFF_DEVICE_COOKIE_NAME}=${encodeURIComponent(cookieValue)}`)
    }
    return {
        headers,
    } as unknown as Request
}

function createMockAdminDb(responses: {
    bypassDevice?: any
    matchedDevice?: any
    clinicSettings?: Record<string, any>
}) {
    let callCount = 0
    return {
        from: jest.fn((table: string) => {
            if (table === 'clinics') {
                return {
                    select: () => ({
                        eq: () => ({
                            maybeSingle: async () => ({
                                data: { checkin_settings: responses.clinicSettings || {} },
                                error: null,
                            }),
                        }),
                    }),
                }
            }

            if (table === 'clinic_devices') {
                return {
                    select: () => {
                        callCount += 1
                        const currentCall = callCount
                        const chain: any = {
                            eq: () => chain,
                            gt: () => chain,
                            limit: () => chain,
                            maybeSingle: async () => {
                                if (currentCall === 1) {
                                    return { data: responses.bypassDevice ?? null, error: null }
                                }
                                return { data: responses.matchedDevice ?? null, error: null }
                            },
                        }
                        return chain
                    },
                    update: () => ({
                        eq: () => ({
                            then: (cb: () => void) => {
                                cb()
                                return { catch: () => {} }
                            },
                        }),
                    }),
                }
            }

            return {
                select: () => ({
                    eq: () => ({
                        maybeSingle: async () => ({ data: null, error: null }),
                    }),
                }),
            }
        }),
    }
}

describe('Aparelhos Autorizados da Equipe — Assinatura e Política Antifraude', () => {
    const originalSecret = process.env.STAFF_DEVICE_SECRET

    beforeAll(() => {
        process.env.STAFF_DEVICE_SECRET = 'clinigo-test-staff-device-secret-2026'
    })

    afterAll(() => {
        if (originalSecret === undefined) delete process.env.STAFF_DEVICE_SECRET
        else process.env.STAFF_DEVICE_SECRET = originalSecret
    })

    it('emite e valida cookie HMAC-SHA256 e rejeita adulterações', () => {
        const deviceId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
        const deviceToken = 'devtoken_abc123XYZ789'
        const signed = createStaffDeviceCookieValue(deviceId, deviceToken)

        expect(signed.startsWith('sd1.')).toBe(true)

        const parsed = parseAndVerifyStaffDeviceCookie(signed)
        expect(parsed).toEqual({ deviceId, deviceToken })

        // Assinatura adulterada
        expect(parseAndVerifyStaffDeviceCookie(`${signed}tampered`)).toBeNull()
        // Prefixo inválido
        expect(parseAndVerifyStaffDeviceCookie(signed.replace('sd1.', 'sd2.'))).toBeNull()
        // Formato malformado / vazio
        expect(parseAndVerifyStaffDeviceCookie('')).toBeNull()
        expect(parseAndVerifyStaffDeviceCookie('invalido')).toBeNull()
        expect(parseAndVerifyStaffDeviceCookie(null)).toBeNull()
    })

    it('gera código de ativação com alta entropia e hash SHA-256 determinístico', () => {
        const code1 = generateActivationCode()
        const code2 = generateActivationCode()

        expect(code1.length).toBeGreaterThanOrEqual(32)
        expect(code1).not.toBe(code2)
        expect(hashActivationCode(code1)).toHaveLength(64)
        expect(hashActivationCode(`  ${code1}  `)).toBe(hashActivationCode(code1))
    })

    it('mantém políticas restritivas desligadas por padrão e alertas de chegada ligados por padrão', () => {
        expect(extractClinicDevicePolicy(null)).toEqual({
            require_authorized_device_for_checkin: false,
            require_authorized_device_for_start: false,
            patient_arrival_alerts_enabled: true,
        })

        expect(
            extractClinicDevicePolicy({
                require_authorized_device_for_checkin: true,
                require_authorized_device_for_start: true,
                patient_arrival_alerts_enabled: false,
            })
        ).toEqual({
            require_authorized_device_for_checkin: true,
            require_authorized_device_for_start: true,
            patient_arrival_alerts_enabled: false,
        })
    })

    it('formata User-Agent de forma legível para auditoria', () => {
        expect(
            formatUserAgentLabel(
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36'
            )
        ).toBe('Chrome (Windows)')
        expect(
            formatUserAgentLabel(
                'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1'
            )
        ).toBe('Safari (iPhone)')
    })

    it('permite imediatamente quando a política da clínica está desativada (zero impacto)', async () => {
        const result = await verifyAuthorizedStaffDevice({
            adminDb: createMockAdminDb({}),
            request: buildMockRequest(),
            clinicId: 'clinic-1',
            userId: 'user-1',
            userRole: 'DOCTOR',
            requirement: 'checkin',
            checkinSettings: { require_authorized_device_for_checkin: false },
        })

        expect(result.allowed).toBe(true)
        expect(result.reason).toBe('policy_disabled')
    })

    it('permite bypass automático para CLINIC_ADMIN e SUPER_ADMIN', async () => {
        const result = await verifyAuthorizedStaffDevice({
            adminDb: createMockAdminDb({}),
            request: buildMockRequest(),
            clinicId: 'clinic-1',
            userId: 'admin-1',
            userRole: 'CLINIC_ADMIN',
            requirement: 'start',
            checkinSettings: { require_authorized_device_for_start: true },
        })

        expect(result.allowed).toBe(true)
        expect(result.reason).toBe('admin_bypass')
    })

    it('permite profissional quando existe liberação emergencial 24h ativa', async () => {
        const futureIso = new Date(Date.now() + 3600_000).toISOString()
        const result = await verifyAuthorizedStaffDevice({
            adminDb: createMockAdminDb({
                bypassDevice: {
                    id: 'dev-1',
                    room_label: 'Celular Terapeuta',
                    emergency_bypass_until: futureIso,
                },
            }),
            request: buildMockRequest(),
            clinicId: 'clinic-1',
            userId: 'doctor-1',
            userRole: 'DOCTOR',
            requirement: 'checkin',
            checkinSettings: { require_authorized_device_for_checkin: true },
        })

        expect(result.allowed).toBe(true)
        expect(result.reason).toBe('emergency_bypass')
        expect(result.bypassUntil).toBe(futureIso)
    })

    it('bloqueia profissional sem cookie quando a trava está ativada', async () => {
        const result = await verifyAuthorizedStaffDevice({
            adminDb: createMockAdminDb({ bypassDevice: null }),
            request: buildMockRequest(),
            clinicId: 'clinic-1',
            userId: 'doctor-1',
            userRole: 'DOCTOR',
            requirement: 'checkin',
            checkinSettings: { require_authorized_device_for_checkin: true },
        })

        expect(result.allowed).toBe(false)
        expect(result.reason).toBe('missing_cookie')
    })

    it('bloqueia profissional quando o dispositivo foi revogado ou teve token rotacionado', async () => {
        const signed = createStaffDeviceCookieValue('dev-9', 'old_token_123')

        const revokedResult = await verifyAuthorizedStaffDevice({
            adminDb: createMockAdminDb({ bypassDevice: null, matchedDevice: null }),
            request: buildMockRequest(signed),
            clinicId: 'clinic-1',
            userId: 'doctor-1',
            userRole: 'DOCTOR',
            requirement: 'start',
            checkinSettings: { require_authorized_device_for_start: true },
        })
        expect(revokedResult.allowed).toBe(false)
        expect(revokedResult.reason).toBe('device_revoked_or_unmatched')

        const rotatedResult = await verifyAuthorizedStaffDevice({
            adminDb: createMockAdminDb({
                bypassDevice: null,
                matchedDevice: {
                    id: 'dev-9',
                    room_label: 'Notebook Sala 2',
                    device_token: 'new_token_999',
                    status: 'active',
                    last_seen_at: new Date().toISOString(),
                },
            }),
            request: buildMockRequest(signed),
            clinicId: 'clinic-1',
            userId: 'doctor-1',
            userRole: 'DOCTOR',
            requirement: 'start',
            checkinSettings: { require_authorized_device_for_start: true },
        })
        expect(rotatedResult.allowed).toBe(false)
        expect(rotatedResult.reason).toBe('device_revoked_or_unmatched')
    })

    it('libera profissional com cookie válido e dispositivo ativo no banco', async () => {
        const signed = createStaffDeviceCookieValue('dev-7', 'active_token_777')
        const result = await verifyAuthorizedStaffDevice({
            adminDb: createMockAdminDb({
                bypassDevice: null,
                matchedDevice: {
                    id: 'dev-7',
                    room_label: 'iPad Consultório 1',
                    device_token: 'active_token_777',
                    status: 'active',
                    last_seen_at: new Date().toISOString(),
                },
            }),
            request: buildMockRequest(signed),
            clinicId: 'clinic-1',
            userId: 'doctor-1',
            userRole: 'DOCTOR',
            requirement: 'checkin',
            checkinSettings: { require_authorized_device_for_checkin: true },
        })

        expect(result.allowed).toBe(true)
        expect(result.reason).toBe('authorized_device')
        expect(result.deviceId).toBe('dev-7')
    })
})

describe('Alerta em Tempo Real de Chegada do Paciente (Bloco B)', () => {
    beforeEach(() => {
        ;(sendRealtimeBroadcast as jest.Mock).mockClear()
    })

    it('monta o canal isolado por clínica e usuário do profissional', () => {
        expect(buildTherapistArrivalChannel('clinic-abc', 'user-xyz')).toBe(
            'therapist-arrivals:clinic-abc:user-xyz'
        )
    })

    it('envia broadcast quando alertas de chegada estão ativos na clínica', async () => {
        const mockDb = {
            from: jest.fn((table: string) => {
                if (table === 'appointments') {
                    return {
                        select: () => ({
                            eq: () => ({
                                maybeSingle: async () => ({
                                    data: {
                                        id: 'apt-100',
                                        clinic_id: 'clinic-1',
                                        doctor_id: 'doc-1',
                                        patient_id: 'pat-1',
                                        appointment_time: '14:30:00',
                                        waiting_room_notes: 'Com responsável na recepção',
                                        consulting_room_id: 'room-1',
                                        patient: { id: 'pat-1', full_name: 'Paciente Exemplo' },
                                        doctor: { id: 'doc-1', user_id: 'user-doc-1' },
                                    },
                                    error: null,
                                }),
                            }),
                        }),
                    }
                }
                if (table === 'clinics') {
                    return {
                        select: () => ({
                            eq: () => ({
                                maybeSingle: async () => ({
                                    data: { checkin_settings: { patient_arrival_alerts_enabled: true } },
                                    error: null,
                                }),
                            }),
                        }),
                    }
                }
                if (table === 'consulting_rooms') {
                    return {
                        select: () => ({
                            eq: () => ({
                                maybeSingle: async () => ({
                                    data: { display_name: 'Sala Sensorial 2', name: 'Sala 2', room_number: '2' },
                                    error: null,
                                }),
                            }),
                        }),
                    }
                }
                return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }
            }),
        }

        const ok = await notifyTherapistPatientArrived({
            appointmentId: 'apt-100',
            clinicId: 'clinic-1',
            checkinSource: 'reception',
            adminDb: mockDb,
        })

        expect(ok).toBe(true)
        expect(sendRealtimeBroadcast).toHaveBeenCalledTimes(1)
        expect(sendRealtimeBroadcast).toHaveBeenCalledWith(
            'therapist-arrivals:clinic-1:user-doc-1',
            'patient_arrived',
            expect.objectContaining({
                id: 'apt:apt-100',
                appointment_id: 'apt-100',
                patient_name: 'Paciente Exemplo',
                scheduled_time: '14:30',
                room_label: 'Sala Sensorial 2',
                checkin_source: 'reception',
                is_walk_in: false,
            })
        )
    })

    it('não dispara broadcast quando a clínica desativou os alertas de chegada', async () => {
        const mockDb = {
            from: jest.fn((table: string) => {
                if (table === 'appointments') {
                    return {
                        select: () => ({
                            eq: () => ({
                                maybeSingle: async () => ({
                                    data: {
                                        id: 'apt-200',
                                        clinic_id: 'clinic-2',
                                        doctor_id: 'doc-2',
                                        patient_id: 'pat-2',
                                        appointment_time: '15:00:00',
                                        waiting_room_notes: null,
                                        consulting_room_id: null,
                                        patient: { id: 'pat-2', full_name: 'Paciente Silencioso' },
                                        doctor: { id: 'doc-2', user_id: 'user-doc-2' },
                                    },
                                    error: null,
                                }),
                            }),
                        }),
                    }
                }
                if (table === 'clinics') {
                    return {
                        select: () => ({
                            eq: () => ({
                                maybeSingle: async () => ({
                                    data: { checkin_settings: { patient_arrival_alerts_enabled: false } },
                                    error: null,
                                }),
                            }),
                        }),
                    }
                }
                return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }
            }),
        }

        const ok = await notifyTherapistPatientArrived({
            appointmentId: 'apt-200',
            clinicId: 'clinic-2',
            checkinSource: 'qr',
            adminDb: mockDb,
        })

        expect(ok).toBe(false)
        expect(sendRealtimeBroadcast).not.toHaveBeenCalled()
    })
})
