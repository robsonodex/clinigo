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

// GET: List financial entries with filters
export const GET = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()

        const { data: { user } } = await supabase.auth.getUser()
        if (!user) {
            return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
        }

        const { data: userData } = await supabase
            .from('users')
            .select('clinic_id, role')
            .eq('id', user.id)
            .single()

        const userRole = String((userData as any)?.role || '').toUpperCase()
        if (!['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL', 'RECEPTIONIST'].includes(userRole)) {
            return NextResponse.json({ error: 'Acesso negado ao módulo financeiro' }, { status: 403 })
        }

        const { clinicId: resolvedClinicId } = await resolveClinicId({
            profileClinicId: (userData as any)?.clinic_id,
            profileRole: userRole,
        })
        const clinicId = userRole === 'SUPER_ADMIN'
            ? (request.headers.get('x-clinic-id') || resolvedClinicId)
            : resolvedClinicId
        if (!clinicId) {
            return NextResponse.json({ error: 'Clínica não encontrada' }, { status: 400 })
        }

        const searchParams = request.nextUrl.searchParams
        const type = searchParams.get('type') // 'INCOME' | 'EXPENSE'
        const status = searchParams.get('status')
        const categoryId = searchParams.get('category_id')
        const startDate = searchParams.get('start_date')
        const endDate = searchParams.get('end_date')
        const appointmentId = searchParams.get('appointment_id')
        const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
        const limit = Math.min(1000, Math.max(1, parseInt(searchParams.get('limit') || '20', 10) || 20))
        const offset = (page - 1) * limit

        let query = supabase
            .from('financial_entries')
            .select(`
        *,
        category:financial_categories(id, name, color)
      `, { count: 'exact' })
            .eq('clinic_id', clinicId)
            .order('due_date', { ascending: false })
            .range(offset, offset + limit - 1)

        if (type === 'INCOME' || type === 'EXPENSE') query = query.eq('entry_type', type)
        if (status && ['PAID', 'PENDING', 'CANCELLED'].includes(status)) query = query.eq('status', status)
        if (categoryId) query = query.eq('category_id', categoryId)
        if (startDate) query = query.gte('due_date', startDate)
        if (endDate) query = query.lte('due_date', endDate)
        if (appointmentId) query = query.eq('appointment_id', appointmentId)

        const { data: entries, error, count } = await query

        if (error) {
            console.error('Financial entries error:', error)
            return NextResponse.json({ error: 'Erro ao buscar lançamentos' }, { status: 500 })
        }

        return NextResponse.json({
            entries: (entries || []).map(normalizeEntryResponse),
            total: count || 0,
            page,
            limit,
            totalPages: Math.ceil((count || 0) / limit)
        })
    } catch (error) {
        request.log.error('financial/entries', { error: error instanceof Error ? error.message : String(error) })
        console.error('Financial error:', error)
        return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
    }
})

// POST: Create financial entry
export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()

        const { data: { user } } = await supabase.auth.getUser()
        if (!user) {
            return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
        }

        const { data: userData } = await supabase
            .from('users')
            .select('clinic_id, role')
            .eq('id', user.id)
            .single()

        const userRole = String((userData as any)?.role || '').toUpperCase()
        if (!['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL', 'RECEPTIONIST'].includes(userRole)) {
            return NextResponse.json({ error: 'Acesso negado ao módulo financeiro' }, { status: 403 })
        }

        const { clinicId: resolvedClinicId } = await resolveClinicId({
            profileClinicId: (userData as any)?.clinic_id,
            profileRole: userRole,
        })
        const clinicId = userRole === 'SUPER_ADMIN'
            ? (request.headers.get('x-clinic-id') || resolvedClinicId)
            : resolvedClinicId
        if (!clinicId) {
            return NextResponse.json({ error: 'Clínica não encontrada' }, { status: 400 })
        }

        const body = await request.json()
        const {
            entry_type,
            category_id,
            description,
            amount,
            discount = 0,
            due_date,
            payment_method,
            appointment_id,
            recurrence = 'NONE',
            recurrence_end_date,
        } = body

        // Validate required fields & positive amount
        if (!entry_type || !['INCOME', 'EXPENSE'].includes(entry_type) || !description || amount === undefined || amount === null || !due_date) {
            return NextResponse.json({ error: 'Campos obrigatórios ausentes' }, { status: 400 })
        }
        const numericAmount = Number(amount)
        if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
            return NextResponse.json({ error: 'O valor do lançamento deve ser maior que zero' }, { status: 400 })
        }
        if (Number(discount) < 0) {
            return NextResponse.json({ error: 'O desconto não pode ser negativo' }, { status: 400 })
        }

        // Create entry using strictly real columns of public.financial_entries
        const { data: entry, error } = await supabase
            .from('financial_entries')
            .insert({
                clinic_id: clinicId,
                entry_type,
                type: entry_type,
                category_id: category_id || null,
                description: String(description).trim(),
                amount: numericAmount,
                due_date,
                payment_method: payment_method || null,
                appointment_id: appointment_id || null,
                status: 'PENDING',
                created_by: user.id
            })
            .select(`
        *,
        category:financial_categories(id, name, color)
      `)
            .single()

        if (error) {
            console.error('Create entry error:', error)
            return NextResponse.json({ error: 'Erro ao criar lançamento' }, { status: 500 })
        }

        // Generate recurring entries if needed
        if (recurrence !== 'NONE' && recurrence_end_date) {
            await generateRecurringEntries(supabase, entry, recurrence, new Date(recurrence_end_date))
        }

        return NextResponse.json({ entry: normalizeEntryResponse(entry) })
    } catch (error) {
        request.log.error('financial/entries', { error: error instanceof Error ? error.message : String(error) })
        console.error('Financial create error:', error)
        return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
    }
})

// Helper: Generate recurring entries using real columns of public.financial_entries
async function generateRecurringEntries(
    supabase: any,
    parentEntry: any,
    recurrence: string,
    endDate: Date
) {
    const entries = []
    let currentDate = new Date(parentEntry.due_date)

    const addInterval = (date: Date, type: string) => {
        const newDate = new Date(date)
        switch (type) {
            case 'DAILY': newDate.setDate(newDate.getDate() + 1); break
            case 'WEEKLY': newDate.setDate(newDate.getDate() + 7); break
            case 'MONTHLY': newDate.setMonth(newDate.getMonth() + 1); break
            case 'YEARLY': newDate.setFullYear(newDate.getFullYear() + 1); break
        }
        return newDate
    }

    currentDate = addInterval(currentDate, recurrence)

    while (currentDate <= endDate) {
        entries.push({
            clinic_id: parentEntry.clinic_id,
            entry_type: parentEntry.entry_type,
            type: parentEntry.entry_type,
            category_id: parentEntry.category_id || null,
            description: parentEntry.description,
            amount: parentEntry.amount,
            due_date: currentDate.toISOString().split('T')[0],
            payment_method: parentEntry.payment_method || null,
            status: 'PENDING',
            reference_type: 'RECURRENCE',
            reference_id: parentEntry.id,
            created_by: parentEntry.created_by
        })

        currentDate = addInterval(currentDate, recurrence)

        // Limit to 52 entries (one year of weekly)
        if (entries.length >= 52) break
    }

    if (entries.length > 0) {
        await supabase.from('financial_entries').insert(entries)
    }
}
