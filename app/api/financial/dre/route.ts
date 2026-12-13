import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

const MONTH_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const MONTH_FULL = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]

const PAYROLL_KEYWORDS = ['repasse', 'payroll', 'folha', 'honorários médicos', 'honorarios medicos', 'comissão médica']
const TAX_KEYWORDS = ['imposto', 'tributo', 'iss', 'pis', 'cofins', 'simples nacional', 'das', 'irpj', 'csll', 'inss patronal']
const SUPPLY_KEYWORDS = ['insumo', 'material clínico', 'material clinico', 'medicamento', 'descartável', 'descartavel', 'laboratório', 'laboratorio']
const FINANCIAL_KEYWORDS = ['tarifa bancária', 'tarifa bancaria', 'juros', 'taxa de cartão', 'taxa de cartao', 'iof', 'multa financeira', 'taxa maquininha']
const REFUND_KEYWORDS = ['estorno', 'reembolso', 'devolução', 'devolucao', 'cancelamento']
const INSURANCE_KEYWORDS = ['convênio', 'convenio', 'tiss', 'operadora', 'unimed', 'bradesco', 'amil', 'sulamérica', 'sulamerica', 'insurance']

function formatYmd(date: Date): string {
    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, '0')
    const d = String(date.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
}

function calculateFinancialPeriod(month: string, cutoffDay: number): { startDate: string; endDate: string } {
    const [year, monthNum] = month.split('-').map(Number)
    if (cutoffDay <= 1) {
        const start = new Date(year, monthNum - 1, 1)
        const end = new Date(year, monthNum, 0)
        return { startDate: formatYmd(start), endDate: formatYmd(end) }
    }
    const start = new Date(year, monthNum - 2, cutoffDay)
    const end = new Date(year, monthNum - 1, cutoffDay - 1)
    return { startDate: formatYmd(start), endDate: formatYmd(end) }
}

function getPreviousMonth(month: string): string {
    const [y, m] = month.split('-').map(Number)
    if (m === 1) return `${y - 1}-12`
    return `${y}-${String(m - 1).padStart(2, '0')}`
}

function getCategoryLabel(entry: any): string {
    const joined = Array.isArray(entry.category_ref) ? entry.category_ref[0]?.name : entry.category_ref?.name
    if (joined && typeof joined === 'string') return joined.trim()
    if (typeof entry.category === 'string' && entry.category.trim()) return entry.category.trim()
    return 'Despesas Gerais'
}

function matchesAny(text: string, keywords: string[]): boolean {
    const low = text.toLowerCase()
    return keywords.some((k) => low.includes(k))
}

function pctChange(current: number, prev: number): number | null {
    if (prev === 0) return current === 0 ? 0 : null
    return ((current - prev) / Math.abs(prev)) * 100
}

function pctVertical(value: number, base: number): number {
    if (base <= 0) return 0
    return (value / base) * 100
}

function enumerateDays(startDate: string, endDate: string): string[] {
    const days: string[] = []
    const cur = new Date(`${startDate}T12:00:00`)
    const last = new Date(`${endDate}T12:00:00`)
    let guard = 0
    while (cur <= last && guard < 45) {
        days.push(formatYmd(cur))
        cur.setDate(cur.getDate() + 1)
        guard++
    }
    return days
}

interface PeriodComputation {
    grossPrivate: number
    grossInsurance: number
    grossOther: number
    grossTotal: number
    revenueSource: 'entries' | 'payroll' | 'production'
    deductionGlosas: number
    deductionDiscountsRefunds: number
    deductionTaxes: number
    deductionsTotal: number
    netRevenue: number
    directPayroll: number
    directSupplies: number
    directTotal: number
    grossProfit: number
    grossMarginPct: number
    operationalByCategory: Record<string, { amount: number; count: number; items: any[] }>
    operationalTotal: number
    ebitda: number
    ebitdaMarginPct: number
    financialRevenue: number
    financialExpenses: number
    financialNet: number
    netProfit: number
    netMarginPct: number
    appointmentsCount: number
    avgTicket: number
}

