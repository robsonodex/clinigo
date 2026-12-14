import { normalizePemEnv } from '@/lib/services/bancointer'
import {
    computeNextDueDateYmd,
    confirmPaymentRequestAndDisableBanner,
    extractInterDetails,
    isInterStatusCancelled,
    isInterStatusClosedUnpaid,
    isInterStatusExpired,
    isInterStatusPaid,
} from '@/lib/services/inter-payment-reconciler'

jest.mock('@/lib/utils/billing-banner-server', () => ({
    revalidateAndBroadcastClinicBanner: jest.fn().mockResolvedValue(undefined),
}))

jest.mock('@/lib/services/email-payment', () => ({
    sendPaymentConfirmationEmail: jest.fn().mockResolvedValue(undefined),
}))

jest.mock('@/lib/services/notifications/owner-payment-notification', () => {
    const actual = jest.requireActual('@/lib/services/notifications/owner-payment-notification')
    return {
        ...actual,
        notifyOwnerPaymentReceived: jest.fn().mockResolvedValue(undefined),
    }
})

import { revalidateAndBroadcastClinicBanner } from '@/lib/utils/billing-banner-server'
import {
    formatOwnerPaymentAmount,
    notifyOwnerPaymentReceived,
} from '@/lib/services/notifications/owner-payment-notification'

describe('Banco Inter — Normalização PEM de Variáveis de Ambiente', () => {
    it('converte \\n escapados (formato Coolify/Docker) em quebras de linha reais', () => {
        const raw = '"-----BEGIN CERTIFICATE-----\\nLINE1\\nLINE2\\n-----END CERTIFICATE-----"'
        const normalized = normalizePemEnv(raw)
        expect(typeof normalized).toBe('string')
        expect(normalized).toBe('-----BEGIN CERTIFICATE-----\nLINE1\nLINE2\n-----END CERTIFICATE-----')
    })

    it('preserva PEM já formatado com quebras reais', () => {
        const raw = '-----BEGIN PRIVATE KEY-----\nABC\nDEF\n-----END PRIVATE KEY-----'
        expect(normalizePemEnv(raw)).toBe(raw)
    })

    it('decodifica PEM codificado em Base64', () => {
        const pem = '-----BEGIN CERTIFICATE-----\nBASE64BODY\n-----END CERTIFICATE-----'
        const b64 = Buffer.from(pem, 'utf8').toString('base64')
        expect(normalizePemEnv(b64)).toBe(pem)
    })
})

describe('Banco Inter v3 — Status, Extração e Próximo Vencimento', () => {
    it('reconhece RECEBIDO, PAGO, LIQUIDADO e diferencia de EXPIRADO/CANCELADO', () => {
        expect(isInterStatusPaid('RECEBIDO')).toBe(true)
        expect(isInterStatusPaid('pago')).toBe(true)
        expect(isInterStatusPaid('LIQUIDADO')).toBe(true)
        expect(isInterStatusPaid('EM_ABERTO')).toBe(false)

        expect(isInterStatusExpired('EXPIRADO')).toBe(true)
        expect(isInterStatusCancelled('CANCELADO')).toBe(true)
        expect(isInterStatusClosedUnpaid('EXPIRADO')).toBe(true)
        expect(isInterStatusClosedUnpaid('RECEBIDO')).toBe(false)
    })

    it('extrai detalhes aninhados da API Cobrança v3 (cobranca + boleto + pix)', () => {
        const details = extractInterDetails({
            cobranca: {
                codigoSolicitacao: 'uuid-123',
                situacao: 'RECEBIDO',
                dataVencimento: '2026-12-19',
                valorTotalRecebido: 449,
            },
            boleto: {
                nossoNumero: '00998877',
                linhaDigitavel: '077900011612000000000',
                codigoBarras: '0779123456',
            },
            pix: {
                pixCopiaECola: '00020101021226950014br.gov.bcb.pix',
            },
        })

        expect(details).toEqual({
            situacao: 'RECEBIDO',
            codigoSolicitacao: 'uuid-123',
            nossoNumero: '00998877',
            linhaDigitavel: '077900011612000000000',
            codigoBarras: '0779123456',
            pixCopiaECola: '00020101021226950014br.gov.bcb.pix',
            dataVencimento: '2026-12-19',
            valorTotalRecebido: 449,
        })
    })

    it('calcula o próximo vencimento preservando o dia fixo (em dia, atrasado, adiantado e fim de mês)', () => {
        // Vencimento hoje (14/12/2026) -> 14/01/2027
        expect(computeNextDueDateYmd('2026-12-14', new Date('2026-12-14T15:00:00Z'))).toBe('2027-01-14')
        // Pago 2 dias atrasado (16/12/2026) -> preserva dia 14 -> 14/01/2027
        expect(computeNextDueDateYmd('2026-12-14', new Date('2026-12-16T15:00:00Z'))).toBe('2027-01-14')
        // Pago adiantado (10/12/2026) -> 14/01/2027
        expect(computeNextDueDateYmd('2026-12-14', new Date('2026-12-10T15:00:00Z'))).toBe('2027-01-14')
        // 2 meses em atraso (14/10/2026 pago em 14/12/2026) -> 14/01/2027
        expect(computeNextDueDateYmd('2026-10-14', new Date('2026-12-14T15:00:00Z'))).toBe('2027-01-14')
        // Fim de mês (31/01/2027) -> 28/02/2027
        expect(computeNextDueDateYmd('2027-01-31', new Date('2027-01-31T15:00:00Z'))).toBe('2027-02-28')
    })
})

