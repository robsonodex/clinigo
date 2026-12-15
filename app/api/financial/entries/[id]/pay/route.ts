import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

// POST: Register payment for an entry
export const POST = withAxiom(async (request: AxiomRequest, { params }: { params: Promise<{ id: string }> }) => {
    try {
        const supabase = await createClient()
        const { id: entryId } = await params

        const { data: { user } } = await supabase.auth.getUser()
        if (!user) {
            return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
        }

        const { data: profile } = await supabase
            .from('users')
            .select('role, clinic_id')
            .eq('id', user.id)
            .single()

        const userRole = (profile as any)?.role
        if (!['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL', 'RECEPTIONIST'].includes(userRole || '')) {
            return NextResponse.json({ error: 'Acesso negado para registrar pagamentos' }, { status: 403 })
        }

        const body = await request.json()
        const { amount, payment_method, account_id, notes, paid_at } = body

        const numericAmount = Number(amount)
        if (!Number.isFinite(numericAmount) || numericAmount <= 0 || !payment_method) {
            return NextResponse.json({
                error: 'Informe um valor positivo (amount > 0) e o método de pagamento (payment_method)'
            }, { status: 400 })
        }

        // Check entry exists, belongs to user's clinic, and get details
        let entryQuery = supabase
            .from('financial_entries')
            .select('id, clinic_id, amount, amount_paid, discount, interest, status')
            .eq('id', entryId)

        if (userRole !== 'SUPER_ADMIN') {
            if (!(profile as any)?.clinic_id) {
                return NextResponse.json({ error: 'Clínica não identificada' }, { status: 403 })
            }
            entryQuery = entryQuery.eq('clinic_id', (profile as any).clinic_id)
        }

        const { data: entry, error: entryError } = await entryQuery.single()

        if (entryError || !entry) {
            return NextResponse.json({ error: 'Lançamento não encontrado' }, { status: 404 })
        }

        if ((entry as any).status === 'PAID') {
            return NextResponse.json({ error: 'Lançamento já está pago' }, { status: 400 })
        }

        if ((entry as any).status === 'CANCELLED') {
            return NextResponse.json({ error: 'Lançamento cancelado' }, { status: 400 })
        }

        // Create payment
        const { data: payment, error: paymentError } = await supabase
            .from('financial_entry_payments')
            .insert({
                entry_id: entryId,
                amount,
                payment_method,
                account_id,
                notes,
                paid_at: paid_at || new Date().toISOString(),
                created_by: user.id
            })
            .select()
            .single()

        if (paymentError) {
            console.error('Create payment error:', paymentError)
            return NextResponse.json({ error: 'Erro ao registrar pagamento' }, { status: 500 })
        }

        // Get updated entry
        const { data: updatedEntry } = await supabase
            .from('financial_entries')
            .select(`
        *,
        category:financial_categories(id, name, color),
        payments:financial_entry_payments(*)
      `)
            .eq('id', entryId)
            .single()

        return NextResponse.json({
            payment,
            entry: updatedEntry
        })
    } catch (error) {
        request.log.error('financial/entries/[id]/pay', { error: error instanceof Error ? error.message : String(error) })
        console.error('Payment error:', error)
        return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
    }
})
