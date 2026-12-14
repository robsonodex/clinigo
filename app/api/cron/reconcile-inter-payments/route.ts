import { NextRequest, NextResponse } from 'next/server'
import { reconcileAllPendingInterPayments } from '@/lib/services/inter-payment-reconciler'

export const dynamic = 'force-dynamic'

// Throttle leve anti-abuso (25s) para chamadas sem Authorization Bearer CRON_SECRET
let lastRunMs = 0

/**
 * GET /api/cron/reconcile-inter-payments
 * Acionado automaticamente a cada 10 minutos pelo pg_cron do PostgreSQL (via pg_net)
 * quando existem cobranças PENDING em public.payment_requests.
 *
 * Consulta o status real no Banco Inter (API v3) e, ao identificar pagamento RECEBIDO/PAGO,
 * renova o vencimento da clínica, desliga automaticamente o banner de cobrança no Master Hub
 * e dispara o broadcast Realtime para removê-lo ao vivo na tela da clínica.
 */
export async function GET(request: NextRequest) {
    try {
        const authHeader = request.headers.get('authorization')
        const hasValidSecret = Boolean(
            process.env.CRON_SECRET && authHeader === `Bearer ${process.env.CRON_SECRET}`
        )

        const nowMs = Date.now()
        if (!hasValidSecret && nowMs - lastRunMs < 25_000) {
            return NextResponse.json({
                success: true,
                skipped: true,
                reason: 'throttled',
                checked_at: new Date(nowMs).toISOString(),
            })
        }

        lastRunMs = nowMs
        const summary = await reconcileAllPendingInterPayments('pg_cron_inter')

        return NextResponse.json({
            success: true,
            ...summary,
            checked_at: new Date().toISOString(),
        })
    } catch (error: any) {
        console.error('[CRON:reconcile-inter-payments] Erro:', error)
        return NextResponse.json(
            {
                success: false,
                error: error?.message || 'Erro interno na conciliação automática do Banco Inter',
            },
            { status: 500 }
        )
    }
}