function computeDreForPeriod(params: {
    month: string
    startDate: string
    endDate: string
    regime: 'cash' | 'accrual'
    entries: any[]
    payrolls: any[]
    glosas: any[]
    appointments: any[]
    rulesMap: Map<string, any[]>
}): PeriodComputation {
    const { month, startDate, endDate, regime, entries, payrolls, glosas, appointments, rulesMap } = params
    const refMonth = `${month}-01`

    // Filtra lançamentos do período segundo o regime contábil
    const periodEntries = entries.filter((e) => {
        if (e.status === 'CANCELLED') return false
        if (regime === 'cash' && e.status !== 'PAID') return false
        const dateRef = regime === 'cash' ? (e.paid_date || e.due_date || '') : (e.competence_date || e.due_date || '')
        const d = String(dateRef).slice(0, 10)
        return d >= startDate && d <= endDate
    })

    const periodPayrolls = payrolls.filter(
        (p) => p.status !== 'CANCELLED' && String(p.reference_month || '').slice(0, 10) === refMonth
    )

    const periodGlosas = glosas.filter((g) => {
        const d = String(g.execution_date || '').slice(0, 10)
        return d >= startDate && d <= endDate
    })

    const periodAppts = appointments.filter((a) => {
        const d = String(a.appointment_date || '').slice(0, 10)
        return d >= startDate && d <= endDate
    })

    // 1. Receita Bruta Operacional
    let grossPrivate = 0
    let grossInsurance = 0
    let grossOther = 0
    let financialRevenue = 0
    let deductionDiscountsRefunds = 0
    let revenueSource: 'entries' | 'payroll' | 'production' = 'entries'

    const incomeEntries = periodEntries.filter((e) => e.entry_type === 'INCOME')
    for (const e of incomeEntries) {
        const amount = Number(e.amount) || 0
        const discount = Number(e.discount) || 0
        deductionDiscountsRefunds += discount

        const cat = getCategoryLabel(e)
        const text = `${cat} ${e.description || ''}`

        if (matchesAny(text, FINANCIAL_KEYWORDS) || text.toLowerCase().includes('rendimento')) {
            financialRevenue += amount
        } else if (Boolean(e.health_insurance_id) || matchesAny(text, INSURANCE_KEYWORDS)) {
            grossInsurance += amount
        } else if (text.toLowerCase().includes('outras receitas') || text.toLowerCase().includes('subloca')) {
            grossOther += amount
        } else {
            grossPrivate += amount
        }
    }

    let grossTotal = grossPrivate + grossInsurance + grossOther

    // Fallback consistente e auditável se não houver receitas lançadas em financial_entries
    const payrollGrossRevenue = periodPayrolls.reduce((s, p) => s + (Number(p.gross_revenue) || 0), 0)
    const payrollPrivateAppts = periodPayrolls.reduce((s, p) => s + (Number(p.total_private_appointments) || 0), 0)
    const payrollInsuranceAppts = periodPayrolls.reduce((s, p) => s + (Number(p.total_insurance_appointments) || 0), 0)
    const payrollTotalAppts = periodPayrolls.reduce((s, p) => s + (Number(p.total_appointments) || 0), 0)

    if (grossTotal === 0) {
        if (payrollGrossRevenue > 0) {
            revenueSource = 'payroll'
            const totalTyped = payrollPrivateAppts + payrollInsuranceAppts
            if (totalTyped > 0) {
                grossInsurance = payrollGrossRevenue * (payrollInsuranceAppts / totalTyped)
                grossPrivate = payrollGrossRevenue - grossInsurance
            } else {
                grossPrivate = payrollGrossRevenue
            }
            grossTotal = payrollGrossRevenue
        } else if (periodAppts.length > 0 && rulesMap.size > 0) {
            for (const apt of periodAppts) {
                const patientRules = rulesMap.get(apt.patient_id)
                if (patientRules && patientRules.length > 0) {
                    const matched =
                        patientRules.find(
                            (r: any) => r.therapy_type?.toLowerCase() === (apt.appointment_type || '').toLowerCase()
                        ) || patientRules[0]
                    const val = Number(matched.billing_amount) || 0
                    if (apt.health_insurance_plan_id) grossInsurance += val
                    else grossPrivate += val
                }
            }
            grossTotal = grossPrivate + grossInsurance + grossOther
            if (grossTotal > 0) revenueSource = 'production'
        }
    }

    // 2. Deduções da Receita
    const deductionGlosas = periodGlosas.reduce((s, g) => s + (Number(g.glosa_value) || 0), 0)
    let deductionTaxes = 0

    // 3. Custos Diretos, Despesas Operacionais e Financeiras
    const payrollFromTable = periodPayrolls.reduce((s, p) => s + (Number(p.net_payroll || p.gross_payroll) || 0), 0)
    let payrollFromEntries = 0
    let directSupplies = 0
    let financialExpenses = 0
    const operationalByCategory: Record<string, { amount: number; count: number; items: any[] }> = {}

    const expenseEntries = periodEntries.filter((e) => e.entry_type === 'EXPENSE')
    for (const e of expenseEntries) {
        const amount = Number(e.amount) || 0
        const cat = getCategoryLabel(e)
        const text = `${cat} ${e.description || ''}`

        if (matchesAny(text, REFUND_KEYWORDS)) {
            deductionDiscountsRefunds += amount
        } else if (matchesAny(text, TAX_KEYWORDS)) {
            deductionTaxes += amount
        } else if (matchesAny(text, PAYROLL_KEYWORDS)) {
            payrollFromEntries += amount
        } else if (matchesAny(text, SUPPLY_KEYWORDS)) {
            directSupplies += amount
        } else if (matchesAny(text, FINANCIAL_KEYWORDS)) {
            financialExpenses += amount
        } else {
            if (!operationalByCategory[cat]) {
                operationalByCategory[cat] = { amount: 0, count: 0, items: [] }
            }
            operationalByCategory[cat].amount += amount
            operationalByCategory[cat].count += 1
            operationalByCategory[cat].items.push({
                id: e.id,
                date: String(e.paid_date || e.due_date || '').slice(0, 10),
                description: e.description || cat,
                amount,
                status: e.status,
                payment_method: e.payment_method || null,
            })
        }
    }

    // Evita dupla contagem de repasses: prioriza medical_payroll quando existir na competência
    const directPayroll = payrollFromTable > 0 ? payrollFromTable : payrollFromEntries

    const deductionsTotal = deductionGlosas + deductionDiscountsRefunds + deductionTaxes
    const netRevenue = grossTotal - deductionsTotal
    const directTotal = directPayroll + directSupplies
    const grossProfit = netRevenue - directTotal
    const grossMarginPct = netRevenue > 0 ? (grossProfit / netRevenue) * 100 : 0

    const operationalTotal = Object.values(operationalByCategory).reduce((s, c) => s + c.amount, 0)
    const ebitda = grossProfit - operationalTotal
    const ebitdaMarginPct = netRevenue > 0 ? (ebitda / netRevenue) * 100 : 0

    const financialNet = financialRevenue - financialExpenses
    const netProfit = ebitda + financialNet
    const netMarginPct = netRevenue > 0 ? (netProfit / netRevenue) * 100 : 0

    const appointmentsCount = Math.max(periodAppts.length, payrollTotalAppts)
    const avgTicket = appointmentsCount > 0 ? grossTotal / appointmentsCount : 0

    return {
        grossPrivate,
        grossInsurance,
        grossOther,
        grossTotal,
        revenueSource,
        deductionGlosas,
        deductionDiscountsRefunds,
        deductionTaxes,
        deductionsTotal,
        netRevenue,
        directPayroll,
        directSupplies,
        directTotal,
        grossProfit,
        grossMarginPct,
        operationalByCategory,
        operationalTotal,
        ebitda,
        ebitdaMarginPct,
        financialRevenue,
        financialExpenses,
        financialNet,
        netProfit,
        netMarginPct,
        appointmentsCount,
        avgTicket,
    }
}

