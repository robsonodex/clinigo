import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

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
        const startDate =
            searchParams.get('start_date') ||
            new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]
        const endDate =
            searchParams.get('end_date') || new Date().toISOString().split('T')[0]

        // 1. Receita do período (PAID INCOME)
        const { data: incomeData } = await supabase
            .from('financial_entries')
            .select(
                'amount, description, category:financial_categories(name), appointment:appointments(health_insurance_plan_id, payment_type)'
            )
            .eq('clinic_id', clinicId)
            .eq('entry_type', 'INCOME')
            .eq('status', 'PAID')
            .gte('due_date', startDate)
            .lte('due_date', endDate)

        let totalIncome = 0
        let incomePrivate = 0
        let incomeInsurance = 0
        let revenueSource: 'entries' | 'production_fallback' = 'entries'

        for (const item of incomeData || []) {
            const val = Number(item.amount) || 0
            totalIncome += val
            const catName = ((item.category as any)?.name || '').toLowerCase()
            const desc = (item.description || '').toLowerCase()
            const linkedAppt = Array.isArray((item as any).appointment)
                ? (item as any).appointment[0]
                : (item as any).appointment
            const isIns =
                Boolean(linkedAppt?.health_insurance_plan_id) ||
                linkedAppt?.payment_type === 'CONVENIO' ||
                catName.includes('convênio') ||
                catName.includes('convenio') ||
                catName.includes('tiss') ||
                desc.includes('convênio') ||
                desc.includes('convenio') ||
                desc.includes('tiss')
            if (isIns) incomeInsurance += val
            else incomePrivate += val
        }

        // FALLBACK auditável quando a clínica ainda não deu baixa em lançamentos financeiros
        if (totalIncome === 0) {
            const { data: completedAppts } = await supabase
                .from('appointments')
                .select('id, patient_id, appointment_type, health_insurance_plan_id')
                .eq('clinic_id', clinicId)
                .eq('status', 'COMPLETED')
                .gte('appointment_date', startDate)
                .lte('appointment_date', endDate)

            if (completedAppts && completedAppts.length > 0) {
                const { data: rules } = await supabase
                    .from('patient_reimbursement_rules')
                    .select('patient_id, therapy_type, billing_amount')
                    .eq('clinic_id', clinicId)
                    .eq('is_active', true)

                if (rules && rules.length > 0) {
                    const rulesMap = new Map<string, any[]>()
                    for (const rule of rules) {
                        if (!rulesMap.has(rule.patient_id)) rulesMap.set(rule.patient_id, [])
                        rulesMap.get(rule.patient_id)!.push(rule)
                    }

                    for (const appt of completedAppts) {
                        const patientRules = rulesMap.get(appt.patient_id)
                        if (patientRules && patientRules.length > 0) {
                            const matchedRule =
                                patientRules.find(
                                    (r: any) =>
                                        r.therapy_type?.toLowerCase() === (appt.appointment_type || '').toLowerCase()
                                ) || patientRules[0]
                            const val = Number(matchedRule.billing_amount) || 0
                            totalIncome += val
                            if (appt.health_insurance_plan_id) incomeInsurance += val
                            else incomePrivate += val
                        }
                    }

                    if (totalIncome > 0) {
                        revenueSource = 'production_fallback'
                    }
                }
            }
        }

        // 2. Glosas do período (coluna real: glosa_value em tiss_guides)
        let totalGlosas = 0
        try {
            const { data: glosasData, error: glosaErr } = await supabase
                .from('tiss_guides')
                .select('glosa_value')
                .eq('clinic_id', clinicId)
                .gt('glosa_value', 0)
                .gte('execution_date', startDate)
                .lte('execution_date', endDate)

            if (!glosaErr && glosasData) {
                totalGlosas = glosasData.reduce((acc, curr: any) => acc + (Number(curr.glosa_value) || 0), 0)
            }
        } catch (err) {
            request.log.error('financial/dashboard/executive', {
                error: err instanceof Error ? err.message : String(err),
            })
        }

        // 3. A Receber (PENDING / OVERDUE INCOME)
        const { data: aReceberData } = await supabase
            .from('financial_entries')
            .select('amount, status')
            .eq('clinic_id', clinicId)
            .eq('entry_type', 'INCOME')
            .in('status', ['PENDING', 'OVERDUE'])
            .gte('due_date', startDate)
            .lte('due_date', endDate)

        const totalAReceber = (aReceberData || []).reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0)
        const totalOverdue = (aReceberData || [])
            .filter((e) => e.status === 'OVERDUE')
            .reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0)

        // 4. Despesas Pagas e Pendentes
        const { data: expenseData } = await supabase
            .from('financial_entries')
            .select('amount, status')
            .eq('clinic_id', clinicId)
            .eq('entry_type', 'EXPENSE')
            .in('status', ['PAID', 'PENDING', 'OVERDUE'])
            .gte('due_date', startDate)
            .lte('due_date', endDate)

        const totalExpense = (expenseData || [])
            .filter((e) => e.status === 'PAID')
            .reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0)
        const pendingExpense = (expenseData || [])
            .filter((e) => e.status === 'PENDING' || e.status === 'OVERDUE')
            .reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0)

        const netResult = totalIncome - totalExpense
        const inadimplenciaRate =
            totalIncome + totalOverdue > 0 ? (totalOverdue / (totalIncome + totalOverdue)) * 100 : 0

        // 5. Mix Real de Receitas (Particular vs Convênio)
        const mix = [
            { name: 'Particular', value: incomePrivate },
            { name: 'Convênio', value: incomeInsurance },
        ]

        return NextResponse.json({
            success: true,
            data: {
                summary: {
                    total_income: totalIncome,
                    total_expense: totalExpense,
                    pending_expense: pendingExpense,
                    total_glosas: totalGlosas,
                    total_receivables: totalAReceber,
                    net_result: netResult,
                    inadimplencia_rate: inadimplenciaRate,
                    total_overdue: totalOverdue,
                    revenue_source: revenueSource,
                },
                mix,
            },
        })
    } catch (error) {
        request.log.error('financial/dashboard/executive', {
            error: error instanceof Error ? error.message : String(error),
        })
        return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
    }
})
