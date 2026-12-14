/**
 * Motor Unificado de Conciliação Automática — Banco Inter (API Cobrança v3)
 *
 * Responsabilidades:
 * 1. Normalizar status reais da API v3 do Banco Inter (RECEBIDO, PAGO, LIQUIDADO, EXPIRADO, CANCELADO).
 * 2. Garantir baixa atômica e idempotente via UPDATE condicional (WHERE status = 'PENDING'),
 *    impedindo corrida entre pg_cron, webhook e verificação manual da clínica.
 * 3. Ao confirmar pagamento:
 *    - Renovar subscription_due_date avançando +1 mês preservando o dia fixo de vencimento.
 *    - Desligar automaticamente o toggle do banner de cobrança no Master Hub (addons.billing_banner.mode = 'off').
 *    - Invalidar cache e disparar broadcast Realtime para remover o banner ao vivo na tela da clínica.
 *    - Registrar em payment_logs, enviar e-mail de confirmação para a clínica e notificar o proprietário.
 *    - Respeitar bloqueios de encerramento definitivo (manual_unlock_only = true nunca é reativado automaticamente).
 */

import { createServiceRoleClient } from '@/lib/supabase/server'
import { bancoInterService } from '@/lib/services/bancointer'
import {
    getTodayBrtStr,
    normalizeDateStr,
    resetBillingBannerAddons,
} from '@/lib/utils/billing-banner'
import { revalidateAndBroadcastClinicBanner } from '@/lib/utils/billing-banner-server'
import { sendPaymentConfirmationEmail } from '@/lib/services/email-payment'
import { logger } from '@/lib/logger'

export interface InterCobrancaDetails {
    situacao: string
    codigoSolicitacao: string
    nossoNumero: string
    linhaDigitavel: string
    codigoBarras: string
    pixCopiaECola: string
    dataVencimento: string | null
    valorTotalRecebido: number | null
}

export interface ReconcileSingleResult {
    paymentRequestId: string
    status: 'PAID' | 'EXPIRED' | 'CANCELLED' | 'PENDING'
    reconciled: boolean
    alreadyProcessed?: boolean
    nextDueDate?: string | null
    interSituacao?: string
    details?: InterCobrancaDetails
}

export interface ReconcileBatchSummary {
    checked: number
    paid_reconciled: number
    closed_unpaid: number
    still_pending: number
    errors: Array<{ paymentRequestId: string; message: string }>
}

const PAID_STATUSES = new Set(['RECEBIDO', 'PAGO', 'LIQUIDADO', 'MARCADO_RECEBIDO'])
const EXPIRED_STATUSES = new Set(['EXPIRADO', 'VENCIDO'])
const CANCELLED_STATUSES = new Set(['CANCELADO', 'BAIXADO'])

export function isInterStatusPaid(situacao?: string | null): boolean {
    if (!situacao) return false
    return PAID_STATUSES.has(String(situacao).trim().toUpperCase())
}

export function isInterStatusExpired(situacao?: string | null): boolean {
    if (!situacao) return false
    return EXPIRED_STATUSES.has(String(situacao).trim().toUpperCase())
}

export function isInterStatusCancelled(situacao?: string | null): boolean {
    if (!situacao) return false
    return CANCELLED_STATUSES.has(String(situacao).trim().toUpperCase())
}

export function isInterStatusClosedUnpaid(situacao?: string | null): boolean {
    return isInterStatusExpired(situacao) || isInterStatusCancelled(situacao)
}

