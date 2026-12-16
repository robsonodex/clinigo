import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { createClient } from '@/lib/supabase/server'
import { resolveClinicId } from '@/lib/utils/resolve-clinic-id'
import { NextResponse } from 'next/server'

// POST: Register payment (liquidação) for a financial entry using real columns of public.financial_entries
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

        const userRole = String((profile as any)?.role || '').toUpperCase()
        if (!['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL', 'RECEPTIONIST'].includes(userRole)) {
            return NextResponse.json({ error: 'Acesso negado para registrar pagamentos' }, { status: 403 })
        }

        const { clinicId: resolvedClinicId } = await resolveClinicId({
            profileClinicId: (profile as any)?.clinic_id,
            profileRole: userRole,
        })

        if (userRole !== 'SUPER_ADMIN' && !resolvedClinicId) {
            return NextResponse.json({ error: 'Clínica não identificada' }, { status: 403 })
        }

        const body = await request.json()
        const { amount, payment_method, paid_at, payment_date } = body

        const numericAmount = Number(amount)
        if (!Number.isFinite(numericAmount) || numericAmount <= 0 || !payment_method) {
            return NextResponse.json({
                error: 'Informe um valor positivo (amount > 0) e o método de pagamento (payment_method)'
            }, { status: 400 })
        }

        let entryQuery = supabase
            .from('financial_entries')
            .select('id, clinic_id, amount, status, due_date, payment_date, paid_at')
            .eq('id', entryId)

        if (resolvedClinicId) {
            entryQuery = entryQuery.eq('clinic_id', resolvedClinicId)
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

        const nowIso = new Date().toISOString()
        const paidAtIso = paid_at ? String(paid_at) : nowIso
        const paymentDateStr = payment_date
            ? String(payment_date).slice(0, 10)
            : paidAtIso.slice(0, 10)

        const { data: updatedEntry, error: updateError } = await supabase
            .from('financial_entries')
            .update({
                status: 'PAID',
                amount: numericAmount,
                payment_method: String(payment_method),
                payment_date: paymentDateStr,
                paid_at: paidAtIso,
                updated_at: nowIso,
            })
            .eq('id', entryId)
            .eq('clinic_id', (entry as any).clinic_id)
            .select(`
        *,
        category:financial_categories(id, name, color)
      `)
            .single()

        if (updateError || !updatedEntry) {
            console.error('Update payment error:', updateError)
            return NextResponse.json({ error: 'Erro ao registrar pagamento' }, { status: 500 })
        }

        const normalizedEntry = {
            ...updatedEntry,
            paid_date: updatedEntry.payment_date || (updatedEntry.paid_at ? String(updatedEntry.paid_at).slice(0, 10) : null),
        }

        return NextResponse.json({
            payment: {
                entry_id: entryId,
                amount: numericAmount,
                payment_method: String(payment_method),
                paid_at: paidAtIso,
            },
            entry: normalizedEntry,
        })
    } catch (error) {
        request.log.error('financial/entries/[id]/pay', { error: error instanceof Error ? error.message : String(error) })
        console.error('Payment error:', error)
        return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
    }
})
