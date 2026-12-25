import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
/**
 * DELETE /api/super-admin/clinics/[id]
 * Delete a clinic (SUPER_ADMIN only)
 * WARNING: This will cascade delete all related data
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { PLANS, type PlanType } from '@/lib/constants/plans'
import {
    type BillingBannerAudience,
    type BillingBannerMode,
    evaluateBillingBanner,
    getTodayBrtStr,
    normalizeDateStr,
    parseBillingBannerConfig,
    resetBillingBannerAddons,
} from '@/lib/utils/billing-banner'
import { revalidateAndBroadcastClinicBanner } from '@/lib/utils/billing-banner-server'
import {
    recordClinicIdentifiersInGuard,
    snapshotClinicIdentifiers,
} from '@/lib/auth/registration-guard'

interface RouteParams {
    params: Promise<{ id: string }>
}

export const GET = withAxiom(async (request: AxiomRequest) => {
    return NextResponse.json({ message: 'Route exists. Use DELETE to remove checking.' })
})

export const OPTIONS = withAxiom(async (request: AxiomRequest) => {
    return new NextResponse(null, {
        status: 200,
        headers: {
            'Allow': 'DELETE, GET, PATCH, OPTIONS',
            'Access-Control-Allow-Methods': 'DELETE, GET, PATCH, OPTIONS',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-user-id, x-user-role, x-clinic-id, x-plan-type'
        },
    })
})

/**
 * PATCH /api/super-admin/clinics/[id]
 * Activate a clinic plan manually (removes trial status)
 * SUPER_ADMIN only
 */
