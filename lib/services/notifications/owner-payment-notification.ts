import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { sendEmailMultiTenant } from '@/lib/services/email-multi-tenant'
import { logger } from '@/lib/logger'

export interface OwnerPaymentNotificationParams {
    clinicName: string
    clinicId?: string
    adminEmail?: string
    adminName?: string
    /** Valor em centavos (ex.: 44900 para R$ 449,00) */
    amount: number
    planType: string
    paymentMethod: 'BOLETO' | 'PIX' | 'CREDIT_CARD' | string
    transactionId: string
    dueDate?: string
}

/**
 * Formata valor em centavos para moeda BRL padronizada (ex.: 44900 -> "R$ 449,00").
 */
export function formatOwnerPaymentAmount(amountCents: number): string {
    if (!Number.isFinite(amountCents) || amountCents <= 0) {
        return 'Identificado no Gateway'
    }
    return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })
        .format(amountCents / 100)
        .replace(/\u00A0/g, ' ')
}

/**
 * Notifica o proprietário da plataforma CliniGo sobre recebimento e liquidação automática de pagamentos.
 * Dispara e-mail executivo via credenciais de sistema ('system') e grava registro na auditoria de notificações.
 */
export async function notifyOwnerPaymentReceived(params: OwnerPaymentNotificationParams): Promise<void> {
    const {
        clinicName,
        clinicId,
        adminEmail,
        adminName,
        amount,
        planType,
        paymentMethod,
        transactionId,
        dueDate
    } = params

    const ownerEmail = process.env.OWNER_NOTIFICATION_EMAIL || process.env.SMTP_FROM_EMAIL || 'contato@clinigo.app'
    const formattedAmount = formatOwnerPaymentAmount(amount)
    const formattedDate = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })

    logger.info({ clinicName, amount, paymentMethod, transactionId }, '[OWNER_NOTIF] Disparando alerta de pagamento ao proprietário')

    // 1. Enviar E-mail Executivo para o Dono via 'system'
    try {
        await sendEmailMultiTenant({
            clinicId: 'system',
            to: ownerEmail,
            subject: `[CliniGo Financeiro] Pagamento Recebido - ${clinicName} (${formattedAmount})`,
            html: `
                <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
                    <div style="background-color: #013727; padding: 24px; text-align: left;">
                        <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 600;">CliniGo Plataforma</h1>
                        <p style="color: #a7f3d0; margin: 4px 0 0 0; font-size: 13px;">Notificação Executiva de Recebimento de Assinatura</p>
                    </div>
                    <div style="padding: 24px;">
                        <h2 style="color: #0f172a; font-size: 16px; margin-top: 0;">Novo Pagamento Confirmado</h2>
                        <p style="color: #475569; font-size: 14px; line-height: 1.5;">
                            O sistema identificou automaticamente a liquidação de um pagamento referente à assinatura de uma clínica parceira.
                        </p>
                        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 16px; margin: 20px 0;">
                            <table style="width: 100%; border-collapse: collapse; font-size: 14px; color: #334155;">
                                <tr>
                                    <td style="padding: 6px 0; font-weight: 600;">Clínica:</td>
                                    <td style="padding: 6px 0; text-align: right; font-weight: 600; color: #013727;">${clinicName}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 6px 0; color: #64748b;">Gestor Responsável:</td>
                                    <td style="padding: 6px 0; text-align: right;">${adminName || 'Não informado'} (${adminEmail || 'N/A'})</td>
                                </tr>
                                <tr>
                                    <td style="padding: 6px 0; color: #64748b;">Plano:</td>
                                    <td style="padding: 6px 0; text-align: right; font-weight: 600;">${planType}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 6px 0; color: #64748b;">Método:</td>
                                    <td style="padding: 6px 0; text-align: right;">${paymentMethod}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 6px 0; color: #64748b;">Valor Liquidado:</td>
                                    <td style="padding: 6px 0; text-align: right; font-weight: 700; color: #059669;">${formattedAmount}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 6px 0; color: #64748b;">ID / Nosso Número:</td>
                                    <td style="padding: 6px 0; text-align: right; font-family: monospace;">${transactionId}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 6px 0; color: #64748b;">Data de Liquidação:</td>
                                    <td style="padding: 6px 0; text-align: right;">${formattedDate}</td>
                                </tr>
                                ${dueDate ? `
                                <tr>
                                    <td style="padding: 6px 0; color: #64748b;">Próximo Vencimento:</td>
                                    <td style="padding: 6px 0; text-align: right;">${dueDate}</td>
                                </tr>
                                ` : ''}
                            </table>
                        </div>
                        <p style="color: #64748b; font-size: 12px; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 16px;">
                            Este alerta foi gerado automaticamente pelo núcleo de faturamento do CliniGo.
                        </p>
                    </div>
                </div>
            `
        })
        logger.info({ ownerEmail }, '[OWNER_NOTIF] E-mail executivo entregue com sucesso para o proprietário')
    } catch (emailErr: any) {
        logger.warn({ error: emailErr.message }, '[OWNER_NOTIF] Falha ao enviar e-mail executivo ao proprietário (não-bloqueante)')
    }

    // 2. Gravar auditoria executiva em system_logs (notifications exige user_id NOT NULL e não possui status/recipient_email)
    try {
        const supabase = createServiceRoleClient()
        await (supabase as any).from('system_logs').insert({
            admin_email: ownerEmail,
            action_type: 'OWNER_PAYMENT_ALERT',
            action_category: 'BILLING',
            action_description: `Pagamento Recebido: ${clinicName} (${formattedAmount})`,
            target_clinic_id: clinicId || null,
            metadata: {
                clinic_name: clinicName,
                amount,
                formatted_amount: formattedAmount,
                plan_type: planType,
                payment_method: paymentMethod,
                transaction_id: transactionId,
                recipient_email: ownerEmail,
                sent_at: new Date().toISOString(),
            },
        })
    } catch (dbErr: any) {
        logger.warn({ error: dbErr.message }, '[OWNER_NOTIF] Falha ao registrar notificação no banco de dados')
    }
}

