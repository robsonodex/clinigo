import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

function calculateFinancialPeriod(month: string, cutoffDay: number): { startDate: string; endDate: string } {
    const [year, monthNum] = month.split('-').map(Number)

    if (cutoffDay === 1) {
        const start = new Date(year, monthNum - 1, 1)
        const end = new Date(year, monthNum, 0)
        return {
            startDate: start.toISOString().split('T')[0],
            endDate: end.toISOString().split('T')[0],
        }
    }

    const start = new Date(year, monthNum - 2, cutoffDay)
    const end = new Date(year, monthNum - 1, cutoffDay - 1)
    return {
        startDate: start.toISOString().split('T')[0],
        endDate: end.toISOString().split('T')[0],
    }
}

async function computeProductionRevenueFallback(
    supabase: any,
    clinicId: string,
    startDate: string,
    endDate: string
): Promise<{ total: number; sessionsCount: number }> {
    const { data: completedAppts } = await supabase
        .from('appointments')
        .select('id, patient_id, appointment_type')
        .eq('clinic_id', clinicId)
        .eq('status', 'COMPLETED')
        .gte('appointment_date', startDate)
        .lte('appointment_date', endDate)

    if (!completedAppts || completedAppts.length === 0) {
        return { total: 0, sessionsCount: 0 }
    }

    const { data: rules } = await supabase
        .from('patient_reimbursement_rules')
        .select('patient_id, therapy_type, billing_amount')
        .eq('clinic_id', clinicId)
        .eq('is_active', true)

    if (!rules || rules.length === 0) {
        return { total: 0, sessionsCount: completedAppts.length }
    }

    const rulesMap = new Map<string, any[]>()
    for (const rule of rules) {
        if (!rulesMap.has(rule.patient_id)) rulesMap.set(rule.patient_id, [])
        rulesMap.get(rule.patient_id)!.push(rule)
    }

    let total = 0
    for (const appt of completedAppts) {
        const patientRules = rulesMap.get(appt.patient_id)
        if (patientRules && patientRules.length > 0) {
            const matchedRule =
                patientRules.find(
                    (r: any) => r.therapy_type?.toLowerCase() === (appt.appointment_type || '').toLowerCase()
                ) || patientRules[0]
            total += Number(matchedRule.billing_amount) || 0
        }
    }

    return { total, sessionsCount: completedAppts.length }
}

