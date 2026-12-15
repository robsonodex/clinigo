import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

// POST /api/financial/payments/:id/cancel
export const POST = withAxiom(async (request: AxiomRequest, context: { params: Promise<{ id: string }> }) => {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()

        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const { data: profile } = await supabase
            .from('users')
            .select('role, clinic_id')
            .eq('id', user.id)
            .single()

        if (!profile || !['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL'].includes(profile.role)) {
            return NextResponse.json({ error: 'Acesso negado: apenas administração ou financeiro podem cancelar lançamentos' }, { status: 403 })
        }

        const { id: paymentId } = await context.params
        const body = await request.json()
        const { reason } = body

        if (!reason || typeof reason !== 'string' || !reason.trim()) {
            return NextResponse.json({ error: 'Motivo do cancelamento é obrigatório' }, { status: 400 })
        }

        // Cancel payment: atualiza status='CANCELLED' e zera amount_paid para que saia da DRE e do Fechamento
        let cancelQuery = supabase
            .from('financial_entries')
            .update({
                status: 'CANCELLED',
                amount_paid: 0,
                cancelled_by: user.id,
                cancellation_reason: reason.trim(),
                cancelled_at: new Date().toISOString()
            })
            .eq('id', paymentId)

        if (profile.role !== 'SUPER_ADMIN') {
            if (!profile.clinic_id) {
                return NextResponse.json({ error: 'Clínica não identificada' }, { status: 403 })
            }
            cancelQuery = cancelQuery.eq('clinic_id', profile.clinic_id)
        }

        const { data: payment, error } = await cancelQuery
            .select()
            .single()

        if (error) {
            console.error('Error cancelling payment:', error)
            return NextResponse.json({ error: error.message }, { status: 500 })
        }

        return NextResponse.json({ success: true, payment })
    } catch (error) {
        request.log.error('financial/payments/[id]/cancel', { error: error instanceof Error ? error.message : String(error) })
        console.error('Error in cancel payment API:', error)
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
    }
})
