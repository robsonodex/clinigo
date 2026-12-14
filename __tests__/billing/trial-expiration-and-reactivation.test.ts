import {
    buildClinicBlockedErrorPayload,
    getClinicBlockedRedirectPath,
    isClinicEffectivelyBlocked,
    isClinicTerminated,
    isClinicTrialExpired,
} from '@/lib/auth/clinic-lockdown'
import { confirmPaymentRequestAndDisableBanner } from '@/lib/services/inter-payment-reconciler'

jest.mock('@/lib/utils/billing-banner-server', () => ({
    revalidateAndBroadcastClinicBanner: jest.fn().mockResolvedValue(undefined),
}))

jest.mock('@/lib/services/email-payment', () => ({
    sendPaymentConfirmationEmail: jest.fn().mockResolvedValue(undefined),
}))

jest.mock('@/lib/services/notifications/owner-payment-notification', () => ({
    notifyOwnerPaymentReceived: jest.fn().mockResolvedValue(undefined),
}))

describe('Bloqueio Automático de Teste Grátis (7 dias) — Corte na Virada 00:00 BRT', () => {
    it('mantém clínica em teste liberada na véspera (23:59 BRT) e bloqueia às 00:01 BRT do dia do vencimento', () => {
        const trialClinic = {
            id: 'clinic-trial-15',
            name: 'Clínica Teste Dia 15',
            is_active: true,
            is_demo: false,
            approval_status: 'trial',
            trial_ends_at: '2026-12-15T13:17:58.655Z', // 15/12/2026 10:17 BRT
            payment_confirmed: false,
            block_type: null,
            manual_unlock_only: false,
        }

        // 14/12/2026 23:59 BRT = 15/12/2026 02:59 UTC -> ainda liberada
        const eveBrtMs = new Date('2026-12-15T02:59:00.000Z').getTime()
        expect(isClinicTrialExpired(trialClinic, eveBrtMs)).toBe(false)
        expect(isClinicEffectivelyBlocked(trialClinic, eveBrtMs)).toBe(false)

        // 15/12/2026 00:01 BRT = 15/12/2026 03:01 UTC -> bloqueada na madrugada!
        const dawnBrtMs = new Date('2026-12-15T03:01:00.000Z').getTime()
        expect(isClinicTrialExpired(trialClinic, dawnBrtMs)).toBe(true)
        expect(isClinicEffectivelyBlocked(trialClinic, dawnBrtMs)).toBe(true)
        expect(getClinicBlockedRedirectPath(trialClinic, { nowMs: dawnBrtMs })).toBe(
            '/conta-bloqueada?type=trial_expired'
        )
        expect(getClinicBlockedRedirectPath(trialClinic, { isStaff: true, nowMs: dawnBrtMs })).toBe(
            '/conta-bloqueada?type=trial_expired&role=staff'
        )

        const payload = buildClinicBlockedErrorPayload(trialClinic, { isStaff: true, nowMs: dawnBrtMs })
        expect(payload.error.block_type).toBe('TRIAL_EXPIRED')
        expect(payload.error.redirect_url).toBe('/conta-bloqueada?type=trial_expired&role=staff')
    })

    it('não bloqueia clínica em teste cujo vencimento ainda é futuro (dia 18)', () => {
        const futureTrial = {
            id: 'clinic-trial-18',
            is_active: true,
            is_demo: false,
            approval_status: 'trial',
            trial_ends_at: '2026-12-18T13:37:18.009Z',
            payment_confirmed: false,
        }

        const dec15Morning = new Date('2026-12-15T11:00:00.000Z').getTime()
        expect(isClinicTrialExpired(futureTrial, dec15Morning)).toBe(false)
        expect(isClinicEffectivelyBlocked(futureTrial, dec15Morning)).toBe(false)

        const dec18Dawn = new Date('2026-12-18T03:05:00.000Z').getTime()
        expect(isClinicTrialExpired(futureTrial, dec18Dawn)).toBe(true)
    })

    it('nunca reclassifica clínica encerrada definitivamente (TERMINATED_LGPD) como trial expirado', () => {
        const terminatedClinic = {
            id: 'clinic-terminated',
            is_active: false,
            approval_status: 'expired',
            block_type: 'TERMINATED_LGPD',
            manual_unlock_only: true,
            blocked_reason: 'Encerramento LGPD',
        }

        expect(isClinicTerminated(terminatedClinic)).toBe(true)
        expect(isClinicTrialExpired(terminatedClinic)).toBe(false)
        expect(getClinicBlockedRedirectPath(terminatedClinic)).toBe('/conta-bloqueada?type=terminated')
    })

    it('nunca bloqueia clínica ativa em produção nem conta demo', () => {
        const activePaidClinic = {
            id: 'clinic-active',
            is_active: true,
            is_demo: false,
            approval_status: 'active',
            payment_confirmed: false,
            trial_ends_at: null,
        }
        const demoClinic = {
            id: 'clinic-demo',
            is_active: true,
            is_demo: true,
            approval_status: 'trial',
            trial_ends_at: '2025-01-01T00:00:00Z',
        }

        expect(isClinicTrialExpired(activePaidClinic)).toBe(false)
        expect(isClinicEffectivelyBlocked(activePaidClinic)).toBe(false)
        expect(isClinicTrialExpired(demoClinic)).toBe(false)
        expect(isClinicEffectivelyBlocked(demoClinic)).toBe(false)
    })
})