export function extractInterDetails(raw: any): InterCobrancaDetails {
    const cobranca = raw?.cobranca || raw || {}
    const boleto = raw?.boleto || cobranca?.boleto || {}
    const pix = raw?.pix || cobranca?.pix || {}

    const situacao = String(cobranca?.situacao || raw?.situacao || '').trim().toUpperCase()
    const codigoSolicitacao = String(
        cobranca?.codigoSolicitacao || raw?.codigoSolicitacao || ''
    ).trim()
    const nossoNumero = String(
        boleto?.nossoNumero || cobranca?.nossoNumero || raw?.nossoNumero || ''
    ).trim()
    const linhaDigitavel = String(
        boleto?.linhaDigitavel || cobranca?.linhaDigitavel || raw?.linhaDigitavel || ''
    ).trim()
    const codigoBarras = String(
        boleto?.codigoBarras || cobranca?.codigoBarras || raw?.codigoBarras || ''
    ).trim()
    const pixCopiaECola = String(
        pix?.pixCopiaECola || cobranca?.pixCopiaECola || raw?.pixCopiaECola || ''
    ).trim()
    const dataVencimento = normalizeDateStr(cobranca?.dataVencimento || raw?.dataVencimento) || null

    const rawReceived = cobranca?.valorTotalRecebido ?? raw?.valorTotalRecebido
    const valorTotalRecebido =
        rawReceived !== undefined && rawReceived !== null && !Number.isNaN(Number(rawReceived))
            ? Number(rawReceived)
            : null

    return {
        situacao,
        codigoSolicitacao,
        nossoNumero,
        linhaDigitavel,
        codigoBarras,
        pixCopiaECola,
        dataVencimento,
        valorTotalRecebido,
    }
}

function daysInMonthUtc(year: number, monthIndex0: number): number {
    return new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate()
}

function formatYmdUtc(year: number, monthIndex0: number, day: number): string {
    const clampedDay = Math.min(day, daysInMonthUtc(year, monthIndex0))
    const mm = String(monthIndex0 + 1).padStart(2, '0')
    const dd = String(clampedDay).padStart(2, '0')
    return `${year}-${mm}-${dd}`
}

/**
 * Calcula a próxima data de vencimento (YYYY-MM-DD) avançando +1 mês e preservando
 * o dia fixo original da clínica (ex.: vencimento dia 14 pago em 14/12 ou 16/12 -> 14/01).
 */
export function computeNextDueDateYmd(
    currentDueDate?: string | null,
    now: Date = new Date()
): string {
    const todayStr = getTodayBrtStr(now)
    const [todayY, todayM, todayD] = todayStr.split('-').map(Number)
    const currentClean = normalizeDateStr(currentDueDate)

    if (!currentClean) {
        const nextMonthDate = new Date(Date.UTC(todayY, todayM, 1)) // todayM já é 1-based = próximo mês em 0-based
        return formatYmdUtc(nextMonthDate.getUTCFullYear(), nextMonthDate.getUTCMonth(), todayD)
    }

    const [dueY, dueM, dueD] = currentClean.split('-').map(Number)

    // Se o vencimento atual é hoje ou futuro (pagamento em dia ou adiantado): avança +1 mês a partir do vencimento
    if (currentClean >= todayStr) {
        const nextMonthDate = new Date(Date.UTC(dueY, dueM, 1))
        return formatYmdUtc(nextMonthDate.getUTCFullYear(), nextMonthDate.getUTCMonth(), dueD)
    }

    // Se o vencimento já passou (pagamento em atraso): preserva o dia fixo dueD no próximo ciclo futuro
    let candidateYear = todayY
    let candidateMonth0 = todayM - 1
    let candidate = formatYmdUtc(candidateYear, candidateMonth0, dueD)

    // Garante que o próximo vencimento fique estritamente após hoje e ao menos 15 dias adiante
    const todayMs = Date.UTC(todayY, todayM - 1, todayD)
    const toMs = (ymd: string) => {
        const [y, m, d] = ymd.split('-').map(Number)
        return Date.UTC(y, m - 1, d)
    }

    let guard = 0
    while (toMs(candidate) - todayMs < 15 * 24 * 60 * 60 * 1000 && guard < 3) {
        const nextDate = new Date(Date.UTC(candidateYear, candidateMonth0 + 1, 1))
        candidateYear = nextDate.getUTCFullYear()
        candidateMonth0 = nextDate.getUTCMonth()
        candidate = formatYmdUtc(candidateYear, candidateMonth0, dueD)
        guard += 1
    }

    return candidate
}

/**
 * Confirma de forma atômica e idempotente um payment_request pago,
 * renova o vencimento da clínica e desliga o banner de cobrança no Master Hub + tela ao vivo.
 */
