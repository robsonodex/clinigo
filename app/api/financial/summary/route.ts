import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { createClient } from '@/lib/supabase/server'
import { resolveClinicId } from '@/lib/utils/resolve-clinic-id'
import { NextResponse } from 'next/server'

function getEffectivePaidDate(entry: { payment_date?: string | null; paid_at?: string | null; due_date?: string | null }): string {
    if (entry.payment_date) return String(entry.payment_date).slice(0, 10)
    if (entry.paid_at) return String(entry.paid_at).slice(0, 10)
    return String(entry.due_date || '').slice(0, 10)
}

// GET: Financial summary and reports (somente colunas reais de public.financial_entries)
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

        const role = String((userData as any)?.role || '').toUpperCase()
        if (!['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL'].includes(role)) {
            return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })
        }

        const { clinicId } = await resolveClinicId({
            profileClinicId: (userData as any)?.clinic_id,
            profileRole: role,
        })
        if (!clinicId) {
            return NextResponse.json({ error: 'Clínica não encontrada' }, { status: 400 })
        }

        const searchParams = request.nextUrl.searchParams
        const reportType = searchParams.get('type') || 'summary'
        const startDate = searchParams.get('start_date') || new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]
        const endDate = searchParams.get('end_date') || new Date().toISOString().split('T')[0]

        switch (reportType) {
            case 'summary':
                return await getFinancialSummary(supabase, clinicId, startDate, endDate)

            case 'cash_flow':
                return await getCashFlow(supabase, clinicId, startDate, endDate)

            case 'expenses_by_category':
                return await getByCategory(supabase, clinicId, startDate, endDate, 'EXPENSE')

            case 'income_by_category':
                return await getByCategory(supabase, clinicId, startDate, endDate, 'INCOME')

            case 'dre':
                return await getDRE(supabase, clinicId, startDate, endDate)

            default:
                return NextResponse.json({ error: 'Tipo de relatório inválido' }, { status: 400 })
        }
    } catch (error) {
        request.log.error('financial/summary', { error: error instanceof Error ? error.message : String(error) })
        console.error('Financial summary error:', error)
        return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
    }
})

async function getFinancialSummary(supabase: any, clinicId: string, startDate: string, endDate: string) {
    const todayIso = new Date().toISOString().split('T')[0]
    const { data: entries, error } = await supabase
        .from('financial_entries')
        .select('entry_type, status, amount, due_date')
        .eq('clinic_id', clinicId)
        .neq('status', 'CANCELLED')
        .gte('due_date', startDate)
        .lte('due_date', endDate)

    if (error) {
        console.error('Financial summary query error:', error)
        return NextResponse.json({ error: 'Erro ao calcular resumo financeiro' }, { status: 500 })
    }

    const summary = {
        total_income: 0,
        total_expense: 0,
        net_result: 0,
        pending_income: 0,
        pending_expense: 0,
        overdue_income: 0,
        overdue_expense: 0
    }

    for (const entry of entries || []) {
        const isIncome = entry.entry_type === 'INCOME'
        const entryAmount = Number(entry.amount) || 0

        if (entry.status === 'PAID') {
            if (isIncome) summary.total_income += entryAmount
            else summary.total_expense += entryAmount
        } else if (entry.status === 'PENDING') {
            const isOverdue = Boolean(entry.due_date) && String(entry.due_date).slice(0, 10) < todayIso
            if (isOverdue) {
                if (isIncome) summary.overdue_income += entryAmount
                else summary.overdue_expense += entryAmount
            } else {
                if (isIncome) summary.pending_income += entryAmount
                else summary.pending_expense += entryAmount
            }
        }
    }

    summary.net_result = summary.total_income - summary.total_expense

    return NextResponse.json({ summary })
}