export interface OwnerSeatAddedNotificationParams {
    clinicId: string
    actorUserId: string
    quote: {
        plan: string
        active_seats: number
        seats_after: number
        delta_cents: number
        monthly_after_cents: number
        quote_id: string
    }
}

/**
 * Notifica o proprietário da plataforma CliniGo sobre expansão de assentos/licença adicional aceita por uma clínica.
 */
export async function notifyOwnerSeatAdded(params: OwnerSeatAddedNotificationParams): Promise<void> {
    const { clinicId, actorUserId, quote } = params
    const ownerEmail = process.env.OWNER_NOTIFICATION_EMAIL || process.env.SMTP_FROM_EMAIL || 'contato@clinigo.app'

    try {
        const supabase = createServiceRoleClient()
        const { data: clinic } = await (supabase.from('clinics') as any).select('name').eq('id', clinicId).single()
        const { data: actor } = await (supabase.from('users') as any).select('email, full_name').eq('id', actorUserId).single()

        const clinicName = clinic?.name || 'Clínica'
        const actorName = actor?.full_name || actor?.email || 'Administrador'
        const formattedDelta = `R$ ${(quote.delta_cents / 100).toFixed(2).replace('.', ',')}`
        const formattedTotal = `R$ ${(quote.monthly_after_cents / 100).toFixed(2).replace('.', ',')}`

        logger.info({ clinicName, quoteId: quote.quote_id }, '[OWNER_NOTIF] Disparando alerta de contratação de licença adicional ao proprietário')

        await sendEmailMultiTenant({
            clinicId: 'system',
            to: ownerEmail,
            subject: `[CliniGo Assentos] Licença Adicional Contratada - ${clinicName} (+${formattedDelta}/mês)`,
            html: `
                <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
                    <div style="background-color: #013727; padding: 24px; text-align: left;">
                        <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 600;">CliniGo Plataforma</h1>
                        <p style="color: #a7f3d0; margin: 4px 0 0 0; font-size: 13px;">Notificação Executiva de Expansão de Licença</p>
                    </div>
                    <div style="padding: 24px;">
                        <h2 style="color: #0f172a; font-size: 16px; margin-top: 0;">Nova Licença Adicional Contratada</h2>
                        <p style="color: #475569; font-size: 14px; line-height: 1.5;">
                            A clínica <strong>${clinicName}</strong> aceitou formalmente a inclusão de uma licença adicional de usuário.
                        </p>
                        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 16px; margin: 20px 0;">
                            <table style="width: 100%; border-collapse: collapse; font-size: 14px; color: #334155;">
                                <tr>
                                    <td style="padding: 6px 0; font-weight: 600;">Clínica:</td>
                                    <td style="padding: 6px 0; text-align: right;">${clinicName}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 6px 0; font-weight: 600;">Autorizado por:</td>
                                    <td style="padding: 6px 0; text-align: right;">${actorName}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 6px 0; font-weight: 600;">Plano:</td>
                                    <td style="padding: 6px 0; text-align: right;">${quote.plan}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 6px 0; font-weight: 600;">Assentos:</td>
                                    <td style="padding: 6px 0; text-align: right;">${quote.active_seats} &rarr; ${quote.seats_after}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 6px 0; font-weight: 600;">Adicional Mensal:</td>
                                    <td style="padding: 6px 0; text-align: right; color: #047857; font-weight: 600;">+${formattedDelta}/mês</td>
                                </tr>
                                <tr>
                                    <td style="padding: 6px 0; font-weight: 600;">Nova Mensalidade:</td>
                                    <td style="padding: 6px 0; text-align: right; font-weight: 600;">${formattedTotal}/mês</td>
                                </tr>
                            </table>
                        </div>
                    </div>
                </div>
            `
        })

        await (supabase as any).from('system_logs').insert({
            admin_email: ownerEmail,
            action_type: 'OWNER_SEAT_OVERAGE_ALERT',
            action_category: 'BILLING',
            action_description: `Licença Adicional: ${clinicName} (+${formattedDelta}/mês)`,
            target_clinic_id: clinicId,
            target_user_id: actorUserId,
            metadata: {
                clinic_name: clinicName,
                actor_name: actorName,
                plan: quote.plan,
                active_seats: quote.active_seats,
                seats_after: quote.seats_after,
                delta_cents: quote.delta_cents,
                monthly_after_cents: quote.monthly_after_cents,
                quote_id: quote.quote_id,
                recipient_email: ownerEmail,
                sent_at: new Date().toISOString(),
            },
        })
    } catch (err: any) {
        logger.warn({ error: err.message }, '[OWNER_NOTIF] Falha não-bloqueante ao notificar dono sobre expansão de assento')
    }
}