export const GET = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()

        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

        const { data: profile } = await supabase
            .from('users')
            .select('clinic_id, role')
            .eq('id', user.id)
            .single()

        const clinicId = profile?.clinic_id
        if (!clinicId) return NextResponse.json({ error: 'Clínica não encontrada' }, { status: 400 })
        if (!['CLINIC_ADMIN', 'SUPER_ADMIN', 'FINANCIAL'].includes(profile.role)) {
            return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })
        }

        const searchParams = request.nextUrl.searchParams
        const month = parseInt(searchParams.get('month') || String(new Date().getMonth() + 1))
        const year = parseInt(searchParams.get('year') || String(new Date().getFullYear()))

        const { data: clinicConfig } = await supabase
            .from('clinics')
            .select('name, financial_cutoff_day')
            .eq('id', clinicId)
            .single()

        const cutoffDay = clinicConfig?.financial_cutoff_day || 1
        const monthString = `${year}-${String(month).padStart(2, '0')}`
        const { startDate, endDate } = calculateFinancialPeriod(monthString, cutoffDay)

        const prevMonth = month === 1 ? 12 : month - 1
        const prevYear = month === 1 ? year - 1 : year
        const prevMonthString = `${prevYear}-${String(prevMonth).padStart(2, '0')}`
        const { startDate: prevStartDate, endDate: prevEndDate } = calculateFinancialPeriod(prevMonthString, cutoffDay)

        const referenceMonthString = `${year}-${String(month).padStart(2, '0')}-01`
        const prevReferenceMonthString = `${prevYear}-${String(prevMonth).padStart(2, '0')}-01`

        // Consultas em paralelo para máxima performance
        const [
            incomeEntriesRes,
            expenseEntriesRes,
            completedSessionsRes,
            pendingEntriesRes,
            prevIncomeRes,
            prevExpenseRes,
            prevSessionsRes,
            payrollRes,
            prevPayrollRes,
        ] = await Promise.all([
            supabase
                .from('financial_entries')
                .select('amount, payment_method, doctor_id, category_id, category:financial_categories(name)')
                .eq('clinic_id', clinicId)
                .eq('entry_type', 'INCOME')
                .eq('status', 'PAID')
                .gte('due_date', startDate)
                .lte('due_date', endDate),
            supabase
                .from('financial_entries')
                .select('amount, category_id, description, category:financial_categories(name)')
                .eq('clinic_id', clinicId)
                .eq('entry_type', 'EXPENSE')
                .eq('status', 'PAID')
                .gte('due_date', startDate)
                .lte('due_date', endDate),
            supabase
                .from('appointments')
                .select('id, doctor_id, appointment_type, patient_id')
                .eq('clinic_id', clinicId)
                .in('status', ['COMPLETED', 'CONFIRMED'])
                .gte('appointment_date', startDate)
                .lte('appointment_date', endDate),
            supabase
                .from('financial_entries')
                .select('id, description, amount, due_date, status, entry_type, category:financial_categories(name)')
                .eq('clinic_id', clinicId)
                .in('status', ['PENDING', 'OVERDUE'])
                .gte('due_date', startDate)
                .lte('due_date', endDate)
                .order('due_date', { ascending: true }),
            supabase
                .from('financial_entries')
                .select('amount')
                .eq('clinic_id', clinicId)
                .eq('entry_type', 'INCOME')
                .eq('status', 'PAID')
                .gte('due_date', prevStartDate)
                .lte('due_date', prevEndDate),
            supabase
                .from('financial_entries')
                .select('amount')
                .eq('clinic_id', clinicId)
                .eq('entry_type', 'EXPENSE')
                .eq('status', 'PAID')
                .gte('due_date', prevStartDate)
                .lte('due_date', prevEndDate),
            supabase
                .from('appointments')
                .select('id')
                .eq('clinic_id', clinicId)
                .in('status', ['COMPLETED', 'CONFIRMED'])
                .gte('appointment_date', prevStartDate)
                .lte('appointment_date', prevEndDate),
            supabase
                .from('medical_payroll')
                .select(`
                    doctor_id,
                    gross_revenue,
                    gross_payroll,
                    net_payroll,
                    total_appointments,
                    doctor:doctors(id, user:users(full_name))
                `)
                .eq('clinic_id', clinicId)
                .eq('reference_month', referenceMonthString)
                .neq('status', 'CANCELLED'),
            supabase
                .from('medical_payroll')
                .select('gross_revenue, total_appointments')
                .eq('clinic_id', clinicId)
                .eq('reference_month', prevReferenceMonthString)
                .neq('status', 'CANCELLED'),
        ])

        const incomeEntries = incomeEntriesRes.data || []
        const expenseEntries = expenseEntriesRes.data || []
        const completedSessions = completedSessionsRes.data || []
        const pendingEntries = pendingEntriesRes.data || []
        const payrollData = payrollRes.data || []
        const prevPayrollData = prevPayrollRes.data || []

        // 1. Receita com fonte consistente (Lançamentos -> Folha de Repasse -> Produção por Regras)
        let totalIncome = incomeEntries.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0)
        let revenueSource: 'entries' | 'payroll' | 'production' = 'entries'
        const payrollGrossRevenue = payrollData.reduce((acc, p) => acc + (Number(p.gross_revenue) || 0), 0)
        const payrollNetTotal = payrollData.reduce((acc, p) => acc + (Number(p.net_payroll) || 0), 0)
        const payrollSessionsTotal = payrollData.reduce((acc, p) => acc + (Number(p.total_appointments) || 0), 0)

        if (totalIncome === 0) {
            if (payrollGrossRevenue > 0) {
                totalIncome = payrollGrossRevenue
                revenueSource = 'payroll'
            } else {
                const fallback = await computeProductionRevenueFallback(supabase, clinicId, startDate, endDate)
                if (fallback.total > 0) {
                    totalIncome = fallback.total
                    revenueSource = 'production'
                }
            }
        }

        // 2. Despesas e Pendências
        const totalExpense = expenseEntries.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0)
        const totalPending = pendingEntries.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0)

        // 3. Sessões consistentes
        const totalSessions = Math.max(completedSessions.length, payrollSessionsTotal)

        // 4. Mês anterior com a mesma regra consistente
        let prevIncome = (prevIncomeRes.data || []).reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0)
        const prevPayrollGross = prevPayrollData.reduce((acc, p) => acc + (Number(p.gross_revenue) || 0), 0)
        const prevPayrollSessions = prevPayrollData.reduce((acc, p) => acc + (Number(p.total_appointments) || 0), 0)
        if (prevIncome === 0) {
            if (prevPayrollGross > 0) {
                prevIncome = prevPayrollGross
            } else {
                const prevFallback = await computeProductionRevenueFallback(supabase, clinicId, prevStartDate, prevEndDate)
                prevIncome = prevFallback.total
            }
        }
        const prevExpense = (prevExpenseRes.data || []).reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0)
        const prevSessionsCount = Math.max((prevSessionsRes.data || []).length, prevPayrollSessions)

        // 5. Breakdown por Profissional
        const byProfessional: Record<string, { name: string; sessions: number; revenue: number; payroll: number }> = {}

        if (payrollData.length > 0) {
            for (const p of payrollData) {
                if (!p.doctor_id) continue
                const docName = (p.doctor as any)?.user?.full_name || 'Profissional'
                byProfessional[p.doctor_id] = {
                    name: docName,
                    sessions: p.total_appointments || 0,
                    revenue: Number(p.gross_revenue) || 0,
                    payroll: Number(p.net_payroll || p.gross_payroll) || 0,
                }
            }
        }

        const doctorIds = [...new Set([
            ...incomeEntries.map((e) => e.doctor_id).filter(Boolean),
            ...completedSessions.map((s) => s.doctor_id).filter(Boolean),
        ])]

        const doctorNames: Record<string, string> = {}
        if (doctorIds.length > 0) {
            const { data: doctors } = await supabase
                .from('doctors')
                .select('id, user:users(full_name)')
                .in('id', doctorIds)

            for (const d of doctors || []) {
                doctorNames[d.id] = (d.user as any)?.full_name || 'Profissional'
            }
        }

        for (const session of completedSessions) {
            if (!session.doctor_id) continue
            if (!byProfessional[session.doctor_id]) {
                byProfessional[session.doctor_id] = {
                    name: doctorNames[session.doctor_id] || 'Profissional',
                    sessions: 0,
                    revenue: 0,
                    payroll: 0,
                }
            }
            if (payrollData.length === 0) {
                byProfessional[session.doctor_id].sessions++
            }
        }

        for (const entry of incomeEntries) {
            if (!entry.doctor_id) continue
            if (!byProfessional[entry.doctor_id]) {
                byProfessional[entry.doctor_id] = {
                    name: doctorNames[entry.doctor_id] || 'Profissional',
                    sessions: 0,
                    revenue: 0,
                    payroll: 0,
                }
            }
            if (payrollData.length === 0) {
                byProfessional[entry.doctor_id].revenue += Number(entry.amount) || 0
            }
        }

        const professionalBreakdown = Object.values(byProfessional).sort((a, b) => b.revenue - a.revenue)

        // 6. Breakdown por forma de pagamento
        const byPayment: Record<string, number> = {}
        for (const entry of incomeEntries) {
            const method = entry.payment_method || 'Não informado'
            byPayment[method] = (byPayment[method] || 0) + (Number(entry.amount) || 0)
        }
        const paymentBreakdown = Object.entries(byPayment)
            .map(([method, amount]) => ({ method, amount }))
            .sort((a, b) => b.amount - a.amount)

        // 7. Breakdown por categoria
        const byCategory: Record<string, number> = {}
        for (const entry of incomeEntries) {
            const catName = (entry.category as any)?.name || 'Receitas Operacionais'
            byCategory[catName] = (byCategory[catName] || 0) + (Number(entry.amount) || 0)
        }
        if (incomeEntries.length === 0 && totalIncome > 0) {
            byCategory[revenueSource === 'payroll' ? 'Produção Consolidada em Folha' : 'Produção de Atendimentos'] = totalIncome
        }
        const categoryBreakdown = Object.entries(byCategory)
            .map(([category, amount]) => ({ category, amount }))
            .sort((a, b) => b.amount - a.amount)

        const byExpenseCategory: Record<string, number> = {}
        for (const entry of expenseEntries) {
            const catName = (entry.category as any)?.name || 'Despesas Operacionais'
            byExpenseCategory[catName] = (byExpenseCategory[catName] || 0) + (Number(entry.amount) || 0)
        }
        const expenseCategoryBreakdown = Object.entries(byExpenseCategory)
            .map(([category, amount]) => ({ category, amount }))
            .sort((a, b) => b.amount - a.amount)

        // 8. Cálculos finais consistentes
        const netResult = totalIncome - totalExpense
        const prevNetResult = prevIncome - prevExpense
        const ticketMedio = totalSessions > 0 ? totalIncome / totalSessions : 0

        const incomeVariation = prevIncome > 0 ? ((totalIncome - prevIncome) / prevIncome) * 100 : 0
        const expenseVariation = prevExpense > 0 ? ((totalExpense - prevExpense) / prevExpense) * 100 : 0
        const resultVariation = prevNetResult !== 0 ? ((netResult - prevNetResult) / Math.abs(prevNetResult)) * 100 : 0
        const sessionVariation =
            prevSessionsCount > 0 ? ((totalSessions - prevSessionsCount) / prevSessionsCount) * 100 : 0

        return NextResponse.json({
            success: true,
            data: {
                clinic_name: clinicConfig?.name || 'Clínica',
                period: { month, year, startDate, endDate, cutoffDay },
                revenue_source: revenueSource,
                summary: {
                    total_income: totalIncome,
                    total_expense: totalExpense,
                    total_payroll: payrollNetTotal,
                    net_result: netResult,
                    total_sessions: totalSessions,
                    ticket_medio: ticketMedio,
                    total_pending: totalPending,
                    pending_count: pendingEntries.length,
                },
                comparison: {
                    prev_income: prevIncome,
                    prev_expense: prevExpense,
                    prev_result: prevNetResult,
                    prev_sessions: prevSessionsCount,
                    income_variation: incomeVariation,
                    expense_variation: expenseVariation,
                    result_variation: resultVariation,
                    session_variation: sessionVariation,
                },
                breakdown: {
                    by_professional: professionalBreakdown,
                    by_payment_method: paymentBreakdown,
                    by_income_category: categoryBreakdown,
                    by_expense_category: expenseCategoryBreakdown,
                },
                pending_items: pendingEntries.slice(0, 30),
            },
        })
    } catch (error) {
        request.log.error('financial/closing', { error: error instanceof Error ? error.message : String(error) })
        return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
    }
})