describe('Reativação Automática de Clínica Expirada após Pagamento do Plano Escolhido', () => {
    it('atualiza plan_type contratado, limpa block_type/trial_ends_at e reativa is_active = true', async () => {
        const clinicUpdates: any[] = []
        let prCall = 0

        const mockDb = {
            from: jest.fn((table: string) => {
                if (table === 'payment_requests') {
                    return {
                        update: () => {
                            prCall += 1
                            if (prCall === 1) {
                                return {
                                    eq: () => ({
                                        eq: () => ({
                                            select: () => ({
                                                maybeSingle: async () => ({
                                                    data: {
                                                        id: 'pr-trial-convert',
                                                        clinic_id: 'clinic-expired-1',
                                                        plan_type: 'BASICO',
                                                        amount: 149,
                                                        mercadopago_preference_id: 'inter-trial-1',
                                                    },
                                                    error: null,
                                                }),
                                            }),
                                        }),
                                    }),
                                }
                            }
                            return { eq: () => ({ eq: () => ({ neq: async () => ({ error: null }) }) }) }
                        },
                    }
                }
                if (table === 'clinics') {
                    return {
                        select: () => ({
                            eq: () => ({
                                maybeSingle: async () => ({
                                    data: {
                                        id: 'clinic-expired-1',
                                        name: 'Clínica Ex-Trial',
                                        email: 'gestor@extrial.example',
                                        plan_type: 'AVANCADO',
                                        subscription_due_date: null,
                                        addons: {},
                                        manual_unlock_only: false,
                                        block_type: 'TRIAL_EXPIRED',
                                    },
                                    error: null,
                                }),
                            }),
                        }),
                        update: (payload: any) => {
                            clinicUpdates.push(payload)
                            return {
                                eq: () => ({
                                    select: () => ({
                                        maybeSingle: async () => ({
                                            data: {
                                                id: 'clinic-expired-1',
                                                name: 'Clínica Ex-Trial',
                                                email: 'gestor@extrial.example',
                                                plan_type: 'BASICO',
                                            },
                                            error: null,
                                        }),
                                    }),
                                }),
                            }
                        },
                    }
                }
                if (table === 'payment_logs') {
                    return {
                        insert: async () => ({ error: null }),
                        update: () => ({ eq: () => ({ eq: async () => ({ error: null }) }) }),
                    }
                }
                return {}
            }),
        }

        const res = await confirmPaymentRequestAndDisableBanner({
            adminSupabase: mockDb,
            paymentRequestId: 'pr-trial-convert',
            source: 'clinic_check',
            interStatus: 'RECEBIDO',
            now: new Date('2026-12-15T14:00:00Z'),
        })

        expect(res.reconciled).toBe(true)
        expect(res.nextDueDate).toBe('2027-01-15')
        expect(clinicUpdates[0]).toMatchObject({
            is_active: true,
            approval_status: 'active',
            payment_confirmed: true,
            plan_type: 'BASICO',
            block_type: null,
            blocked_at: null,
            blocked_reason: null,
            trial_ends_at: null,
            subscription_due_date: '2027-01-15',
        })
    })
})
