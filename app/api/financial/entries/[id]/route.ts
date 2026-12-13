import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

async function getAuthorizedClinic(supabase: any) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: NextResponse.json({ error: 'Não autorizado' }, { status: 401 }) }

    const { data: profile } = await supabase
        .from('users')
        .select('clinic_id, role')
        .eq('id', user.id)
        .single()

    if (!profile?.clinic_id) {
        return { error: NextResponse.json({ error: 'Clínica não encontrada' }, { status: 403 }) }
    }
    if (!['CLINIC_ADMIN', 'SUPER_ADMIN', 'FINANCIAL'].includes(profile.role)) {
        return { error: NextResponse.json({ error: 'Sem permissão' }, { status: 403 }) }
    }

    return { user, clinicId: profile.clinic_id }
}

// GET: Get single entry (isolado por clinic_id)
export const GET = withAxiom(async (request: AxiomRequest, { params }: { params: Promise<{ id: string }> }) => {
    try {
        const supabase = await createClient()
        const { id } = await params
        const auth = await getAuthorizedClinic(supabase)
        if ('error' in auth) return auth.error

        const { data: entry, error } = await supabase
            .from('financial_entries')
            .select(`
                *,
                category:financial_categories(id, name, color)
            `)
            .eq('id', id)
            .eq('clinic_id', auth.clinicId)
            .single()

        if (error || !entry) {
            return NextResponse.json({ error: 'Lançamento não encontrado' }, { status: 404 })
        }

        return NextResponse.json({ entry })
    } catch (error) {
        request.log.error('financial/entries/[id]', { error: error instanceof Error ? error.message : String(error) })
        return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
    }
})

// PATCH: Update entry (isolado por clinic_id, campos higienizados)
export const PATCH = withAxiom(async (request: AxiomRequest, { params }: { params: Promise<{ id: string }> }) => {
    try {
        const supabase = await createClient()
        const { id } = await params
        const auth = await getAuthorizedClinic(supabase)
        if ('error' in auth) return auth.error

        const body = await request.json()
        const updatePayload: Record<string, any> = {}

        if (body.entry_type === 'INCOME' || body.entry_type === 'EXPENSE') {
            updatePayload.entry_type = body.entry_type
        }
        if (typeof body.description === 'string') updatePayload.description = body.description.trim()
        if (body.amount !== undefined && !Number.isNaN(Number(body.amount))) {
            updatePayload.amount = Number(body.amount)
        }
        if (body.discount !== undefined && !Number.isNaN(Number(body.discount))) {
            updatePayload.discount = Number(body.discount)
        }
        if (body.due_date) updatePayload.due_date = body.due_date
        if (body.competence_date) updatePayload.competence_date = body.competence_date
        if (body.paid_date !== undefined) {
            updatePayload.paid_date = body.paid_date || null
        } else if (body.payment_date !== undefined) {
            updatePayload.paid_date = body.payment_date || null
        }
        if (body.payment_method !== undefined) updatePayload.payment_method = body.payment_method || null
        if (body.status) {
            updatePayload.status = body.status
            if (body.status === 'PAID' && !updatePayload.paid_date) {
                updatePayload.paid_date = new Date().toISOString().split('T')[0]
            }
            if (body.status === 'PAID' && updatePayload.amount !== undefined) {
                updatePayload.amount_paid = updatePayload.amount
            }
        }
        if (body.category_id !== undefined) updatePayload.category_id = body.category_id || null
        if (body.notes !== undefined) updatePayload.notes = body.notes || null
        if (body.supplier !== undefined) updatePayload.supplier = body.supplier || null
        if (body.document_number !== undefined) updatePayload.document_number = body.document_number || null

        const { data: entry, error } = await supabase
            .from('financial_entries')
            .update(updatePayload)
            .eq('id', id)
            .eq('clinic_id', auth.clinicId)
            .select(`
                *,
                category:financial_categories(id, name, color)
            `)
            .single()

        if (error) {
            console.error('Update entry error:', error)
            return NextResponse.json({ error: error.message || 'Erro ao atualizar' }, { status: 500 })
        }

        return NextResponse.json({ entry })
    } catch (error) {
        request.log.error('financial/entries/[id]', { error: error instanceof Error ? error.message : String(error) })
        return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
    }
})

// DELETE: Delete entry (isolado por clinic_id)
export const DELETE = withAxiom(async (request: AxiomRequest, { params }: { params: Promise<{ id: string }> }) => {
    try {
        const supabase = await createClient()
        const { id } = await params
        const auth = await getAuthorizedClinic(supabase)
        if ('error' in auth) return auth.error

        const { count: paymentCount } = await supabase
            .from('financial_entry_payments')
            .select('id', { count: 'exact', head: true })
            .eq('entry_id', id)

        if (paymentCount && paymentCount > 0) {
            const { error } = await supabase
                .from('financial_entries')
                .update({ status: 'CANCELLED' })
                .eq('id', id)
                .eq('clinic_id', auth.clinicId)

            if (error) {
                return NextResponse.json({ error: 'Erro ao cancelar' }, { status: 500 })
            }

            return NextResponse.json({ message: 'Lançamento cancelado (possui pagamentos registrados)' })
        }

        const { error } = await supabase
            .from('financial_entries')
            .delete()
            .eq('id', id)
            .eq('clinic_id', auth.clinicId)

        if (error) {
            console.error('Delete entry error:', error)
            return NextResponse.json({ error: 'Erro ao excluir' }, { status: 500 })
        }

        return NextResponse.json({ success: true })
    } catch (error) {
        request.log.error('financial/entries/[id]', { error: error instanceof Error ? error.message : String(error) })
        return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
    }
})