async function getCashFlow(supabase: any, clinicId: string, startDate: string, endDate: string) {
    const { data: entries, error } = await supabase
        .from('financial_entries')
        .select('entry_type, status, amount, payment_date, paid_at, due_date')
        .eq('clinic_id', clinicId)
        .eq('status', 'PAID')
        .order('due_date', { ascending: true })
        .limit(5000)

    if (error) {
        console.error('Cash flow query error:', error)
        return NextResponse.json({ error: 'Erro ao calcular fluxo financeiro' }, { status: 500 })
    }

    const grouped: Record<string, { income: number; expense: number }> = {}

    for (const entry of entries || []) {
        const day = getEffectivePaidDate(entry)
        if (!day || day < startDate || day > endDate) continue
        if (!grouped[day]) grouped[day] = { income: 0, expense: 0 }

        const paidVal = Number(entry.amount) || 0
        if (entry.entry_type === 'INCOME') {
            grouped[day].income += paidVal
        } else {
            grouped[day].expense += paidVal
        }
    }

    let runningBalance = 0
    const cashFlow = Object.entries(grouped)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([period, { income, expense }]) => {
            runningBalance += income - expense
            return {
                period,
                total_income: income,
                total_expense: expense,
                net_flow: income - expense,
                running_balance: runningBalance
            }
        })

    return NextResponse.json({ cashFlow })
}

async function getByCategory(
    supabase: any,
    clinicId: string,
    startDate: string,
    endDate: string,
    entryType: 'INCOME' | 'EXPENSE'
) {
    const { data: entries, error } = await supabase
        .from('financial_entries')
        .select(`
      amount,
      payment_date,
      paid_at,
      due_date,
      category:financial_categories(id, name, color)
    `)
        .eq('clinic_id', clinicId)
        .eq('entry_type', entryType)
        .eq('status', 'PAID')
        .limit(5000)

    if (error) {
        console.error('Category breakdown query error:', error)
        return NextResponse.json({ error: 'Erro ao agrupar por categoria' }, { status: 500 })
    }

    const grouped: Record<string, { name: string; color: string; amount: number }> = {}
    let total = 0

    for (const entry of entries || []) {
        const day = getEffectivePaidDate(entry)
        if (!day || day < startDate || day > endDate) continue

        const cat = entry.category || { id: 'other', name: 'Sem categoria', color: '#6B7280' }
        const key = cat.id || 'other'

        if (!grouped[key]) {
            grouped[key] = { name: cat.name, color: cat.color, amount: 0 }
        }
        const paidVal = Number(entry.amount) || 0
        grouped[key].amount += paidVal
        total += paidVal
    }

    const categories = Object.entries(grouped)
        .map(([id, data]) => ({
            category_id: id,
            category_name: data.name,
            category_color: data.color,
            total_amount: data.amount,
            percentage: total > 0 ? ((data.amount / total) * 100).toFixed(2) : 0
        }))
        .sort((a, b) => b.total_amount - a.total_amount)

    return NextResponse.json({ categories })
}

async function getDRE(supabase: any, clinicId: string, startDate: string, endDate: string) {
    const { data: entries, error } = await supabase
        .from('financial_entries')
        .select(`
      entry_type,
      amount,
      payment_date,
      paid_at,
      due_date,
      category:financial_categories(id, name)
    `)
        .eq('clinic_id', clinicId)
        .eq('status', 'PAID')
        .limit(5000)

    if (error) {
        console.error('Summary DRE query error:', error)
        return NextResponse.json({ error: 'Erro ao calcular DRE' }, { status: 500 })
    }

    const income: Record<string, number> = {}
    const expenses: Record<string, number> = {}
    let totalIncome = 0
    let totalExpenses = 0

    for (const entry of entries || []) {
        const day = getEffectivePaidDate(entry)
        if (!day || day < startDate || day > endDate) continue

        const catName = entry.category?.name || 'Outros'
        const val = Number(entry.amount) || 0

        if (entry.entry_type === 'INCOME') {
            income[catName] = (income[catName] || 0) + val
            totalIncome += val
        } else {
            expenses[catName] = (expenses[catName] || 0) + val
            totalExpenses += val
        }
    }

    return NextResponse.json({
        dre: {
            period: { start: startDate, end: endDate },
            income: Object.entries(income).map(([name, value]) => ({ name, value })),
            expenses: Object.entries(expenses).map(([name, value]) => ({ name, value })),
            total_income: totalIncome,
            total_expenses: totalExpenses,
            gross_profit: totalIncome - totalExpenses,
            margin: totalIncome > 0 ? (((totalIncome - totalExpenses) / totalIncome) * 100).toFixed(2) : 0
        }
    })
}