export const PATCH = withAxiom(async (request: AxiomRequest, { params }: RouteParams) => {
    try {
        const { id: clinicId } = await params
        const body = await request.json()
        const { action } = body

        // Check SUPER_ADMIN access
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()

        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const { data: userData } = await supabase
            .from('users')
            .select('role')
            .eq('id', user.id)
            .single()

        if (!userData || (userData as { role: string }).role !== 'SUPER_ADMIN') {
            return NextResponse.json({ error: 'Forbidden - Super Admin only' }, { status: 403 })
        }

        const serviceSupabase = createServiceRoleClient()

        if (action === 'toggle_faturamento_premium') {
            const { enabled } = body;
            if (typeof enabled !== 'boolean') {
                return NextResponse.json(
                    { error: 'Parâmetro enabled obrigatório e deve ser booleano' },
                    { status: 400 }
                );
            }

            const { setFaturamentoPremiumStatus } = await import('@/lib/tiss/feature-flag');
            const result = await setFaturamentoPremiumStatus(clinicId, enabled, user.id);

            if (!result.success) {
                return NextResponse.json({ error: result.error }, { status: 500 });
            }

            return NextResponse.json({
                success: true,
                data: { faturamento_premium: enabled },
                message: enabled
                    ? 'Faturamento TISS Premium ativado com sucesso.'
                    : 'Faturamento TISS Premium desativado com sucesso.',
            });
        }

        // ============================================
        // UPDATE BILLING BANNER (Super Admin Smart-Hub Toggle & Scheduler)
        // ============================================
        if (action === 'update_billing_banner') {
            const rawMode = String(body.mode || '').toLowerCase() as BillingBannerMode
            const rawAudience = String(body.audience || 'all').toLowerCase() as BillingBannerAudience
            const activeFrom = normalizeDateStr(body.active_from)

            if (rawMode !== 'off' && rawMode !== 'on' && rawMode !== 'scheduled') {
                return NextResponse.json(
                    { error: 'Modo inválido. Utilize off, on ou scheduled.' },
                    { status: 400 }
                )
            }

            if (rawMode === 'scheduled' && !activeFrom) {
                return NextResponse.json(
                    { error: 'Data de início (YYYY-MM-DD) é obrigatória no modo agendado.' },
                    { status: 400 }
                )
            }

            const normalizedAudience: BillingBannerAudience =
                rawAudience === 'admin_only' ? 'admin_only' : 'all'

            const { data: currentClinic, error: fetchErr } = await serviceSupabase
                .from('clinics')
                .select('name, addons, is_demo, approval_status, trial_ends_at, payment_confirmed, subscription_due_date')
                .eq('id', clinicId)
                .single()

            if (fetchErr || !currentClinic) {
                return NextResponse.json({ error: 'Clínica não encontrada' }, { status: 404 })
            }

            const currentAddons = ((currentClinic as any).addons as Record<string, any>) || {}
            const nextBannerConfig = {
                mode: rawMode,
                active_from: rawMode === 'scheduled' ? activeFrom : null,
                audience: normalizedAudience,
                updated_at: new Date().toISOString(),
                updated_by: user.id,
            }

            const nextAddons = {
                ...currentAddons,
                billing_banner: nextBannerConfig,
            }

            const todayStr = getTodayBrtStr()
            const shouldFlagPending =
                rawMode === 'on' || (rawMode === 'scheduled' && Boolean(activeFrom && activeFrom <= todayStr))

            const { error: updateErr } = await serviceSupabase
                .from('clinics')
                .update({
                    addons: nextAddons,
                    payment_confirmed: !shouldFlagPending,
                    updated_at: new Date().toISOString(),
                } as any)
                .eq('id', clinicId)

            if (updateErr) {
                return NextResponse.json({ error: updateErr.message }, { status: 500 })
            }

            await revalidateAndBroadcastClinicBanner(serviceSupabase, clinicId)

            try {
                await serviceSupabase.from('audit_logs').insert({
                    user_id: user.id,
                    action: 'BILLING_BANNER_UPDATED',
                    entity_type: 'clinics',
                    entity_id: clinicId,
                    severity: 'info',
                    metadata: {
                        clinic_name: (currentClinic as any).name,
                        billing_banner: nextBannerConfig,
                    },
                    created_at: new Date().toISOString(),
                })
            } catch {
                // Non-fatal audit log error
            }

            const evaluated = evaluateBillingBanner({
                isDemo: (currentClinic as any).is_demo,
                approvalStatus: (currentClinic as any).approval_status,
                trialEndsAt: (currentClinic as any).trial_ends_at,
                paymentConfirmed: !shouldFlagPending,
                subscriptionDueDate: (currentClinic as any).subscription_due_date,
                addons: nextAddons,
            })

            return NextResponse.json({
                success: true,
                message:
                    rawMode === 'off'
                        ? `Banner de cobrança desativado para "${(currentClinic as any).name}".`
                        : rawMode === 'scheduled'
                            ? `Banner de cobrança agendado a partir de ${activeFrom} para "${(currentClinic as any).name}".`
                            : `Banner de cobrança ativado para "${(currentClinic as any).name}".`,
                data: {
                    config: parseBillingBannerConfig(nextAddons),
                    evaluated,
                },
            })
        }

        // ============================================
        // UPDATE SEAT NEGOTIATION (Super Admin exclusive)
        // ============================================
        if (action === 'update_seat_negotiation') {
            const { seat_price_override_cents, seat_overage_waived, seat_billing_mode } = body

            const { data: currentClinic, error: fetchErr } = await serviceSupabase
                .from('clinics')
                .select('name, addons')
                .eq('id', clinicId)
                .single()

            if (fetchErr || !currentClinic) {
                return NextResponse.json({ error: 'Clínica não encontrada' }, { status: 404 })
            }

            const currentAddons = ((currentClinic as any).addons as Record<string, any>) || {}
            const nextAddons = { ...currentAddons }

            if (seat_price_override_cents !== undefined) {
                nextAddons.seat_price_override_cents =
                    seat_price_override_cents === null || seat_price_override_cents === ''
                        ? null
                        : Math.max(0, Math.round(Number(seat_price_override_cents)))
            }

            if (seat_overage_waived !== undefined) {
                nextAddons.seat_overage_waived = Boolean(seat_overage_waived)
            }

            if (seat_billing_mode !== undefined) {
                nextAddons.seat_billing_mode = String(seat_billing_mode).toLowerCase()
                nextAddons.seat_billing_mode_updated_at = new Date().toISOString()
                nextAddons.seat_billing_mode_updated_by = user.id
            }

            const updateData: Record<string, any> = { addons: nextAddons }

            const { error: updateErr } = await serviceSupabase
                .from('clinics')
                .update(updateData)
                .eq('id', clinicId)

            if (updateErr) {
                return NextResponse.json({ error: updateErr.message }, { status: 500 })
            }

            await serviceSupabase.from('audit_logs').insert({
                user_id: user.id,
                action: 'SEAT_NEGOTIATION_UPDATED',
                entity_type: 'clinics',
                entity_id: clinicId,
                severity: 'info',
                details: JSON.stringify({
                    clinic_name: (currentClinic as any).name,
                    updates: updateData,
                }),
                created_at: new Date().toISOString(),
            })

            return NextResponse.json({
                success: true,
                message: 'Configurações de licenciamento por assento atualizadas com sucesso.',
                data: updateData,
            })
        }

        if (action === 'activate_plan') {
            // Get current clinic data
            let clinicRes: any = await serviceSupabase
                .from('clinics')
                .select('name, approval_status, plan_type, manual_unlock_only')
                .eq('id', clinicId)
                .single()
            if (clinicRes?.error && !clinicRes?.data) {
                clinicRes = await serviceSupabase
                    .from('clinics')
                    .select('name, approval_status, plan_type')
                    .eq('id', clinicId)
                    .single()
            }
            const clinic = clinicRes?.data

            if (!clinic) {
                return NextResponse.json({ error: 'Clinic not found' }, { status: 404 })
            }

            if ((clinic as any).manual_unlock_only === true) {
                return NextResponse.json(
                    {
                        error: 'Esta clínica possui encerramento definitivo. Requer desbloqueio manual explícito (Novo Contrato).',
                        code: 'MANUAL_UNLOCK_REQUIRED',
                    },
                    { status: 403 }
                )
            }

            const planType = body.plan_type || (clinic as any).plan_type || 'BASICO'

            // Activate the clinic: remove trial, set active
            const { error: updateError } = await serviceSupabase
                .from('clinics')
                .update({
                    approval_status: 'active',
                    trial_ends_at: null,
                    is_active: true,
                    plan_type: planType,
                    plan_limits: PLANS[planType as PlanType]?.limits || PLANS.BASICO.limits,
                })
                .eq('id', clinicId)

            if (updateError) {
                console.error('[PATCH clinics/[id]] Update error:', updateError)
                return NextResponse.json({ error: 'Failed to activate clinic' }, { status: 500 })
            }

            // Audit log
            await serviceSupabase.from('audit_logs').insert({
                user_id: user.id,
                action: 'TRIAL_MANUALLY_ACTIVATED',
                entity_type: 'clinics',
                entity_id: clinicId,
                severity: 'info',
                metadata: {
                    clinic_name: (clinic as any).name,
                    previous_status: (clinic as any).approval_status,
                    new_status: 'active',
                    plan_type: planType,
                    activated_at: new Date().toISOString(),
                },
                created_at: new Date().toISOString(),
            })

            return NextResponse.json({
                success: true,
                message: `Clínica "${(clinic as any).name}" ativada com sucesso. Trial removido.`,
            })
        }

        // ============================================
        // BLOCK CLINIC (manual by super admin)
        // ============================================
        if (action === 'block_clinic') {
            const reason = body.reason || 'Bloqueio manual pelo administrador'

            const { data: clinic } = await serviceSupabase
                .from('clinics')
                .select('name, is_active')
                .eq('id', clinicId)
                .single()

            if (!clinic) {
                return NextResponse.json({ error: 'Clinic not found' }, { status: 404 })
            }

            if (!(clinic as any).is_active) {
                return NextResponse.json({ error: 'Clínica já está bloqueada' }, { status: 400 })
            }

            const { error: updateError } = await serviceSupabase
                .from('clinics')
                .update({
                    is_active: false,
                    blocked_at: new Date().toISOString(),
                    blocked_reason: reason,
                    blocked_by: user.id,
                    updated_at: new Date().toISOString(),
                } as any)
                .eq('id', clinicId)

            if (updateError) {
                console.error('[PATCH clinics/[id]] Block error:', updateError)
                return NextResponse.json({ error: 'Failed to block clinic' }, { status: 500 })
            }

            // Registrar identificadores como SUSPENDED na trava permanente de recadastro
            try {
                const snap = await snapshotClinicIdentifiers(serviceSupabase, clinicId)
                await recordClinicIdentifiersInGuard(serviceSupabase, {
                    clinicId,
                    status: 'SUSPENDED',
                    reason,
                    source: 'super_admin_block',
                    updatedBy: user.id,
                    emails: snap.emails,
                    document: snap.document,
                    phones: snap.phones,
                })
            } catch {
                // Não bloqueia resposta de bloqueio já aplicado
            }

            // Encerrar imediatamente todas as sessões ativas (active_sessions) de todos os usuários da clínica
            try {
                const { data: clinicUsers } = await serviceSupabase
                    .from('users')
                    .select('id')
                    .eq('clinic_id', clinicId)

                const clinicUserIds = (clinicUsers || []).map((u: any) => u.id)
                if (clinicUserIds.length > 0) {
                    await (serviceSupabase.from('active_sessions') as any)
                        .update({ is_active: false })
                        .in('user_id', clinicUserIds)
                        .eq('is_active', true)
                }
            } catch (sessErr) {
                console.warn('[PATCH clinics/[id]] Failed to invalidate active_sessions:', sessErr)
            }

            // Disparar broadcast em tempo real para expulsar abas/celulares abertos instantaneamente
            try {
                const channel = serviceSupabase.channel(`clinic-cache-update-${clinicId}`)
                channel.subscribe(async (status) => {
                    if (status === 'SUBSCRIBED') {
                        await channel.send({
                            type: 'broadcast',
                            event: 'clinic-blocked',
                            payload: { timestamp: Date.now(), reason }
                        })
                    }
                })
            } catch (bcErr) {
                console.warn('[PATCH clinics/[id]] Realtime block broadcast warning:', bcErr)
            }

            // Notify clinic
            await serviceSupabase.from('billing_notifications').insert({
                clinic_id: clinicId,
                type: 'ACCESS_BLOCKED',
                title: 'Acesso ao sistema bloqueado',
                message: `O acesso da sua clínica ao CliniGo foi suspenso. Motivo: ${reason}. Entre em contato para regularizar sua situação.`,
                priority: 'URGENT',
            } as any)

            // Audit log
            await serviceSupabase.from('audit_logs').insert({
                user_id: user.id,
                action: 'CLINIC_BLOCKED',
                entity_type: 'clinics',
                entity_id: clinicId,
                severity: 'warning',
                metadata: {
                    clinic_name: (clinic as any).name,
                    reason,
                    blocked_at: new Date().toISOString(),
                },
                created_at: new Date().toISOString(),
            })

            return NextResponse.json({
                success: true,
                message: `Clínica "${(clinic as any).name}" bloqueada com sucesso. Todas as sessões ativas foram encerradas.`,
            })
        }

        // ============================================
        // UPDATE DUE DATE (manual by super admin)
        // ============================================
        if (action === 'update_due_date') {
            const { due_date } = body
            if (!due_date || typeof due_date !== 'string') {
                return NextResponse.json({ error: 'Data de vencimento obrigatória (YYYY-MM-DD)' }, { status: 400 })
            }

            const { data: clinic } = await serviceSupabase
                .from('clinics')
                .select('name')
                .eq('id', clinicId)
                .single()

            if (!clinic) {
                return NextResponse.json({ error: 'Clinic not found' }, { status: 404 })
            }

            const { error: updateError } = await serviceSupabase
                .from('clinics')
                .update({
                    subscription_due_date: due_date,
                    updated_at: new Date().toISOString(),
                } as any)
                .eq('id', clinicId)

            if (updateError) {
                console.error('[PATCH clinics/[id]] Update Due Date error:', updateError)
                return NextResponse.json({ error: 'Falha ao atualizar vencimento' }, { status: 500 })
            }

            await serviceSupabase.from('audit_logs').insert({
                user_id: user.id,
                action: 'SUBSCRIPTION_DUE_DATE_UPDATED',
                entity_type: 'clinics',
                entity_id: clinicId,
                severity: 'info',
                metadata: {
                    clinic_name: (clinic as any).name,
                    new_due_date: due_date,
                    updated_at: new Date().toISOString(),
                },
                created_at: new Date().toISOString(),
            })

            return NextResponse.json({
                success: true,
                message: `Vencimento da clínica "${(clinic as any).name}" atualizado para ${due_date}.`,
            })
        }

        // ============================================
        // MARK PAID (manual by super admin)
        // ============================================
        if (action === 'mark_paid') {
            let clinicRes: any = await serviceSupabase
                .from('clinics')
                .select('name, is_active, subscription_due_date, addons, manual_unlock_only')
                .eq('id', clinicId)
                .single()
            if (clinicRes?.error && !clinicRes?.data) {
                clinicRes = await serviceSupabase
                    .from('clinics')
                    .select('name, is_active, subscription_due_date, addons')
                    .eq('id', clinicId)
                    .single()
            }
            const clinic = clinicRes?.data

            if (!clinic) {
                return NextResponse.json({ error: 'Clinic not found' }, { status: 404 })
            }

            if ((clinic as any).manual_unlock_only === true) {
                return NextResponse.json(
                    {
                        error: 'Clínica encerrada definitivamente (LGPD/Manual). Confirmação de pagamento não desbloqueia esta conta; utilize Desbloqueio Manual (Novo Contrato).',
                        code: 'MANUAL_UNLOCK_REQUIRED',
                    },
                    { status: 403 }
                )
            }

            const dueDateStr = (clinic as any).subscription_due_date;
            let newDueDateStr: string;

            if (dueDateStr && /^\d{4}-\d{2}-\d{2}/.test(dueDateStr)) {
                // Manter o dia fixo do vencimento da clínica (ex: dia 07)
                const [yearStr, monthStr, dayStr] = dueDateStr.slice(0, 10).split('-');
                let year = parseInt(yearStr, 10);
                let month = parseInt(monthStr, 10); // 1-12
                const day = parseInt(dayStr, 10);

                month += 1;
                if (month > 12) {
                    month = 1;
                    year += 1;
                }
                const maxDaysInMonth = new Date(year, month, 0).getDate();
                const safeDay = Math.min(day, maxDaysInMonth);
                newDueDateStr = `${year}-${String(month).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
            } else {
                const fallbackDate = new Date();
                fallbackDate.setMonth(fallbackDate.getMonth() + 1);
                newDueDateStr = fallbackDate.toISOString().split('T')[0];
            }

            const nextAddons = resetBillingBannerAddons((clinic as any).addons, user.id)

            const { error: updateError } = await serviceSupabase
                .from('clinics')
                .update({
                    payment_confirmed: true,
                    payment_confirmed_at: new Date().toISOString(),
                    payment_status: 'ACTIVE',
                    is_active: true,
                    approval_status: 'active',
                    last_payment_date: new Date().toISOString(),
                    subscription_due_date: newDueDateStr,
                    addons: nextAddons,
                    blocked_at: null,
                    blocked_reason: null,
                    blocked_by: null,
                    updated_at: new Date().toISOString()
                } as any)
                .eq('id', clinicId)

            if (updateError) {
                console.error('[PATCH clinics/[id]] Mark Paid error:', updateError)
                return NextResponse.json({ error: 'Failed to mark as paid' }, { status: 500 })
            }

            await revalidateAndBroadcastClinicBanner(serviceSupabase, clinicId)

            // Audit log
            await serviceSupabase.from('audit_logs').insert({
                user_id: user.id,
                action: 'MANUAL_PAYMENT_CONFIRMATION',
                entity_type: 'clinics',
                entity_id: clinicId,
                severity: 'info',
                metadata: {
                    clinic_name: (clinic as any).name,
                    new_due_date: newDueDateStr,
                    marked_at: new Date().toISOString(),
                },
                created_at: new Date().toISOString(),
            })

            // Fix for Issue: Ensure manual payments appear in the clinic's payment history
            try {
                await serviceSupabase.from('payment_logs').insert({
                    clinic_id: clinicId,
                    payment_id: `manual_${Date.now()}`,
                    payment_method: 'MANUAL',
                    amount: 0,
                    status: 'APPROVED',
                    mercadopago_status: 'approved',
                    raw_webhook_data: { source: 'super_admin_manual' },
                    email_sent: false,
                })
            } catch (logError) {
                request.log.error('super-admin/clinics/[id]', { error: logError instanceof Error ? logError.message : String(logError) })
                console.error('[PATCH clinics/[id]] Payment log error:', logError)
            }

            const [y, m, d] = newDueDateStr.split('-');
            const formattedDatePtBR = `${d}/${m}/${y}`;

            return NextResponse.json({
                success: true,
                message: `Pagamento da clínica "${(clinic as any).name}" confirmado. Renovada até ${formattedDatePtBR}.`,
            })
        }

        // ============================================
        // UNBLOCK CLINIC (manual by super admin)
        // ============================================
        if (action === 'unblock_clinic') {
            let clinicRes: any = await serviceSupabase
                .from('clinics')
                .select('name, is_active, manual_unlock_only')
                .eq('id', clinicId)
                .single()
            if (clinicRes?.error && !clinicRes?.data) {
                clinicRes = await serviceSupabase
                    .from('clinics')
                    .select('name, is_active')
                    .eq('id', clinicId)
                    .single()
            }
            const clinic = clinicRes?.data

            if (!clinic) {
                return NextResponse.json({ error: 'Clinic not found' }, { status: 404 })
            }

            if ((clinic as any).manual_unlock_only === true) {
                return NextResponse.json(
                    {
                        error: 'Esta clínica possui bloqueio definitivo (somente desbloqueio manual mediante novo contrato).',
                        code: 'MANUAL_UNLOCK_REQUIRED',
                    },
                    { status: 403 }
                )
            }

            if ((clinic as any).is_active) {
                return NextResponse.json({ error: 'Clínica já está ativa' }, { status: 400 })
            }

            const { error: updateError } = await serviceSupabase
                .from('clinics')
                .update({
                    is_active: true,
                    blocked_at: null,
                    blocked_reason: null,
                    blocked_by: null,
                    updated_at: new Date().toISOString(),
                } as any)
                .eq('id', clinicId)

            if (updateError) {
                console.error('[PATCH clinics/[id]] Unblock error:', updateError)
                return NextResponse.json({ error: 'Failed to unblock clinic' }, { status: 500 })
            }

            // Atualiza trava permanente para ACTIVE ao reativar clínica (mantém bloqueio contra novo trial)
            try {
                const snap = await snapshotClinicIdentifiers(serviceSupabase, clinicId)
                await recordClinicIdentifiersInGuard(serviceSupabase, {
                    clinicId,
                    status: 'ACTIVE',
                    reason: null,
                    source: 'super_admin_unblock',
                    updatedBy: user.id,
                    emails: snap.emails,
                    document: snap.document,
                    phones: snap.phones,
                })
            } catch {
                // Não bloqueia resposta de desbloqueio
            }

            // Notify clinic
            await serviceSupabase.from('billing_notifications').insert({
                clinic_id: clinicId,
                type: 'ACCESS_RESTORED',
                title: 'Acesso ao sistema restaurado',
                message: 'O acesso da sua clínica ao CliniGo foi restaurado. Obrigado por regularizar sua situação!',
                priority: 'HIGH',
            } as any)

            // Audit log
            await serviceSupabase.from('audit_logs').insert({
                user_id: user.id,
                action: 'CLINIC_UNBLOCKED',
                entity_type: 'clinics',
                entity_id: clinicId,
                severity: 'info',
                metadata: {
                    clinic_name: (clinic as any).name,
                    unblocked_at: new Date().toISOString(),
                },
                created_at: new Date().toISOString(),
            })

            return NextResponse.json({
                success: true,
                message: `Clínica "${(clinic as any).name}" desbloqueada com sucesso.`,
            })
        }

        // ============================================
        // SCHEDULE PERMANENT BLOCK (Super Admin exclusive)
        // ============================================
        if (action === 'schedule_permanent_block') {
            const scheduledBlockAt = String(body.scheduled_block_at || '').trim()
            const reason = String(body.reason || 'Encerramento definitivo da conta conforme solicitação e protocolo LGPD').trim()
            const noticeMessage = typeof body.notice_message === 'string' ? body.notice_message.trim() : null
            const blockType = String(body.block_type || 'TERMINATED_LGPD').toUpperCase()

            if (!scheduledBlockAt || Number.isNaN(new Date(scheduledBlockAt).getTime())) {
                return NextResponse.json({ error: 'Data/hora de bloqueio inválida (ISO 8601 obrigatório).' }, { status: 400 })
            }

            const { error: updateErr } = await serviceSupabase
                .from('clinics')
                .update({
                    scheduled_block_at: scheduledBlockAt,
                    block_type: blockType,
                    manual_unlock_only: true,
                    blocked_reason: reason,
                    blocked_by: user.id,
                    block_notice_message: noticeMessage,
                    updated_at: new Date().toISOString(),
                } as any)
                .eq('id', clinicId)

            if (updateErr) {
                return NextResponse.json({ error: updateErr.message }, { status: 500 })
            }

            try {
                const snap = await snapshotClinicIdentifiers(serviceSupabase, clinicId)
                await recordClinicIdentifiersInGuard(serviceSupabase, {
                    clinicId,
                    status: 'TERMINATED',
                    reason,
                    source: 'super_admin_schedule_permanent_block',
                    updatedBy: user.id,
                    emails: snap.emails,
                    document: snap.document,
                    phones: snap.phones,
                })
            } catch {
                // Não bloqueia resposta do agendamento
            }

            await revalidateAndBroadcastClinicBanner(serviceSupabase, clinicId)

            return NextResponse.json({
                success: true,
                message: 'Bloqueio definitivo agendado com sucesso.',
            })
        }

        // ============================================
        // MANUAL UNLOCK TERMINATED CLINIC (Super Admin ONLY — Novo Contrato)
        // ============================================
        if (action === 'manual_unlock_terminated') {
            if (body.confirm_new_contract !== true) {
                return NextResponse.json(
                    { error: 'Confirmação explícita de novo contrato (confirm_new_contract: true) obrigatória.' },
                    { status: 400 }
                )
            }

            const reason = String(body.reason || '').trim()
            if (reason.length < 5) {
                return NextResponse.json(
                    { error: 'Informe o motivo/referência do novo contrato para o desbloqueio manual.' },
                    { status: 400 }
                )
            }

            const { data: rpcResult, error: rpcErr } = await (serviceSupabase as any).rpc(
                'super_admin_manual_unlock_clinic',
                {
                    p_clinic_id: clinicId,
                    p_admin_user_id: user.id,
                    p_reason: reason,
                }
            )

            if (rpcErr) {
                console.error('[PATCH clinics/[id]] Manual unlock RPC error:', rpcErr)
                return NextResponse.json({ error: rpcErr.message || 'Falha no desbloqueio manual' }, { status: 500 })
            }

            try {
                const snap = await snapshotClinicIdentifiers(serviceSupabase, clinicId)
                await recordClinicIdentifiersInGuard(serviceSupabase, {
                    clinicId,
                    status: 'ACTIVE',
                    reason,
                    source: 'super_admin_manual_unlock',
                    updatedBy: user.id,
                    emails: snap.emails,
                    document: snap.document,
                    phones: snap.phones,
                })
            } catch {
                // Não bloqueia resposta do desbloqueio manual
            }

            await revalidateAndBroadcastClinicBanner(serviceSupabase, clinicId)

            return NextResponse.json({
                success: true,
                data: rpcResult,
                message: 'Clínica desbloqueada manualmente pelo Super Admin (novo contrato registrado).',
            })
        }

        return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
    } catch (error) {
        request.log.error('super-admin/clinics/[id]', { error: error instanceof Error ? error.message : String(error) })
        console.error('[PATCH clinics/[id]] Error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
})

export const DELETE = withAxiom(async (request: AxiomRequest, { params }: RouteParams) => {
    console.log('[DELETE /api/super-admin/clinics/[id]] HIT')
    try {
        const { id: clinicId } = await params
        console.log('[DELETE /api/super-admin/clinics/[id]] clinicId:', clinicId)

        // Check SUPER_ADMIN access
        const supabase = await createClient()
        const {
            data: { user },
        } = await supabase.auth.getUser()

        if (!user) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            )
        }

        const { data: userData } = await supabase
            .from('users')
            .select('role')
            .eq('id', user.id)
            .single()

        if (!userData || (userData as { role: string }).role !== 'SUPER_ADMIN') {
            return NextResponse.json(
                { error: 'Forbidden - Super Admin only' },
                { status: 403 }
            )
        }

        // Get clinic name for audit log
        const { data: clinic } = await supabase
            .from('clinics')
            .select('name')
            .eq('id', clinicId)
            .single()

        const clinicData = clinic as { name: string } | null
        if (!clinicData) {
            return NextResponse.json(
                { error: 'Clinic not found' },
                { status: 404 }
            )
        }

        // Use service role client to delete (bypasses RLS)  
        const serviceSupabase = createServiceRoleClient()

        // STEP 0: Preservar hashes SHA-256 dos identificadores ANTES da exclusão física
        // para impedir recadastro automático com o mesmo e-mail, CPF/CNPJ ou telefone
        try {
            const snap = await snapshotClinicIdentifiers(serviceSupabase, clinicId)
            await recordClinicIdentifiersInGuard(serviceSupabase, {
                clinicId,
                status: 'DELETED',
                reason: 'Clínica excluída pelo Super Admin',
                source: 'super_admin_delete',
                updatedBy: user.id,
                emails: snap.emails,
                document: snap.document,
                phones: snap.phones,
            })
        } catch (guardErr) {
            console.error('[DELETE clinics/[id]] Erro ao gravar trava anti-recadastro:', guardErr)
        }

        // STEP 1: Get all user IDs from this clinic
        const { data: clinicUsers, error: usersError } = await serviceSupabase
            .from('users')
            .select('id')
            .eq('clinic_id', clinicId)

        if (usersError) {
            console.error('Error fetching clinic users:', usersError)
        }

        // STEP 2: Delete users from auth.users (using Admin API)
        // Os hashes permanecem em account_registration_guard com status DELETED
        if (clinicUsers && clinicUsers.length > 0) {
            for (const clinicUser of clinicUsers) {
                try {
                    // Delete from auth.users using the service role client
                    const { error: authDeleteError } = await serviceSupabase.auth.admin.deleteUser(
                        clinicUser.id
                    )

                    if (authDeleteError) {
                        console.error(`Failed to delete auth user ${clinicUser.id}:`, authDeleteError)
                    }
                } catch (err) {
                    request.log.error('super-admin/clinics/[id]', { error: err instanceof Error ? err.message : String(err) })
                    console.error(`Error deleting auth user ${clinicUser.id}:`, err)
                }
            }
        }

        // STEP 2.5: Pré-deletar registros filhos em ordem para evitar statement timeout (57014) no Postgres
        const childTables = [
            'task_projects',
            'scheduled_billings',
            'crm_pipelines',
            'campaigns',
            'prescriptions',
            'medical_records',
            'schedules',
            'appointments',
            'clinic_bulletins',
            'patients',
            'doctors',
            'audit_logs',
            'notifications',
            'users'
        ]

        // system_logs usa target_clinic_id (FK ON DELETE SET NULL): desvincula preservando a trilha do Super Admin
        try {
            await serviceSupabase.from('system_logs').update({ target_clinic_id: null }).eq('target_clinic_id', clinicId)
        } catch {
            // Não-bloqueante
        }

        for (const table of childTables) {
            try {
                await serviceSupabase.from(table).delete().eq('clinic_id', clinicId)
            } catch (err) {
                request.log.error('super-admin/clinics/[id]', { error: err instanceof Error ? err.message : String(err) })
                // Silencioso caso a tabela não possua a coluna ou esteja vazia
            }
        }

        // STEP 3: Delete clinic (CASCADE will handle related records in public schema)
        const { error: deleteError } = await serviceSupabase
            .from('clinics')
            .delete()
            .eq('id', clinicId)

        if (deleteError) {
            console.error('Error deleting clinic:', deleteError)
            return NextResponse.json(
                { error: 'Failed to delete clinic' },
                { status: 500 }
            )
        }

        // Log deletion in audit_logs
        await serviceSupabase.from('audit_logs').insert({
            user_id: user.id,
            action: 'CLINIC_DELETED',
            entity_type: 'clinics',
            entity_id: clinicId,
            severity: 'critical',
            metadata: {
                clinic_name: clinicData.name,
                deleted_at: new Date().toISOString(),
            },
            created_at: new Date().toISOString(),
        })

        return NextResponse.json({
            success: true,
            message: `Clínica "${clinicData.name}" deletada com sucesso`,
        })
    } catch (error) {
        request.log.error('super-admin/clinics/[id]', { error: error instanceof Error ? error.message : String(error) })
        console.error('Error deleting clinic:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