describe('Conciliação Atômica — Desligamento Automático do Banner e Idempotência', () => {
    beforeEach(() => {
        ;(revalidateAndBroadcastClinicBanner as jest.Mock).mockClear()
        ;(notifyOwnerPaymentReceived as jest.Mock).mockClear()
    })

    it('formata valores em centavos no padrão BRL corretamente (44900 -> R$ 449,00)', () => {
        expect(formatOwnerPaymentAmount(44900)).toBe('R$ 449,00')
        expect(formatOwnerPaymentAmount(24900)).toBe('R$ 249,00')
        expect(formatOwnerPaymentAmount(14900)).toBe('R$ 149,00')
        expect(formatOwnerPaymentAmount(129000)).toBe('R$ 1.290,00')
        expect(formatOwnerPaymentAmount(0)).toBe('Identificado no Gateway')
    })

    it('reconcilia pagamento, renova vencimento, desliga banner no Master Hub e dispara broadcast Realtime', async () => {
        const clinicUpdates: any[] = []
        let prUpdateCount = 0

        const mockDb = {
            from: jest.fn((table: string) => {
                if (table === 'payment_requests') {
                    return {
                        update: () => {
                            prUpdateCount += 1
                            if (prUpdateCount === 1) {
                                return {
                                    eq: () => ({
                                        eq: () => ({
                                            select: () => ({
                                                maybeSingle: async () => ({
                                                    data: {
                                                        id: 'pr-1',
                                                        clinic_id: 'clinic-1',
                                                        plan_type: 'PROFESSIONAL',
                                                        amount: 449,
                                                        mercadopago_preference_id: 'inter-uuid-1',
                                                    },
                                                    error: null,
                                                }),
                                            }),
                                        }),
                                    }),
                                }
                            }
                            return {
                                eq: () => ({
                                    eq: () => ({
                                        neq: async () => ({ error: null }),
                                    }),
                                }),
                            }
                        },
                    }
                }
                if (table === 'clinics') {
                    return {
                        select: () => ({
                            eq: () => ({
                                maybeSingle: async () => ({
                                    data: {
                                        id: 'clinic-1',
                                        name: 'Clínica Exemplo',
                                        email: 'financeiro@clinica.example',
                                        owner_id: 'owner-1',
                                        plan_type: 'PROFESSIONAL',
                                        subscription_due_date: '2026-12-14',
                                        addons: {
                                            billing_banner: { mode: 'on', audience: 'all' },
                                        },
                                        manual_unlock_only: false,
                                        block_type: null,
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
                                                id: 'clinic-1',
                                                name: 'Clínica Exemplo',
                                                email: 'financeiro@clinica.example',
                                                plan_type: 'PROFESSIONAL',
                                            },
                                            error: null,
                                        }),
                                    }),
                                }),
                            }
                        },
                    }
                }
                if (table === 'users') {
                    return {
                        select: () => ({
                            eq: () => ({
                                maybeSingle: async () => ({
                                    data: { full_name: 'Gestor Exemplo' },
                                    error: null,
                                }),
                            }),
                        }),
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
            paymentRequestId: 'pr-1',
            source: 'pg_cron_inter',
            interStatus: 'RECEBIDO',
            now: new Date('2026-12-14T14:00:00Z'),
        })

        expect(res.reconciled).toBe(true)
        expect(res.status).toBe('PAID')
        expect(res.nextDueDate).toBe('2027-01-14')
        expect(clinicUpdates).toHaveLength(1)
        expect(clinicUpdates[0].payment_confirmed).toBe(true)
        expect(clinicUpdates[0].subscription_due_date).toBe('2027-01-14')
        expect(clinicUpdates[0].addons.billing_banner.mode).toBe('off')
        expect(clinicUpdates[0].is_active).toBe(true)
        expect(revalidateAndBroadcastClinicBanner).toHaveBeenCalledWith(mockDb, 'clinic-1')
        expect(notifyOwnerPaymentReceived).toHaveBeenCalledWith(
            expect.objectContaining({
                clinicName: 'Clínica Exemplo',
                clinicId: 'clinic-1',
                adminName: 'Gestor Exemplo',
                amount: 44900,
                planType: 'PROFESSIONAL',
                paymentMethod: 'BOLETO',
                dueDate: '14/01/2027',
            })
        )
    })

    it('evita dupla conciliação quando o lock atômico retorna vazio (já processado)', async () => {
        const clinicsSpy = jest.fn()
        const mockDb = {
            from: jest.fn((table: string) => {
                if (table === 'payment_requests') {
                    return {
                        update: () => ({
                            eq: () => ({
                                eq: () => ({
                                    select: () => ({
                                        maybeSingle: async () => ({ data: null, error: null }),
                                    }),
                                }),
                            }),
                        }),
                    }
                }
                clinicsSpy(table)
                return {}
            }),
        }

        const res = await confirmPaymentRequestAndDisableBanner({
            adminSupabase: mockDb,
            paymentRequestId: 'pr-already-paid',
            source: 'webhook_bancointer',
        })

        expect(res.reconciled).toBe(false)
        expect(res.alreadyProcessed).toBe(true)
        expect(clinicsSpy).not.toHaveBeenCalled()
        expect(revalidateAndBroadcastClinicBanner).not.toHaveBeenCalled()
    })

    it('respeita bloqueio manual definitivo (manual_unlock_only) sem reativar clínica encerrada', async () => {
        const clinicUpdates: any[] = []
        let prUpdateCount = 0

        const mockDb = {
            from: jest.fn((table: string) => {
                if (table === 'payment_requests') {
                    return {
                        update: () => {
                            prUpdateCount += 1
                            if (prUpdateCount === 1) {
                                return {
                                    eq: () => ({
                                        eq: () => ({
                                            select: () => ({
                                                maybeSingle: async () => ({
                                                    data: {
                                                        id: 'pr-term',
                                                        clinic_id: 'clinic-term',
                                                        plan_type: 'PROFESSIONAL',
                                                        amount: 449,
                                                        mercadopago_preference_id: 'inter-uuid-term',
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
                                        id: 'clinic-term',
                                        name: 'Clínica Encerrada',
                                        email: 'contato@encerrada.example',
                                        plan_type: 'PROFESSIONAL',
                                        subscription_due_date: '2026-12-14',
                                        addons: { billing_banner: { mode: 'on' } },
                                        manual_unlock_only: true,
                                        block_type: 'terminated',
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
                                            data: { id: 'clinic-term', name: 'Clínica Encerrada', email: null, plan_type: 'PROFESSIONAL' },
                                            error: null,
                                        }),
                                    }),
                                }),
                            }
                        },
                    }
                }
                if (table === 'payment_logs') {
                    return { insert: async () => ({ error: null }) }
                }
                return {}
            }),
        }

        const res = await confirmPaymentRequestAndDisableBanner({
            adminSupabase: mockDb,
            paymentRequestId: 'pr-term',
            source: 'pg_cron_inter',
        })

        expect(res.reconciled).toBe(true)
        expect(clinicUpdates[0].is_active).toBeUndefined()
        expect(clinicUpdates[0].approval_status).toBeUndefined()
        expect(clinicUpdates[0].addons.billing_banner.mode).toBe('off')
    })
})
