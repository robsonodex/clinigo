import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { createClient } from '@/lib/supabase/server'
import { resolveClinicId } from '@/lib/utils/resolve-clinic-id'
import { NextResponse } from 'next/server'

function normalizeEntryResponse(entry: any) {
    if (!entry) return entry
    return {
        ...entry,
        paid_date: entry.payment_date || (entry.paid_at ? String(entry.paid_at).slice(0, 10) : null),
    }
}

async function getAuthorizedClinic(supabase: any) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: NextResponse.json({ error: 'Não autorizado' }, { status: 401 }) }

    const { data: profile } = await supabase
        .from('users')
        .select('clinic_id, role')
        .eq('id', user.id)
        .single()

    const role = String(profile?.role || '').toUpperCase()
    if (!['CLINIC_ADMIN', 'SUPER_ADMIN', 'FINANCIAL'].includes(role)) {
        return { error: NextResponse.json({ error: 'Sem permissão' }, { status: 403 }) }
    }

    const { clinicId } = await resolveClinicId({
        profileClinicId: profile?.clinic_id,
        profileRole: role,
    })

    if (!clinicId) {
        return { error: NextResponse.json({ error: 'Clínica não encontrada' }, { status: 403 }) }
    }

    return { user, clinicId }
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

        return NextResponse.json({ entry: normalizeEntryResponse(entry) })
    } catch (error) {
        request.log.error('financial/entries/[id]', { error: error instanceof Error ? error.message : String(error) })
        return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
    }
})

// PATCH: Update entry (isolado por clinic_id, somente colunas reais de public.financial_entries)
export const PATCH = withAxiom(async (request: AxiomRequest, { params }: { params: Promise<{ id: string }> }) => {
    try {
        const supabase = await createClient()
        const { id } = await params
        const auth = await getAuthorizedClinic(supabase)
        if ('error' in auth) return auth.error

        const body = await request.json()
        const nowIso = new Date().toISOString()
        const todayIso = nowIso.split('T')[0]
        const updatePayload: Record<string, any> = {
            updated_at: nowIso,
        }

        if (body.entry_type === 'INCOME' || body.entry_type === 'EXPENSE') {
            updatePayload.entry_type = body.entry_type
            updatePayload.type = body.entry_type
        }
        if (typeof body.description === 'string') {
            updatePayload.description = body.description.trim()
        }
        if (body.amount !== undefined && !Number.isNaN(Number(body.amount))) {
            const numericAmount = Number(body.amount)
            if (numericAmount <= 0) {
                return NextResponse.json({ error: 'O valor do lançamento deve ser maior que zero' }, { status: 400 })
            }
            updatePayload.amount = numericAmount
        }
        if (body.due_date) {
            updatePayload.due_date = body.due_date
        }

        const rawPaymentDate = body.payment_date !== undefined ? body.payment_date : body.paid_date
        if (rawPaymentDate !== undefined) {
            updatePayload.payment_date = rawPaymentDate || null
            if (rawPaymentDate) {
                updatePayload.paid_at = String(rawPaymentDate).includes('T')
                    ? String(rawPaymentDate)
                    : `${String(rawPaymentDate).slice(0, 10)}T12:00:00.000Z`
            } else {
                updatePayload.paid_at = null
            }
        }

        if (body.payment_method !== undefined) {
            updatePayload.payment_method = body.payment_method || null
        }

        if (body.status && ['PAID', 'PENDING', 'CANCELLED'].includes(body.status)) {
            updatePayload.status = body.status
            if (body.status === 'PAID') {
                if (!updatePayload.payment_date) {
                    updatePayload.payment_date = todayIso
                }
                if (!updatePayload.paid_at) {
                    updatePayload.paid_at = nowIso
                }
            } else if (body.status === 'PENDING') {
                updatePayload.payment_date = null
                updatePayload.paid_at = null
            } else if (body.status === 'CANCELLED') {
                updatePayload.cancelled_at = nowIso
                updatePayload.cancelled_by = auth.user.id
            }
        }

        if (body.category_id !== undefined) {
            updatePayload.category_id = body.category_id || null
        }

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
            return NextResponse.json({ error: 'Erro ao atualizar lançamento' }, { status: 500 })
        }

        return NextResponse.json({ entry: normalizeEntryResponse(entry) })
    } catch (error) {
        request.log.error('financial/entries/[id]', { error: error instanceof Error ? error.message : String(error) })
        return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
    }
})

// DELETE: Delete entry (isolado por clinic_id; lançamentos pagos são cancelados preservando auditoria)
export const DELETE = withAxiom(async (request: AxiomRequest, { params }: { params: Promise<{ id: string }> }) => {
    try {
        const supabase = await createClient()
        const { id } = await params
        const auth = await getAuthorizedClinic(supabase)
        if ('error' in auth) return auth.error

        const { data: existing, error: fetchError } = await supabase
            .from('financial_entries')
            .select('id, status')
            .eq('id', id)
            .eq('clinic_id', auth.clinicId)
            .maybeSingle()

        if (fetchError || !existing) {
            return NextResponse.json({ error: 'Lançamento não encontrado' }, { status: 404 })
        }

        if (existing.status === 'PAID') {
            const nowIso = new Date().toISOString()
            const { error } = await supabase
                .from('financial_entries')
                .update({
                    status: 'CANCELLED',
                    cancelled_at: nowIso,
                    cancelled_by: auth.user.id,
                    updated_at: nowIso,
                })
                .eq('id', id)
                .eq('clinic_id', auth.clinicId)

            if (error) {
                return NextResponse.json({ error: 'Erro ao cancelar lançamento' }, { status: 500 })
            }

            return NextResponse.json({ message: 'Lançamento cancelado (possui pagamento registrado)' })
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
