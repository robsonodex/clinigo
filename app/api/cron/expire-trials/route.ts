import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { isClinicTrialExpired } from '@/lib/auth/clinic-lockdown'
import { revalidateAndBroadcastClinicBanner } from '@/lib/utils/billing-banner-server'

export const dynamic = 'force-dynamic'

/**
 * GET /api/cron/expire-trials
 * Acionado automaticamente pelo pg_cron na virada da madrugada (00:05 BRT) e reforçado ao longo do dia.
 *
 * Localiza clínicas em período de teste grátis (approval_status = 'trial') cuja data BRT
 * de expiração já chegou (todayBrt >= trialEndDateBrt), aplica o bloqueio TRIAL_EXPIRED,
 * encerra sessões ativas e preserva 100% dos dados para contratação autônoma na tela de bloqueio.
 */
export const GET = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = createServiceRoleClient() as any
        const nowMs = Date.now()
        const nowIso = new Date(nowMs).toISOString()

        const { data: trialClinics, error: fetchError } = await supabase
            .from('clinics')
            .select('id, name, email, approval_status, is_active, is_demo, trial_ends_at, payment_confirmed, block_type, manual_unlock_only')
            .eq('approval_status', 'trial')
            .eq('is_active', true)
            .not('trial_ends_at', 'is', null)

        if (fetchError) {
            console.error('[CronExpireTrials] Fetch error:', fetchError)
            return NextResponse.json({ error: 'Falha ao consultar clínicas em teste' }, { status: 500 })
        }

        const expiredClinics = (trialClinics || []).filter((clinic: any) =>
            isClinicTrialExpired(clinic, nowMs)
        )

        let expiredCount = 0
        const expiredIds: string[] = []

        for (const clinic of expiredClinics) {
            const { error: updateError } = await supabase
                .from('clinics')
                .update({
                    approval_status: 'expired',
                    is_active: false,
                    block_type: 'TRIAL_EXPIRED',
                    blocked_at: nowIso,
                    blocked_reason: 'Período de teste grátis de 7 dias expirado',
                    updated_at: nowIso,
                })
                .eq('id', clinic.id)
                .eq('approval_status', 'trial')

            if (updateError) {
                console.error(`[CronExpireTrials] Erro ao expirar clínica ${clinic.id}:`, updateError)
                continue
            }

            // Derruba sessões ativas dos usuários da clínica expirada (equipe e abas abertas)
            try {
                const { data: clinicUsers } = await supabase
                    .from('users')
                    .select('id')
                    .eq('clinic_id', clinic.id)

                const userIds = (clinicUsers || []).map((u: any) => u.id).filter(Boolean)
                if (userIds.length > 0) {
                    await supabase
                        .from('active_sessions')
                        .delete()
                        .in('user_id', userIds)
                }
            } catch {
                // Non-blocking
            }

            // Limpa cache do layout e notifica abas abertas via Realtime
            await revalidateAndBroadcastClinicBanner(supabase, clinic.id)

            expiredCount += 1
            expiredIds.push(clinic.id)
            console.log(`[CronExpireTrials] Teste expirado bloqueado automaticamente: ${clinic.name} (${clinic.id})`)
        }

        return NextResponse.json({
            success: true,
            processed: {
                checked_trials: (trialClinics || []).length,
                found_expired: expiredClinics.length,
                expired: expiredCount,
                clinic_ids: expiredIds,
            },
            checked_at: nowIso,
        })
    } catch (error) {
        request.log.error('cron/expire-trials', { error: error instanceof Error ? error.message : String(error) })
        console.error('[CronExpireTrials] Unexpected error:', error)
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
    }
})