export async function confirmPaymentRequestAndDisableBanner(params: {
    adminSupabase: any
    paymentRequestId: string
    source: string
    interStatus?: string
    rawPayload?: any
    now?: Date
}): Promise<ReconcileSingleResult> {
    const { adminSupabase, paymentRequestId, source, interStatus = 'RECEBIDO', rawPayload } = params
    const now = params.now ?? new Date()
    const nowIso = now.toISOString()

    // 1. Lock atômico: somente quem transicionar PENDING -> PAID prossegue
    const { data: claimed, error: claimError } = await adminSupabase
        .from('payment_requests')
        .update({
            status: 'PAID',
            updated_at: nowIso,
        })
        .eq('id', paymentRequestId)
        .eq('status', 'PENDING')
        .select('id, clinic_id, plan_type, amount, mercadopago_preference_id')
        .maybeSingle()

    if (claimError) {
        logger.error({ paymentRequestId, error: claimError }, '[InterReconciler] Erro no lock atômico de payment_requests')
        throw claimError
    }

    if (!claimed) {
        return {
            paymentRequestId,
            status: 'PAID',
            reconciled: false,
            alreadyProcessed: true,
            interSituacao: interStatus,
        }
    }

    // 2. Encerra eventuais boletos antigos duplicados da mesma clínica que ficaram em PENDING
    try {
        await adminSupabase
            .from('payment_requests')
            .update({
                status: 'CANCELLED',
                updated_at: nowIso,
            })
            .eq('clinic_id', claimed.clinic_id)
            .eq('status', 'PENDING')
            .neq('id', claimed.id)
    } catch {
        // Non-blocking
    }

    // 3. Buscar estado atual da clínica para preservar dia de vencimento e regras de bloqueio definitivo
    const { data: currentClinic } = await adminSupabase
        .from('clinics')
        .select('id, name, email, owner_id, plan_type, subscription_due_date, addons, manual_unlock_only, block_type')
        .eq('id', claimed.clinic_id)
        .maybeSingle()

    const nextDueDateYmd = computeNextDueDateYmd(currentClinic?.subscription_due_date, now)
    const isTerminatedManualOnly = Boolean(
        currentClinic?.manual_unlock_only || currentClinic?.block_type === 'terminated'
    )

    const clinicUpdatePayload: Record<string, any> = {
        payment_confirmed: true,
        payment_confirmed_at: nowIso,
        payment_status: 'ACTIVE',
        last_payment_date: nowIso,
        subscription_due_date: nextDueDateYmd,
        addons: resetBillingBannerAddons(currentClinic?.addons, source),
        updated_at: nowIso,
    }

    // Nunca reativa automaticamente clínica sob encerramento definitivo manual (LGPD / Lockdown)
    if (!isTerminatedManualOnly) {
        clinicUpdatePayload.is_active = true
        clinicUpdatePayload.approval_status = 'active'
        clinicUpdatePayload.block_type = null
        clinicUpdatePayload.blocked_at = null
        clinicUpdatePayload.blocked_reason = null
        clinicUpdatePayload.scheduled_block_at = null
        clinicUpdatePayload.trial_ends_at = null
        const contractedPlan = String(claimed.plan_type || '').trim().toUpperCase()
        if (['BASICO', 'AVANCADO', 'PROFESSIONAL', 'ENTERPRISE'].includes(contractedPlan)) {
            clinicUpdatePayload.plan_type = contractedPlan
        }
        // TODO (próxima etapa): disparar envio automático do contrato digital de 12 meses para o e-mail da clínica recém-contratante.
    } else {
        logger.warn(
            { clinicId: claimed.clinic_id, paymentRequestId },
            '[InterReconciler] Pagamento registrado, mas clínica exige desbloqueio manual no Master Hub'
        )
    }

    const { data: updatedClinic, error: clinicUpdateError } = await adminSupabase
        .from('clinics')
        .update(clinicUpdatePayload)
        .eq('id', claimed.clinic_id)
        .select('id, name, email, plan_type')
        .maybeSingle()

    if (clinicUpdateError) {
        logger.error(
            { clinicId: claimed.clinic_id, paymentRequestId, error: clinicUpdateError },
            '[InterReconciler] Erro ao atualizar clínica após baixa'
        )
    }

    // 4. Limpar cache do layout e desligar banner em tempo real na tela da clínica
    await revalidateAndBroadcastClinicBanner(adminSupabase, claimed.clinic_id)

    // 5. Registrar em payment_logs (não bloqueante)
    const transactionId = String(claimed.mercadopago_preference_id || claimed.id)
    try {
        await adminSupabase.from('payment_logs').insert({
            clinic_id: claimed.clinic_id,
            payment_id: transactionId,
            payment_method: 'BOLETO',
            amount: Number(claimed.amount || 0),
            status: 'APPROVED',
            mercadopago_status: interStatus,
            raw_webhook_data: rawPayload || { source, interStatus, reconciled_at: nowIso },
            email_sent: false,
        })
    } catch (logErr: any) {
        logger.warn({ error: logErr?.message }, '[InterReconciler] Falha não bloqueante ao gravar payment_logs')
    }

    // 6. Enviar e-mail de confirmação para a clínica (não bloqueante)
    const clinicEmail = updatedClinic?.email || currentClinic?.email
    const clinicName = updatedClinic?.name || currentClinic?.name || 'Clínica'
    const planType = updatedClinic?.plan_type || currentClinic?.plan_type || claimed.plan_type || 'PROFESSIONAL'

    if (clinicEmail) {
        try {
            await sendPaymentConfirmationEmail({
                to: clinicEmail,
                clinicName,
                plan: planType,
                paymentMethod: 'BOLETO',
                amount: Number(claimed.amount || 0),
            })
            try {
                await adminSupabase
                    .from('payment_logs')
                    .update({ email_sent: true, email_sent_at: new Date().toISOString() })
                    .eq('payment_id', transactionId)
                    .eq('clinic_id', claimed.clinic_id)
            } catch {
                // Non-blocking
            }
        } catch (emailErr: any) {
            logger.warn({ error: emailErr?.message }, '[InterReconciler] E-mail de confirmação falhou (não bloqueante)')
        }
    }

    // 7. Notificar proprietário da plataforma CliniGo (não bloqueante)
    try {
        const { notifyOwnerPaymentReceived } = await import('@/lib/services/notifications/owner-payment-notification')
        const [y, m, d] = nextDueDateYmd.split('-')
        const amountReais = Number(claimed.amount || 0)
        const amountCents = Math.round(amountReais * 100)

        let adminName: string | undefined
        try {
            if (currentClinic?.owner_id) {
                const { data: ownerUser } = await adminSupabase
                    .from('users')
                    .select('full_name')
                    .eq('id', currentClinic.owner_id)
                    .maybeSingle()
                if (ownerUser?.full_name) {
                    adminName = String(ownerUser.full_name).trim() || undefined
                }
            }
            if (!adminName) {
                const { data: adminUser } = await adminSupabase
                    .from('users')
                    .select('full_name')
                    .eq('clinic_id', claimed.clinic_id)
                    .eq('role', 'CLINIC_ADMIN')
                    .limit(1)
                    .maybeSingle()
                if (adminUser?.full_name) {
                    adminName = String(adminUser.full_name).trim() || undefined
                }
            }
        } catch {
            // Non-blocking
        }

        await notifyOwnerPaymentReceived({
            clinicName,
            clinicId: claimed.clinic_id,
            adminEmail: clinicEmail || undefined,
            adminName,
            amount: amountCents,
            planType,
            paymentMethod: 'BOLETO',
            transactionId,
            dueDate: `${d}/${m}/${y}`,
        })
    } catch (ownerErr: any) {
        logger.warn({ error: ownerErr?.message }, '[InterReconciler] Notificação ao proprietário falhou (não bloqueante)')
    }

    logger.info(
        {
            clinicId: claimed.clinic_id,
            paymentRequestId: claimed.id,
            source,
            interStatus,
            nextDueDateYmd,
        },
        '[InterReconciler] Pagamento conciliado e banner de cobrança desligado automaticamente'
    )

    return {
        paymentRequestId: claimed.id,
        status: 'PAID',
        reconciled: true,
        nextDueDate: nextDueDateYmd,
        interSituacao: interStatus,
    }
}