async function handleDreRequest(request: AxiomRequest, month: string, regime: 'cash' | 'accrual', unitId?: string | null) {
    const supabase = await createClient()

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
        return NextResponse.json({ success: false, error: 'Não autenticado' }, { status: 401 })
    }

    const { data: profile } = await supabase
        .from('users')
        .select('clinic_id, role')
        .eq('id', user.id)
        .single()

    if (!profile?.clinic_id || !['CLINIC_ADMIN', 'SUPER_ADMIN', 'FINANCIAL'].includes(profile.role)) {
        return NextResponse.json({ success: false, error: 'Sem permissão' }, { status: 403 })
    }

    const clinicId = profile.clinic_id
    const { data: clinicConfig } = await supabase
        .from('clinics')
        .select('name, cnpj, financial_cutoff_day')
        .eq('id', clinicId)
        .single()

    const cutoffDay = clinicConfig?.financial_cutoff_day || 1
    const [yearNum, monthNum] = month.split('-').map(Number)
    if (!yearNum || !monthNum || monthNum < 1 || monthNum > 12) {
        return NextResponse.json({ success: false, error: 'Mês inválido (use YYYY-MM)' }, { status: 400 })
    }

    const prevMonth = getPreviousMonth(month)
    const { startDate, endDate } = calculateFinancialPeriod(month, cutoffDay)
    const { startDate: prevStartDate, endDate: prevEndDate } = calculateFinancialPeriod(prevMonth, cutoffDay)

    // Intervalo amplo para suportar mês anterior + acumulado anual (Jan..Dez) em uma única rodada de queries
    const { startDate: yearFirstStart } = calculateFinancialPeriod(`${yearNum}-01`, cutoffDay)
    const { endDate: yearLastEnd } = calculateFinancialPeriod(`${yearNum}-12`, cutoffDay)
    const wideStart = prevStartDate < yearFirstStart ? prevStartDate : yearFirstStart
    const wideEnd = endDate > yearLastEnd ? endDate : yearLastEnd

    const [entriesRes, payrollRes, glosasRes, apptsRes, rulesRes] = await Promise.all([
        supabase
            .from('financial_entries')
            .select(`
                id, entry_type, amount, discount, status, due_date, paid_date, competence_date,
                description, payment_method, health_insurance_id, category_id,
                category_ref:financial_categories(id, name)
            `)
            .eq('clinic_id', clinicId)
            .neq('status', 'CANCELLED')
            .gte('due_date', wideStart)
            .lte('due_date', wideEnd)
            .limit(5000),
        supabase
            .from('medical_payroll')
            .select('reference_month, status, gross_revenue, gross_payroll, net_payroll, total_appointments, total_private_appointments, total_insurance_appointments')
            .eq('clinic_id', clinicId)
            .neq('status', 'CANCELLED')
            .gte('reference_month', `${yearNum - 1}-12-01`)
            .lte('reference_month', `${yearNum}-12-31`),
        supabase
            .from('tiss_guides')
            .select('execution_date, glosa_value')
            .eq('clinic_id', clinicId)
            .gt('glosa_value', 0)
            .gte('execution_date', wideStart)
            .lte('execution_date', wideEnd),
        supabase
            .from('appointments')
            .select('id, patient_id, appointment_type, appointment_date, health_insurance_plan_id')
            .eq('clinic_id', clinicId)
            .eq('status', 'COMPLETED')
            .gte('appointment_date', wideStart)
            .lte('appointment_date', wideEnd)
            .limit(10000),
        supabase
            .from('patient_reimbursement_rules')
            .select('patient_id, therapy_type, billing_amount')
            .eq('clinic_id', clinicId)
            .eq('is_active', true),
    ])

    const allEntries = entriesRes.data || []
    const allPayrolls = payrollRes.data || []
    const allGlosas = glosasRes.data || []
    const allAppts = apptsRes.data || []

    const rulesMap = new Map<string, any[]>()
    for (const rule of rulesRes.data || []) {
        if (!rulesMap.has(rule.patient_id)) rulesMap.set(rule.patient_id, [])
        rulesMap.get(rule.patient_id)!.push(rule)
    }

    const current = computeDreForPeriod({
        month,
        startDate,
        endDate,
        regime,
        entries: allEntries,
        payrolls: allPayrolls,
        glosas: allGlosas,
        appointments: allAppts,
        rulesMap,
    })

    const previous = computeDreForPeriod({
        month: prevMonth,
        startDate: prevStartDate,
        endDate: prevEndDate,
        regime,
        entries: allEntries,
        payrolls: allPayrolls,
        glosas: allGlosas,
        appointments: allAppts,
        rulesMap,
    })

    // Monta categorias operacionais ordenadas com AV% e AH%
    const allCatNames = Array.from(
        new Set([...Object.keys(current.operationalByCategory), ...Object.keys(previous.operationalByCategory)])
    )
    const operationalCategories = allCatNames
        .map((cat) => {
            const cur = current.operationalByCategory[cat] || { amount: 0, count: 0, items: [] }
            const prev = previous.operationalByCategory[cat] || { amount: 0, count: 0, items: [] }
            return {
                category: cat,
                amount: cur.amount,
                prev_amount: prev.amount,
                count: cur.count,
                av_pct: pctVertical(cur.amount, current.netRevenue),
                ah_pct: pctChange(cur.amount, prev.amount),
                items: cur.items,
            }
        })
        .filter((c) => c.amount > 0 || c.prev_amount > 0)
        .sort((a, b) => b.amount - a.amount)

    // Estrutura contábil completa da DRE (pronta para Tabela, Excel e PDF)
    const statementLines = [
        {
            code: '1',
            label: '(+) Receita Bruta Operacional',
            level: 'group',
            current: current.grossTotal,
            previous: previous.grossTotal,
            av_pct: pctVertical(current.grossTotal, current.netRevenue),
            ah_pct: pctChange(current.grossTotal, previous.grossTotal),
        },
        {
            code: '1.1',
            label: 'Atendimentos Particulares',
            level: 'item',
            current: current.grossPrivate,
            previous: previous.grossPrivate,
            av_pct: pctVertical(current.grossPrivate, current.netRevenue),
            ah_pct: pctChange(current.grossPrivate, previous.grossPrivate),
        },
        {
            code: '1.2',
            label: 'Convênios e Faturamento TISS',
            level: 'item',
            current: current.grossInsurance,
            previous: previous.grossInsurance,
            av_pct: pctVertical(current.grossInsurance, current.netRevenue),
            ah_pct: pctChange(current.grossInsurance, previous.grossInsurance),
        },
        ...(current.grossOther > 0 || previous.grossOther > 0
            ? [{
                  code: '1.3',
                  label: 'Outras Receitas Operacionais',
                  level: 'item',
                  current: current.grossOther,
                  previous: previous.grossOther,
                  av_pct: pctVertical(current.grossOther, current.netRevenue),
                  ah_pct: pctChange(current.grossOther, previous.grossOther),
              }]
            : []),
        {
            code: '2',
            label: '(-) Deduções da Receita',
            level: 'group',
            current: -current.deductionsTotal,
            previous: -previous.deductionsTotal,
            av_pct: pctVertical(current.deductionsTotal, current.netRevenue),
            ah_pct: pctChange(current.deductionsTotal, previous.deductionsTotal),
        },
        {
            code: '2.1',
            label: 'Glosas TISS no Período',
            level: 'item',
            current: -current.deductionGlosas,
            previous: -previous.deductionGlosas,
            av_pct: pctVertical(current.deductionGlosas, current.netRevenue),
            ah_pct: pctChange(current.deductionGlosas, previous.deductionGlosas),
        },
        {
            code: '2.2',
            label: 'Descontos e Estornos',
            level: 'item',
            current: -current.deductionDiscountsRefunds,
            previous: -previous.deductionDiscountsRefunds,
            av_pct: pctVertical(current.deductionDiscountsRefunds, current.netRevenue),
            ah_pct: pctChange(current.deductionDiscountsRefunds, previous.deductionDiscountsRefunds),
        },
        {
            code: '2.3',
            label: 'Impostos sobre Faturamento',
            level: 'item',
            current: -current.deductionTaxes,
            previous: -previous.deductionTaxes,
            av_pct: pctVertical(current.deductionTaxes, current.netRevenue),
            ah_pct: pctChange(current.deductionTaxes, previous.deductionTaxes),
        },
        {
            code: '3',
            label: '(=) Receita Líquida Operacional',
            level: 'subtotal',
            current: current.netRevenue,
            previous: previous.netRevenue,
            av_pct: current.netRevenue > 0 ? 100 : 0,
            ah_pct: pctChange(current.netRevenue, previous.netRevenue),
        },
        {
            code: '4',
            label: '(-) Custos Diretos e Variáveis',
            level: 'group',
            current: -current.directTotal,
            previous: -previous.directTotal,
            av_pct: pctVertical(current.directTotal, current.netRevenue),
            ah_pct: pctChange(current.directTotal, previous.directTotal),
        },
        {
            code: '4.1',
            label: 'Repasses a Profissionais',
            level: 'item',
            current: -current.directPayroll,
            previous: -previous.directPayroll,
            av_pct: pctVertical(current.directPayroll, current.netRevenue),
            ah_pct: pctChange(current.directPayroll, previous.directPayroll),
        },
        {
            code: '4.2',
            label: 'Insumos Clínicos e Materiais',
            level: 'item',
            current: -current.directSupplies,
            previous: -previous.directSupplies,
            av_pct: pctVertical(current.directSupplies, current.netRevenue),
            ah_pct: pctChange(current.directSupplies, previous.directSupplies),
        },
        {
            code: '5',
            label: '(=) Margem de Contribuição (Lucro Bruto)',
            level: 'subtotal',
            current: current.grossProfit,
            previous: previous.grossProfit,
            av_pct: current.grossMarginPct,
            ah_pct: pctChange(current.grossProfit, previous.grossProfit),
        },
        {
            code: '6',
            label: '(-) Despesas Operacionais (Fixas e Administrativas)',
            level: 'group',
            current: -current.operationalTotal,
            previous: -previous.operationalTotal,
            av_pct: pctVertical(current.operationalTotal, current.netRevenue),
            ah_pct: pctChange(current.operationalTotal, previous.operationalTotal),
        },
        ...operationalCategories.map((c, idx) => ({
            code: `6.${idx + 1}`,
            label: c.category,
            level: 'category',
            current: -c.amount,
            previous: -c.prev_amount,
            av_pct: c.av_pct,
            ah_pct: c.ah_pct,
            count: c.count,
            items: c.items,
        })),
        {
            code: '7',
            label: '(=) Resultado Operacional (EBITDA)',
            level: 'subtotal',
            current: current.ebitda,
            previous: previous.ebitda,
            av_pct: current.ebitdaMarginPct,
            ah_pct: pctChange(current.ebitda, previous.ebitda),
        },
        {
            code: '8',
            label: '(+/-) Resultado Financeiro e Não Operacional',
            level: 'group',
            current: current.financialNet,
            previous: previous.financialNet,
            av_pct: pctVertical(Math.abs(current.financialNet), current.netRevenue),
            ah_pct: pctChange(current.financialNet, previous.financialNet),
        },
        {
            code: '9',
            label: '(=) Resultado Líquido do Exercício',
            level: 'total',
            current: current.netProfit,
            previous: previous.netProfit,
            av_pct: current.netMarginPct,
            ah_pct: pctChange(current.netProfit, previous.netProfit),
        },
    ]

    // Acompanhamento Diário (padrão Hotelaria — dia a dia no período selecionado)
    const periodDays = enumerateDays(startDate, endDate)
    const dailyMap: Record<string, { sessions: number; revenue: number; expenses: number }> = {}
    for (const d of periodDays) {
        dailyMap[d] = { sessions: 0, revenue: 0, expenses: 0 }
    }

    for (const e of allEntries) {
        if (e.status === 'CANCELLED') continue
        if (regime === 'cash' && e.status !== 'PAID') continue
        const d = String(regime === 'cash' ? (e.paid_date || e.due_date || '') : (e.competence_date || e.due_date || '')).slice(0, 10)
        if (!dailyMap[d]) continue
        if (e.entry_type === 'INCOME') dailyMap[d].revenue += Number(e.amount) || 0
        else if (e.entry_type === 'EXPENSE') dailyMap[d].expenses += Number(e.amount) || 0
    }

    for (const apt of allAppts) {
        const d = String(apt.appointment_date || '').slice(0, 10)
        if (!dailyMap[d]) continue
        dailyMap[d].sessions += 1
        if (current.revenueSource !== 'entries' && rulesMap.size > 0) {
            const patientRules = rulesMap.get(apt.patient_id)
            if (patientRules && patientRules.length > 0) {
                const matched =
                    patientRules.find(
                        (r: any) => r.therapy_type?.toLowerCase() === (apt.appointment_type || '').toLowerCase()
                    ) || patientRules[0]
                dailyMap[d].revenue += Number(matched.billing_amount) || 0
            }
        }
    }

    let accRevenue = 0
    let accExpenses = 0
    const daily = periodDays.map((d) => {
        const row = dailyMap[d]
        accRevenue += row.revenue
        accExpenses += row.expenses
        const [, mm, dd] = d.split('-')
        return {
            date: d,
            label: `${dd}/${mm}`,
            sessions: row.sessions,
            revenue: row.revenue,
            expenses: row.expenses,
            net_day: row.revenue - row.expenses,
            accumulated_revenue: accRevenue,
            accumulated_result: accRevenue - accExpenses,
        }
    })

    // Acumulado Anual (YTD — Jan a Dez do ano selecionado)
    const annual = []
    for (let m = 1; m <= 12; m++) {
        const mKey = `${yearNum}-${String(m).padStart(2, '0')}`
        const mPeriod = calculateFinancialPeriod(mKey, cutoffDay)
        const mDre = computeDreForPeriod({
            month: mKey,
            startDate: mPeriod.startDate,
            endDate: mPeriod.endDate,
            regime,
            entries: allEntries,
            payrolls: allPayrolls,
            glosas: allGlosas,
            appointments: allAppts,
            rulesMap,
        })
        annual.push({
            month: mKey,
            label: `${MONTH_SHORT[m - 1]}/${String(yearNum).slice(2)}`,
            full_label: `${MONTH_FULL[m - 1]} ${yearNum}`,
            gross_revenue: mDre.grossTotal,
            deductions: mDre.deductionsTotal,
            net_revenue: mDre.netRevenue,
            direct_costs: mDre.directTotal,
            operational_expenses: mDre.operationalTotal,
            ebitda: mDre.ebitda,
            net_profit: mDre.netProfit,
            margin_pct: mDre.netMarginPct,
            sessions: mDre.appointmentsCount,
        })
    }

    const annualTotals = annual.reduce(
        (acc, r) => ({
            gross_revenue: acc.gross_revenue + r.gross_revenue,
            deductions: acc.deductions + r.deductions,
            net_revenue: acc.net_revenue + r.net_revenue,
            direct_costs: acc.direct_costs + r.direct_costs,
            operational_expenses: acc.operational_expenses + r.operational_expenses,
            ebitda: acc.ebitda + r.ebitda,
            net_profit: acc.net_profit + r.net_profit,
            sessions: acc.sessions + r.sessions,
        }),
        {
            gross_revenue: 0,
            deductions: 0,
            net_revenue: 0,
            direct_costs: 0,
            operational_expenses: 0,
            ebitda: 0,
            net_profit: 0,
            sessions: 0,
        }
    )

    // Detalhamento de lançamentos do período (para auditoria / aba Excel)
    const entriesDetail = allEntries
        .filter((e) => {
            if (e.status === 'CANCELLED') return false
            if (regime === 'cash' && e.status !== 'PAID') return false
            const d = String(regime === 'cash' ? (e.paid_date || e.due_date || '') : (e.competence_date || e.due_date || '')).slice(0, 10)
            return d >= startDate && d <= endDate
        })
        .slice(0, 500)
        .map((e) => ({
            id: e.id,
            date: String(e.paid_date || e.due_date || '').slice(0, 10),
            due_date: String(e.due_date || '').slice(0, 10),
            entry_type: e.entry_type,
            category: getCategoryLabel(e),
            description: e.description || '-',
            payment_method: e.payment_method || '-',
            status: e.status,
            amount: Number(e.amount) || 0,
        }))

    // Salva snapshot em monthly_closures sem interromper o retorno caso a tabela difira
    try {
        await supabase.from('monthly_closures').upsert(
            {
                clinic_id: clinicId,
                unit_id: unitId || null,
                reference_month: `${month}-01`,
                total_revenue: current.grossTotal,
                revenue_private: current.grossPrivate,
                revenue_insurance: current.grossInsurance,
                total_expenses: current.operationalTotal,
                expense_payroll: current.directPayroll,
                net_profit: current.netProfit,
                profit_margin: current.netMarginPct,
                total_appointments: current.appointmentsCount,
                average_ticket: current.avgTicket,
            },
            { onConflict: 'clinic_id,unit_id,reference_month' }
        )
    } catch {
        // Snapshots são auxiliares e não devem bloquear a visualização da DRE
    }

    const legacyByCategory: Record<string, number> = {}
    operationalCategories.forEach((c) => {
        legacyByCategory[c.category] = c.amount
    })

    return NextResponse.json({
        success: true,
        data: {
            clinic: {
                name: clinicConfig?.name || 'Clínica',
                cnpj: clinicConfig?.cnpj || '',
            },
            regime,
            revenue_source: current.revenueSource,
            period: {
                month,
                prev_month: prevMonth,
                start: startDate,
                end: endDate,
                cutoff_day: cutoffDay,
                label: `${MONTH_FULL[monthNum - 1]} de ${yearNum}`,
                prev_label: `${MONTH_FULL[Number(prevMonth.split('-')[1]) - 1]} de ${prevMonth.split('-')[0]}`,
            },
            summary: {
                gross_revenue: current.grossTotal,
                deductions: current.deductionsTotal,
                net_revenue: current.netRevenue,
                direct_costs: current.directTotal,
                gross_profit: current.grossProfit,
                gross_margin_pct: current.grossMarginPct,
                operational_expenses: current.operationalTotal,
                ebitda: current.ebitda,
                ebitda_margin_pct: current.ebitdaMarginPct,
                financial_net: current.financialNet,
                net_profit: current.netProfit,
                net_margin_pct: current.netMarginPct,
                ah_gross_revenue: pctChange(current.grossTotal, previous.grossTotal),
                ah_net_revenue: pctChange(current.netRevenue, previous.netRevenue),
                ah_ebitda: pctChange(current.ebitda, previous.ebitda),
                ah_net_profit: pctChange(current.netProfit, previous.netProfit),
            },
            statement: statementLines,
            daily,
            annual,
            annual_totals: {
                ...annualTotals,
                margin_pct: annualTotals.net_revenue > 0 ? (annualTotals.net_profit / annualTotals.net_revenue) * 100 : 0,
            },
            entries_detail: entriesDetail,
            // Campos legados preservados para compatibilidade
            revenue: {
                total: current.grossTotal,
                private: current.grossPrivate,
                insurance: current.grossInsurance,
            },
            expenses: {
                total: current.operationalTotal + current.directTotal,
                operational: current.operationalTotal,
                payroll: current.directPayroll,
                by_category: legacyByCategory,
            },
            result: {
                net_profit: current.netProfit,
                profit_margin: current.netMarginPct,
            },
            kpis: {
                total_appointments: current.appointmentsCount,
                average_ticket: current.avgTicket,
            },
        },
    })
}

export const GET = withAxiom(async (request: AxiomRequest) => {
    try {
        const sp = request.nextUrl.searchParams
        const now = new Date()
        const month = sp.get('month') || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
        const regime = sp.get('regime') === 'accrual' ? 'accrual' : 'cash'
        const unitId = sp.get('unit_id')
        return await handleDreRequest(request, month, regime, unitId)
    } catch (error: any) {
        request.log.error('financial/dre', { error: error instanceof Error ? error.message : String(error) })
        return NextResponse.json({ success: false, error: error.message || 'Erro ao gerar DRE' }, { status: 500 })
    }
})

export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        const body = await request.json()
        const now = new Date()
        const month = body?.month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
        const regime = body?.regime === 'accrual' ? 'accrual' : 'cash'
        const unitId = body?.unit_id || null
        return await handleDreRequest(request, month, regime, unitId)
    } catch (error: any) {
        request.log.error('financial/dre', { error: error instanceof Error ? error.message : String(error) })
        return NextResponse.json({ success: false, error: error.message || 'Erro ao gerar DRE' }, { status: 500 })
    }
})
