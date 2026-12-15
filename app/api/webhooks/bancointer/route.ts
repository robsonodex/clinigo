import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'

/**
 * POST /api/webhooks/bancointer
 * Processes Banco Inter webhook notifications
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { logger } from '@/lib/logger'
import { sendPaymentConfirmationEmail } from '@/lib/services/email-payment'
import { resetBillingBannerAddons } from '@/lib/utils/billing-banner'
import { revalidateAndBroadcastClinicBanner } from '@/lib/utils/billing-banner-server'
import {
    confirmPaymentRequestAndDisableBanner,
    extractInterDetails,
    isInterStatusClosedUnpaid,
    isInterStatusExpired,
    isInterStatusPaid,
} from '@/lib/services/inter-payment-reconciler'
import { bancoInterService } from '@/lib/services/bancointer'

export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        const body = await request.json()
        logger.info({ body }, 'Banco Inter Webhook Received')

        // Inter sends array of notifications usually
        const notifications = Array.isArray(body) ? body : [body]

        const supabase = createServiceRoleClient()

        for (const notification of notifications) {
            // Check if it's a Boleto payment notification
            // Structure: { nossoNumero: '...', seuNumero: '...', dataHoraSituacao: '...', situacao: 'PAGO' }

            const primaryIdentifier = notification.codigoSolicitacao || notification.nossoNumero
            const cobrancaIds = Array.from(
                new Set([notification.codigoSolicitacao, notification.nossoNumero].filter(Boolean).map(String))
            )

            if (primaryIdentifier && notification.situacao) {
                const nossoNumero = String(primaryIdentifier)
                const seuNumero = notification.seuNumero

                // SEGURANÇA CRÍTICA: nunca confiar cegamente no payload JSON do webhook sem reconsultar o status real na API v3 do Banco Inter
                let verifiedStatus = ''
                try {
                    const verifiedRaw = await bancoInterService.getBoletoStatus(nossoNumero)
                    const verifiedDetails = extractInterDetails(verifiedRaw)
                    verifiedStatus = verifiedDetails.situacao
                } catch (verifyErr) {
                    logger.warn({ nossoNumero, error: verifyErr instanceof Error ? verifyErr.message : String(verifyErr) }, 'Banco Inter webhook verification failed — ignoring unverified notification')
                    continue
                }

                if (!verifiedStatus) {
                    logger.warn({ nossoNumero }, 'Banco Inter API returned empty status — ignoring notification')
                    continue
                }

                const status = verifiedStatus // Status verificado diretamente na API v3 do Banco Inter
                logger.info({ nossoNumero, cobrancaIds, status, seuNumero }, 'Processing verified Banco Inter payment notification')

                if (isInterStatusClosedUnpaid(status) && cobrancaIds.length > 0) {
                    const closedStatus = isInterStatusExpired(status) ? 'EXPIRED' : 'CANCELLED'
                    await supabase
                        .from('payment_requests')
                        .update({ status: closedStatus, updated_at: new Date().toISOString() } as any)
                        .in('mercadopago_preference_id', cobrancaIds)
                        .eq('status', 'PENDING')
                    continue
                }

                if (isInterStatusPaid(status)) {
                    // ============================================
                    // STRATEGY 0: Find via registration_pending (new registrations)
                    // pre-register stores nossoNumero in boleto_nosso_numero
                    // ============================================
                    const { data: pendingReg } = await supabase
                        .from('registration_pending')
                        .select('*')
                        .eq('boleto_nosso_numero', nossoNumero)
                        .eq('status', 'PENDING')
                        .order('created_at', { ascending: false })
                        .limit(1)
                        .maybeSingle() as any

                    if (pendingReg) {
                        logger.info({ email: pendingReg.email, clinic: pendingReg.clinic_name }, 'Found registration_pending for boleto - creating clinic')

                        try {
                            // 1. Create Auth user in Supabase
                            const { data: authData, error: authError } = await supabase.auth.admin.createUser({
                                email: pendingReg.email,
                                password: pendingReg.password_hash,
                                email_confirm: true,
                                user_metadata: {
                                    full_name: pendingReg.full_name,
                                    role: 'CLINIC_ADMIN',
                                },
                            })

                            if (authError) {
                                logger.error({ error: authError }, 'Failed to create auth user for registration')
                                // Mark as error and skip
                                await supabase
                                    .from('registration_pending')
                                    .update({ status: 'ERROR', processed_at: new Date().toISOString() } as any)
                                    .eq('id', pendingReg.id)
                                continue
                            }

                            const authUserId = authData.user.id

                            // 2. Create Clinic
                            const newDueDate = new Date()
                            newDueDate.setDate(newDueDate.getDate() + 30)

                            const { data: newClinic, error: clinicError } = await (supabase
                                .from('clinics')
                                .insert({
                                    name: pendingReg.clinic_name,
                                    slug: pendingReg.clinic_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
                                    email: pendingReg.email,
                                    cnpj: pendingReg.cnpj || null,
                                    phone: pendingReg.phone || null,
                                    address: pendingReg.address || {},
                                    plan_type: pendingReg.plan_type,
                                    owner_id: authUserId,
                                    payment_confirmed: true,
                                    payment_confirmed_at: new Date().toISOString(),
                                    payment_status: 'ACTIVE',
                                    is_active: true,
                                    approval_status: 'active',
                                    last_payment_date: new Date().toISOString(),
                                    subscription_due_date: newDueDate.toISOString(),
                                } as any) as any)
                                .select('id, name, slug')
                                .single()

                            if (clinicError) {
                                logger.error({ error: clinicError }, 'Failed to create clinic for registration')
                                await supabase
                                    .from('registration_pending')
                                    .update({ status: 'ERROR', processed_at: new Date().toISOString() } as any)
                                    .eq('id', pendingReg.id)
                                continue
                            }

                            // 3. Create User Profile linked to clinic
                            await (supabase.from('users').insert({
                                id: authUserId,
                                email: pendingReg.email,
                                full_name: pendingReg.full_name,
                                role: 'CLINIC_ADMIN',
                                clinic_id: newClinic.id,
                            } as any) as any)

                            // 4. Handle referral code if present
                            if (pendingReg.referral_code) {
                                const { data: partner } = await supabase
                                    .from('partners')
                                    .select('id')
                                    .eq('referral_code', pendingReg.referral_code.toUpperCase())
                                    .eq('is_active', true)
                                    .maybeSingle() as any

                                if (partner) {
                                    try {
                                        await (supabase.from('partner_referrals').insert({
                                            partner_id: partner.id,
                                            clinic_id: newClinic.id,
                                            status: 'CONVERTED',
                                            converted_at: new Date().toISOString(),
                                        } as any) as any)
                                    } catch (e: any) {
        request.log.error('webhooks/bancointer', { error: e instanceof Error ? e.message : String(e) })
                                        logger.warn({ error: e.message }, 'partner_referrals insert failed (non-blocking)')
                                    }
                                }
                            }

                            // 5. Mark registration as processed
                            await supabase
                                .from('registration_pending')
                                .update({
                                    status: 'PROCESSED',
                                    processed_at: new Date().toISOString(),
                                } as any)
                                .eq('id', pendingReg.id)

                            // 6. Log payment
                            try {
                                await (supabase.from('payment_logs').insert({
                                    clinic_id: newClinic.id,
                                    payment_id: nossoNumero,
                                    payment_method: 'BOLETO',
                                    amount: 0,
                                    status: 'APPROVED',
                                    mercadopago_status: status,
                                    raw_webhook_data: notification,
                                } as any) as any)
                            } catch (e: any) {
        request.log.error('webhooks/bancointer', { error: e instanceof Error ? e.message : String(e) })
                                logger.warn({ error: e.message }, 'payment_logs insert failed (non-blocking)')
                            }

                            // 7. Send welcome email
                            try {
                                const { sendEmailMultiTenant } = await import('@/lib/services/email-multi-tenant')
                                const loginUrl = 'https://clinigo.app/clinica'

                                await sendEmailMultiTenant({
                                    clinicId: newClinic.id,
                                    to: pendingReg.email,
                                    subject: '🎉 Bem-vindo ao CliniGo! Sua clínica foi ativada',
                                    html: `
                                        <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 40px 20px;">
                                            <h1 style="color: #059669;">Bem-vindo ao CliniGo!</h1>
                                            <p>Olá <strong>${pendingReg.full_name}</strong>,</p>
                                            <p>Seu pagamento foi confirmado e sua clínica <strong>${newClinic.name}</strong> já está ativa!</p>
                                            <p><strong>Seus dados de acesso:</strong></p>
                                            <ul>
                                                <li>Email: <strong>${pendingReg.email}</strong></li>
                                                <li>Senha: a mesma definida no cadastro</li>
                                            </ul>
                                            <p><a href="${loginUrl}" style="display:inline-block;padding:12px 24px;background:#059669;color:#fff;border-radius:8px;text-decoration:none;font-weight:bold;">Acessar minha clínica</a></p>
                                        </div>
                                    `,
                                })
                            } catch (emailError) {
        request.log.error('webhooks/bancointer', { error: emailError instanceof Error ? emailError.message : String(emailError) })
                                logger.warn({ error: emailError }, 'Welcome email failed (non-blocking)')
                            }

                            // 8. Notificar proprietário da plataforma CliniGo
                            try {
                                const { notifyOwnerPaymentReceived } = await import('@/lib/services/notifications/owner-payment-notification')
                                await notifyOwnerPaymentReceived({
                                    clinicName: newClinic.name,
                                    clinicId: newClinic.id,
                                    adminEmail: pendingReg.email,
                                    adminName: pendingReg.full_name,
                                    amount: 0,
                                    planType: pendingReg.plan_type,
                                    paymentMethod: 'BOLETO',
                                    transactionId: nossoNumero,
                                    dueDate: newDueDate.toLocaleDateString('pt-BR'),
                                })
                            } catch (ownerNotifErr: any) {
        request.log.error('webhooks/bancointer', { error: ownerNotifErr instanceof Error ? ownerNotifErr.message : String(ownerNotifErr) })
                                logger.warn({ error: ownerNotifErr.message }, 'Owner notification failed (non-blocking)')
                            }

                            logger.info({
                                clinicId: newClinic.id,
                                clinicName: newClinic.name,
                                email: pendingReg.email,
                                plan: pendingReg.plan_type,
                            }, 'New clinic registered via boleto payment')
                            continue

                        } catch (regError) {
        request.log.error('webhooks/bancointer', { error: regError instanceof Error ? regError.message : String(regError) })
                            logger.error({ error: regError }, 'Error processing registration_pending')
                            await supabase
                                .from('registration_pending')
                                .update({ status: 'ERROR', processed_at: new Date().toISOString() } as any)
                                .eq('id', pendingReg.id)
                            continue
                        }
                    }

                    // ============================================
                    // STRATEGY 1: Find via payment_requests (primary)
                    // generate-payment stores codigoSolicitacao in mercadopago_preference_id
                    // ============================================
                    const { data: paymentRequest } = await supabase
                        .from('payment_requests')
                        .select('id, clinic_id, plan_type, amount')
                        .in('mercadopago_preference_id', cobrancaIds)
                        .eq('status', 'PENDING')
                        .order('created_at', { ascending: false })
                        .limit(1)
                        .maybeSingle() as any

                    if (paymentRequest) {
                        await confirmPaymentRequestAndDisableBanner({
                            adminSupabase: supabase,
                            paymentRequestId: paymentRequest.id,
                            source: 'webhook_bancointer',
                            interStatus: status,
                            rawPayload: notification,
                        })
                        continue
                    }

                    // ============================================
                    // STRATEGY 2: Find via subscriptions (legacy)
                    // ============================================
                    const { data: subscription } = await supabase
                        .from('subscriptions')
                        .select('id, clinic_id, plan_type, billing_cycle')
                        .eq('id', seuNumero)
                        .single() as any

                    if (subscription) {
                        logger.info({ subscriptionId: subscription.id }, 'Found subscription (legacy path)')

                        // Buscar a data de vencimento atual para preservar o dia fixo
                        const { data: currentClinicLegacy } = await supabase
                            .from('clinics')
                            .select('subscription_due_date, addons')
                            .eq('id', subscription.clinic_id)
                            .single() as any

                        const nowLegacy = new Date()
                        const currentDueLegacy = currentClinicLegacy?.subscription_due_date
                            ? new Date(currentClinicLegacy.subscription_due_date)
                            : nowLegacy
                        const baseDateLegacy = currentDueLegacy > nowLegacy ? new Date(currentDueLegacy) : new Date(nowLegacy)

                        const periodEnd = subscription.billing_cycle === 'MONTHLY'
                            ? (() => { const d = new Date(baseDateLegacy); d.setMonth(d.getMonth() + 1); return d })()
                            : (() => { const d = new Date(baseDateLegacy); d.setFullYear(d.getFullYear() + 1); return d })()

                        // Update subscription
                        await supabase
                            .from('subscriptions')
                            .update({
                                status: 'ACTIVE',
                                mp_payment_id: nossoNumero,
                                current_period_start: new Date().toISOString(),
                                current_period_end: periodEnd.toISOString(),
                                updated_at: new Date().toISOString(),
                            } as any)
                            .eq('id', seuNumero)

                        // Update clinic: set payment_confirmed + activate + reset banner
                        const { data: clinic } = await supabase
                            .from('clinics')
                            .update({
                                plan_type: subscription.plan_type,
                                payment_confirmed: true,
                                payment_confirmed_at: new Date().toISOString(),
                                payment_status: 'ACTIVE',
                                is_active: true,
                                approval_status: 'active',
                                last_payment_date: new Date().toISOString(),
                                subscription_due_date: periodEnd.toISOString(),
                                addons: resetBillingBannerAddons(currentClinicLegacy?.addons, 'webhook_bancointer'),
                                updated_at: new Date().toISOString(),
                            } as any)
                            .eq('id', subscription.clinic_id)
                            .select('id, name, email, plan_type')
                            .single()

                        await revalidateAndBroadcastClinicBanner(supabase, subscription.clinic_id)

                        // Send confirmation email
                        if (clinic?.email) {
                            try {
                                await sendPaymentConfirmationEmail({
                                    to: clinic.email,
                                    clinicName: clinic.name,
                                    plan: clinic.plan_type || subscription.plan_type,
                                    paymentMethod: 'BOLETO',
                                    amount: 0,
                                })
                            } catch (emailError) {
        request.log.error('webhooks/bancointer', { error: emailError instanceof Error ? emailError.message : String(emailError) })
                                logger.warn({ error: emailError }, 'Email send failed (non-blocking)')
                            }
                        }

                        // Notificar proprietário da plataforma CliniGo
                        try {
                            const { notifyOwnerPaymentReceived } = await import('@/lib/services/notifications/owner-payment-notification')
                            await notifyOwnerPaymentReceived({
                                clinicName: clinic?.name || 'Clínica',
                                clinicId: subscription.clinic_id,
                                adminEmail: clinic?.email,
                                amount: 0,
                                planType: clinic?.plan_type || subscription.plan_type,
                                paymentMethod: 'BOLETO',
                                transactionId: nossoNumero,
                                dueDate: periodEnd.toLocaleDateString('pt-BR'),
                            })
                        } catch (ownerNotifErr: any) {
        request.log.error('webhooks/bancointer', { error: ownerNotifErr instanceof Error ? ownerNotifErr.message : String(ownerNotifErr) })
                            logger.warn({ error: ownerNotifErr.message }, 'Owner notification failed (non-blocking)')
                        }

                        logger.info({
                            clinicId: subscription.clinic_id,
                            plan: subscription.plan_type,
                            paymentConfirmed: true,
                        }, 'Subscription Activated via Inter (legacy path)')
                        continue
                    }

                    // Neither found
                    logger.warn({ nossoNumero, seuNumero }, 'No payment_request or subscription found for boleto payment')
                }
            }
        }

        return NextResponse.json({ received: true })

    } catch (error) {
        request.log.error('webhooks/bancointer', { error: error instanceof Error ? error.message : String(error) })
        logger.error({ error }, 'Banco Inter Webhook Error')
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
    }
})