/**
 * Consulta um único payment_request PENDING direto na API v3 do Banco Inter
 * e atualiza automaticamente o banco / banner conforme a situação real.
 */
export async function checkSinglePaymentRequestAgainstInter(params: {
    adminSupabase: any
    paymentRequest: {
        id: string
        clinic_id: string
        mercadopago_preference_id: string
        mercadopago_init_point?: string | null
    }
    source: string
}): Promise<ReconcileSingleResult> {
    const { adminSupabase, paymentRequest, source } = params
    const raw = await bancoInterService.getBoletoStatus(paymentRequest.mercadopago_preference_id)
    const details = extractInterDetails(raw)

    if (isInterStatusPaid(details.situacao)) {
        const confirmed = await confirmPaymentRequestAndDisableBanner({
            adminSupabase,
            paymentRequestId: paymentRequest.id,
            source,
            interStatus: details.situacao,
            rawPayload: raw,
        })
        return { ...confirmed, details }
    }

    if (isInterStatusClosedUnpaid(details.situacao)) {
        const nextStatus = isInterStatusExpired(details.situacao) ? 'EXPIRED' : 'CANCELLED'
        await adminSupabase
            .from('payment_requests')
            .update({
                status: nextStatus,
                updated_at: new Date().toISOString(),
            })
            .eq('id', paymentRequest.id)
            .eq('status', 'PENDING')

        return {
            paymentRequestId: paymentRequest.id,
            status: nextStatus,
            reconciled: false,
            interSituacao: details.situacao,
            details,
        }
    }

    // Ainda em aberto: aproveita para preencher linha digitável caso estivesse vazia
    if (details.linhaDigitavel && !paymentRequest.mercadopago_init_point) {
        try {
            await adminSupabase
                .from('payment_requests')
                .update({
                    mercadopago_init_point: details.linhaDigitavel,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', paymentRequest.id)
        } catch {
            // Non-blocking
        }
    }

    return {
        paymentRequestId: paymentRequest.id,
        status: 'PENDING',
        reconciled: false,
        interSituacao: details.situacao || 'EM_ABERTO',
        details,
    }
}

/**
 * Concilia em lote todos os boletos PENDING no Banco Inter (executado pelo pg_cron a cada 10 min).
 */
export async function reconcileAllPendingInterPayments(
    source: string = 'pg_cron_inter'
): Promise<ReconcileBatchSummary> {
    const adminSupabase = createServiceRoleClient() as any
    const summary: ReconcileBatchSummary = {
        checked: 0,
        paid_reconciled: 0,
        closed_unpaid: 0,
        still_pending: 0,
        errors: [],
    }

    const { data: pendingList, error } = await adminSupabase
        .from('payment_requests')
        .select('id, clinic_id, mercadopago_preference_id, mercadopago_init_point, created_at')
        .eq('status', 'PENDING')
        .not('mercadopago_preference_id', 'is', null)
        .order('created_at', { ascending: false })
        .limit(50)

    if (error) {
        logger.error({ error }, '[InterReconciler] Erro ao buscar payment_requests pendentes')
        throw error
    }

    if (!pendingList || pendingList.length === 0) {
        return summary
    }

    for (const pr of pendingList) {
        summary.checked += 1
        try {
            const res = await checkSinglePaymentRequestAgainstInter({
                adminSupabase,
                paymentRequest: pr,
                source,
            })

            if (res.status === 'PAID' && res.reconciled) {
                summary.paid_reconciled += 1
            } else if (res.status === 'EXPIRED' || res.status === 'CANCELLED') {
                summary.closed_unpaid += 1
            } else {
                summary.still_pending += 1
            }
        } catch (err: any) {
            const msg = err?.response?.data?.detail || err?.response?.data?.message || err?.message || 'Erro desconhecido'
            logger.warn(
                { paymentRequestId: pr.id, error: msg },
                '[InterReconciler] Erro ao consultar cobrança individual no Banco Inter'
            )
            summary.errors.push({ paymentRequestId: pr.id, message: msg })
        }
    }

    return summary
}
