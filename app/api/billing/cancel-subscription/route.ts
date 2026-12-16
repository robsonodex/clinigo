import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { resolveClinicId } from '@/lib/utils/resolve-clinic-id'

export const dynamic = 'force-dynamic'

const ALLOWED_ROLES = new Set(['CLINIC_ADMIN', 'SUPER_ADMIN'])

const CancelSubscriptionSchema = z.object({
    reason: z.string().trim().max(500, 'O motivo deve ter no máximo 500 caracteres.').optional(),
})

function formatDateBr(iso: string | null | undefined): string | null {
    if (!iso) return null
    const parsed = new Date(iso)
    if (Number.isNaN(parsed.getTime())) return null
    return new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    }).format(parsed)
}

export async function POST(request: Request) {
    try {
        const supabase = await createClient()
        const {
            data: { user },
            error: authError,
        } = await supabase.auth.getUser()

        if (authError || !user) {
            return NextResponse.json(
                { success: false, error: 'Sessão expirada. Faça login novamente.' },
                { status: 401 }
            )
        }

        const { data: userRow } = (await supabase
            .from('users')
            .select('clinic_id, role, full_name, email')
            .eq('id', user.id)
            .maybeSingle()) as {
            data: {
                clinic_id: string | null
                role: string | null
                full_name: string | null
                email: string | null
            } | null
        }

        const role = (userRow?.role || '').toUpperCase()
        if (!ALLOWED_ROLES.has(role)) {
            return NextResponse.json(
                {
                    success: false,
                    error: 'Apenas o Administrador da Clínica pode cancelar a assinatura.',
                },
                { status: 403 }
            )
        }

        const { clinicId, isImpersonating } = await resolveClinicId({
            profileClinicId: userRow?.clinic_id,
            profileRole: role,
        })

        if (!clinicId) {
            return NextResponse.json(
                { success: false, error: 'Clínica não identificada para esta operação.' },
                { status: 403 }
            )
        }

        let rawBody: unknown = {}
        try {
            const text = await request.text()
            if (text.trim().length > 0) {
                rawBody = JSON.parse(text)
            }
        } catch {
            return NextResponse.json(
                { success: false, error: 'Formato de solicitação inválido.' },
                { status: 400 }
            )
        }

        const parsed = CancelSubscriptionSchema.safeParse(rawBody)
        if (!parsed.success) {
            return NextResponse.json(
                {
                    success: false,
                    error: parsed.error.issues[0]?.message || 'Dados de cancelamento inválidos.',
                },
                { status: 400 }
            )
        }

        const cleanReason = parsed.data.reason || null
        const serviceClient = createServiceRoleClient() as any

        const { data: clinic, error: fetchError } = await serviceClient
            .from('clinics')
            .select(
                'id, name, approval_status, is_active, subscription_status, cancelled_at, trial_ends_at, subscription_ends_at, subscription_due_date, plan_type'
            )
            .eq('id', clinicId)
            .maybeSingle()

        if (fetchError || !clinic) {
            return NextResponse.json(
                { success: false, error: 'Clínica não encontrada.' },
                { status: 404 }
            )
        }

        const isTrial = clinic.approval_status === 'trial'
        const accessUntilIso = isTrial
            ? clinic.trial_ends_at
            : clinic.subscription_ends_at || clinic.subscription_due_date || null
        const accessUntilBr = formatDateBr(accessUntilIso)

        if (clinic.subscription_status === 'cancelled') {
            return NextResponse.json({
                success: true,
                already_cancelled: true,
                data: {
                    subscription_status: 'cancelled',
                    cancelled_at: clinic.cancelled_at,
                    is_trial: isTrial,
                    access_until: accessUntilIso,
                },
                message: isTrial
                    ? accessUntilBr
                        ? `Seu período de teste já está cancelado. Nenhuma cobrança será gerada e o acesso permanece liberado até ${accessUntilBr}.`
                        : 'Seu período de teste já está cancelado e nenhuma cobrança será gerada.'
                    : accessUntilBr
                      ? `Sua assinatura já está cancelada. O acesso continua ativo até ${accessUntilBr}.`
                      : 'Sua assinatura já está cancelada.',
            })
        }

        const nowIso = new Date().toISOString()

        const { error: updateError } = await serviceClient
            .from('clinics')
            .update({
                subscription_status: 'cancelled',
                cancelled_at: nowIso,
                cancellation_reason: cleanReason,
                updated_at: nowIso,
            })
            .eq('id', clinicId)

        if (updateError) {
            console.error('[BILLING-CANCEL] Falha ao atualizar clínica:', {
                clinicId,
                code: updateError.code,
            })
            return NextResponse.json(
                {
                    success: false,
                    error: 'Não foi possível registrar o cancelamento no momento. Tente novamente em instantes.',
                },
                { status: 500 }
            )
        }

        const clientIp =
            request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
            request.headers.get('x-real-ip') ||
            null
        const userAgent = request.headers.get('user-agent')?.slice(0, 300) || null

        try {
            await serviceClient.from('audit_logs').insert({
                clinic_id: clinicId,
                user_id: user.id,
                user_name: userRow?.full_name || 'Administrador',
                user_email: userRow?.email || user.email || null,
                user_role: role,
                action: 'SUBSCRIPTION_CANCELLED',
                entity_type: 'clinic',
                entity_id: clinicId,
                ip_address: clientIp,
                user_agent: userAgent,
                severity: 'info',
                old_values: {
                    subscription_status: clinic.subscription_status || null,
                    approval_status: clinic.approval_status || null,
                },
                new_values: {
                    subscription_status: 'cancelled',
                    cancelled_at: nowIso,
                    cancellation_reason: cleanReason,
                },
                details: {
                    is_trial: isTrial,
                    plan_type: clinic.plan_type || null,
                    access_until: accessUntilIso,
                    impersonated: isImpersonating,
                },
            })
        } catch (auditErr) {
            console.error('[BILLING-CANCEL] Falha não-bloqueante ao gravar audit_logs:', auditErr)
        }

        const message = isTrial
            ? accessUntilBr
                ? `Período de teste cancelado com sucesso. Nenhuma cobrança será gerada e seu acesso segue liberado até ${accessUntilBr}.`
                : 'Período de teste cancelado com sucesso. Nenhuma cobrança será gerada.'
            : accessUntilBr
              ? `Assinatura cancelada com sucesso. Seu acesso continua ativo até ${accessUntilBr}, sem novas cobranças.`
              : 'Assinatura cancelada com sucesso. O acesso continua ativo até o fim do ciclo vigente.'

        return NextResponse.json({
            success: true,
            already_cancelled: false,
            data: {
                subscription_status: 'cancelled',
                cancelled_at: nowIso,
                is_trial: isTrial,
                access_until: accessUntilIso,
            },
            message,
        })
    } catch (error) {
        console.error('[BILLING-CANCEL] Erro inesperado:', error)
        return NextResponse.json(
            {
                success: false,
                error: 'Não foi possível processar o cancelamento agora. Tente novamente em instantes.',
            },
            { status: 500 }
        )
    }
}
