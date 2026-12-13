'use client'

import { useState, useEffect, useCallback } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Skeleton } from '@/components/ui/skeleton'
import {
    TrendingUp, TrendingDown, DollarSign, ArrowUpCircle, ArrowDownCircle,
    Calendar, Loader2, FileText, ChevronLeft, ChevronRight,
    Users, CreditCard, AlertTriangle, Clock, BarChart3,
    FileSpreadsheet, Download,
} from 'lucide-react'
import { toast } from 'sonner'

const MONTH_NAMES = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]

interface ClosingData {
    clinic_name?: string
    revenue_source?: 'entries' | 'payroll' | 'production'
    period: { month: number; year: number; startDate: string; endDate: string; cutoffDay?: number }
    summary: {
        total_income: number
        total_expense: number
        total_payroll?: number
        net_result: number
        total_sessions: number
        ticket_medio: number
        total_pending: number
        pending_count: number
    }
    comparison: {
        prev_income: number
        prev_expense: number
        prev_result: number
        prev_sessions: number
        income_variation: number
        expense_variation: number
        result_variation: number
        session_variation: number
    }
    breakdown: {
        by_professional: { name: string; sessions: number; revenue: number; payroll?: number }[]
        by_payment_method: { method: string; amount: number }[]
        by_income_category: { category: string; amount: number }[]
        by_expense_category: { category: string; amount: number }[]
    }
    pending_items: {
        id: string
        description: string
        amount: number
        due_date: string
        status: string
        entry_type: string
        category: { name: string } | null
    }[]
}

export default function FechamentoFinanceiroPage() {
    const now = new Date()
    const [month, setMonth] = useState(now.getMonth() + 1)
    const [year, setYear] = useState(now.getFullYear())
    const [loading, setLoading] = useState(true)
    const [exporting, setExporting] = useState<'excel' | 'pdf' | null>(null)
    const [data, setData] = useState<ClosingData | null>(null)

    const fetchData = useCallback(async () => {
        setLoading(true)
        try {
            const res = await fetch(`/api/financial/closing?month=${month}&year=${year}`)
            if (res.ok) {
                const json = await res.json()
                if (json.success) setData(json.data)
            } else {
                toast.error('Erro ao carregar dados de fechamento mensal')
            }
        } catch {
            toast.error('Erro de conexão')
        } finally {
            setLoading(false)
        }
    }, [month, year])

    useEffect(() => {
        fetchData()
    }, [fetchData])

    const prevMonth = () => {
        if (month === 1) {
            setMonth(12)
            setYear((y) => y - 1)
        } else {
            setMonth((m) => m - 1)
        }
    }

    const isCurrentMonth = month === now.getMonth() + 1 && year === now.getFullYear()

    const nextMonth = () => {
        if (isCurrentMonth) return
        if (month === 12) {
            setMonth(1)
            setYear((y) => y + 1)
        } else {
            setMonth((m) => m + 1)
        }
    }

    const fmt = (value: number) =>
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value || 0)

    const fmtPct = (value: number) => {
        const sign = value > 0 ? '+' : ''
        return `${sign}${value.toFixed(1)}%`
    }

    const getVariationColor = (value: number, inverse = false) => {
        if (value === 0) return 'text-muted-foreground'
        if (inverse) return value > 0 ? 'text-rose-600' : 'text-[#155E4B]'
        return value > 0 ? 'text-[#155E4B]' : 'text-rose-600'
    }

    const getVariationIcon = (value: number) => {
        if (value > 0) return <TrendingUp className="h-3 w-3" />
        if (value < 0) return <TrendingDown className="h-3 w-3" />
        return null
    }

    const yearOptions: number[] = []
    for (let y = now.getFullYear(); y >= now.getFullYear() - 3; y--) {
        yearOptions.push(y)
    }

    const handleExportExcel = async () => {
        if (!data) return
        setExporting('excel')
        try {
            const ExcelJS = (await import('exceljs')).default
            const wb = new ExcelJS.Workbook()

            const wsResumo = wb.addWorksheet('Resumo Mensal')
            wsResumo.columns = [
                { header: 'Indicador', key: 'label', width: 34 },
                { header: 'Mês Atual', key: 'current', width: 18 },
                { header: 'Mês Anterior', key: 'prev', width: 18 },
                { header: 'Variação (%)', key: 'var', width: 16 },
            ]
            wsResumo.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
            wsResumo.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF155E4B' } }

            const summaryRows = [
                { label: 'Receitas', current: data.summary.total_income, prev: data.comparison.prev_income, var: fmtPct(data.comparison.income_variation) },
                { label: 'Despesas', current: data.summary.total_expense, prev: data.comparison.prev_expense, var: fmtPct(data.comparison.expense_variation) },
                { label: 'Resultado Líquido', current: data.summary.net_result, prev: data.comparison.prev_result, var: fmtPct(data.comparison.result_variation) },
                { label: 'Ticket Médio', current: data.summary.ticket_medio, prev: 0, var: '-' },
                { label: 'Pendências', current: data.summary.total_pending, prev: 0, var: `${data.summary.pending_count} itens` },
            ]
            summaryRows.forEach((r) => {
                const row = wsResumo.addRow(r)
                row.getCell('current').numFmt = 'R$ #,##0.00'
                row.getCell('prev').numFmt = 'R$ #,##0.00'
            })

            const wsProf = wb.addWorksheet('Por Profissional')
            wsProf.columns = [
                { header: 'Profissional', key: 'name', width: 32 },
                { header: 'Sessões', key: 'sessions', width: 12 },
                { header: 'Receita (R$)', key: 'revenue', width: 18 },
                { header: 'Repasse (R$)', key: 'payroll', width: 18 },
            ]
            wsProf.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
            wsProf.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF155E4B' } }
            data.breakdown.by_professional.forEach((p) => {
                const row = wsProf.addRow({
                    name: p.name,
                    sessions: p.sessions,
                    revenue: p.revenue,
                    payroll: p.payroll || 0,
                })
                row.getCell('revenue').numFmt = 'R$ #,##0.00'
                row.getCell('payroll').numFmt = 'R$ #,##0.00'
            })

            const buffer = await wb.xlsx.writeBuffer()
            const blob = new Blob([buffer], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            })
            const url = URL.createObjectURL(blob)
            const link = document.createElement('a')
            link.href = url
            link.download = `fechamento-mensal-${year}-${String(month).padStart(2, '0')}.xlsx`
            link.click()
            URL.revokeObjectURL(url)
            toast.success('Fechamento exportado em Excel')
        } catch {
            toast.error('Erro ao exportar Excel')
        } finally {
            setExporting(null)
        }
    }

    const handleExportPdf = async () => {
        if (!data) return
        setExporting('pdf')
        try {
            const { jsPDF } = await import('jspdf')
            const autoTable = (await import('jspdf-autotable')).default
            const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })

            doc.setFillColor(21, 94, 75)
            doc.rect(0, 0, 210, 26, 'F')
            doc.setTextColor(255, 255, 255)
            doc.setFontSize(15)
            doc.text('FECHAMENTO MENSAL FINANCEIRO', 14, 12)
            doc.setFontSize(10)
            doc.text(
                `${data.clinic_name || 'Clínica'}  •  ${MONTH_NAMES[month - 1]} / ${year}  (${data.period.startDate} a ${data.period.endDate})`,
                14,
                20
            )

            doc.setTextColor(30, 41, 59)
            autoTable(doc, {
                startY: 32,
                head: [['Indicador', 'Mês Atual', 'Mês Anterior', 'Variação']],
                body: [
                    ['Receitas', fmt(data.summary.total_income), fmt(data.comparison.prev_income), fmtPct(data.comparison.income_variation)],
                    ['Despesas', fmt(data.summary.total_expense), fmt(data.comparison.prev_expense), fmtPct(data.comparison.expense_variation)],
                    ['Resultado Líquido', fmt(data.summary.net_result), fmt(data.comparison.prev_result), fmtPct(data.comparison.result_variation)],
                    ['Sessões Realizadas', String(data.summary.total_sessions), String(data.comparison.prev_sessions), fmtPct(data.comparison.session_variation)],
                    ['Ticket Médio', fmt(data.summary.ticket_medio), '-', '-'],
                    ['Pendências', fmt(data.summary.total_pending), '-', `${data.summary.pending_count} item(ns)`],
                ],
                theme: 'grid',
                headStyles: { fillColor: [21, 94, 75] },
                styles: { fontSize: 9 },
            })

            const afterSummaryY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 10 : 100
            if (data.breakdown.by_professional.length > 0) {
                doc.setFontSize(11)
                doc.text('Receita por Profissional', 14, afterSummaryY)
                const profTotal = data.breakdown.by_professional.reduce((a, b) => a + b.revenue, 0)
                autoTable(doc, {
                    startY: afterSummaryY + 4,
                    head: [['Profissional', 'Sessões', 'Receita', '% Total']],
                    body: data.breakdown.by_professional.map((p) => [
                        p.name,
                        String(p.sessions),
                        fmt(p.revenue),
                        profTotal > 0 ? `${((p.revenue / profTotal) * 100).toFixed(1)}%` : '-',
                    ]),
                    theme: 'striped',
                    headStyles: { fillColor: [21, 94, 75] },
                    styles: { fontSize: 9 },
                })
            }

            doc.save(`fechamento-mensal-${year}-${String(month).padStart(2, '0')}.pdf`)
            toast.success('Fechamento exportado em PDF')
        } catch {
            toast.error('Erro ao exportar PDF')
        } finally {
            setExporting(null)
        }
    }

    const totalProfRevenue = data?.breakdown.by_professional.reduce((a, b) => a + b.revenue, 0) || 0
    const profPctDenominator = Math.max(data?.summary.total_income || 0, totalProfRevenue)

    return (
        <div className="max-w-[1600px] mx-auto py-5 px-2 sm:px-4 space-y-6">
            {/* Cabeçalho */}
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 pb-4 border-b border-border">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 bg-[#E8F2EE] border border-[#155E4B]/20 rounded-lg text-[#155E4B] flex items-center justify-center shrink-0">
                        <FileText className="h-4 w-4" />
                    </div>
                    <div>
                        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
                            Fechamento Mensal
                        </h1>
                        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                            Resumo consolidado de receitas, despesas, produtividade e pendências
                        </p>
                    </div>
                </div>

                {/* Navegação de Competência + Exportações */}
                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        variant="outline"
                        size="icon"
                        onClick={prevMonth}
                        className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px]"
                        title="Mês anterior"
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </Button>

                    <Select value={String(month)} onValueChange={(v) => setMonth(parseInt(v))}>
                        <SelectTrigger className="w-36 min-h-[44px] sm:min-h-[40px] text-xs font-medium">
                            <Calendar className="h-3.5 w-3.5 mr-1.5" />
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {MONTH_NAMES.map((name, i) => (
                                <SelectItem key={i} value={String(i + 1)}>
                                    {name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    <Select value={String(year)} onValueChange={(v) => setYear(parseInt(v))}>
                        <SelectTrigger className="w-24 min-h-[44px] sm:min-h-[40px] text-xs font-medium">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {yearOptions.map((y) => (
                                <SelectItem key={y} value={String(y)}>
                                    {y}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    <Button
                        variant="outline"
                        size="icon"
                        onClick={nextMonth}
                        disabled={isCurrentMonth}
                        className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px]"
                        title="Próximo mês"
                    >
                        <ChevronRight className="h-4 w-4" />
                    </Button>

                    <Button
                        variant="outline"
                        onClick={handleExportExcel}
                        disabled={!data || exporting !== null}
                        className="min-h-[44px] sm:min-h-[40px] text-xs gap-1.5"
                    >
                        {exporting === 'excel' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4 text-[#155E4B]" />}
                        Excel
                    </Button>

                    <Button
                        variant="outline"
                        onClick={handleExportPdf}
                        disabled={!data || exporting !== null}
                        className="min-h-[44px] sm:min-h-[40px] text-xs gap-1.5"
                    >
                        {exporting === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4 text-[#155E4B]" />}
                        PDF
                    </Button>
                </div>
            </div>

            {/* Metadados da Competência */}
            <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="text-xs px-3 py-1 font-medium">
                    <Calendar className="h-3.5 w-3.5 mr-1.5" />
                    {MONTH_NAMES[month - 1]} de {year}
                </Badge>
                {isCurrentMonth && (
                    <Badge variant="outline" className="bg-[#E8F2EE] text-[#155E4B] border-[#155E4B]/25 text-xs font-medium">
                        Mês em andamento
                    </Badge>
                )}
                {data?.revenue_source && data.revenue_source !== 'entries' && (
                    <Badge variant="outline" className="text-xs text-muted-foreground font-normal">
                        {data.revenue_source === 'payroll'
                            ? 'Receita consolidada via Folha de Repasse (sem lançamentos manuais liquidados)'
                            : 'Receita consolidada via Produção de Atendimentos'}
                    </Badge>
                )}
            </div>

            {loading ? (
                <div className="space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
                        {[1, 2, 3, 4, 5, 6].map((i) => (
                            <Skeleton key={i} className="h-28 rounded-xl" />
                        ))}
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <Skeleton className="h-72 rounded-xl" />
                        <Skeleton className="h-72 rounded-xl" />
                    </div>
                </div>
            ) : data ? (
                <>
                    {/* KPIs do Fechamento */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
                        <Card className="border-border shadow-xs">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Receitas</CardTitle>
                                <ArrowUpCircle className="h-4 w-4 text-[#155E4B]" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-xl font-semibold text-[#155E4B] tabular-nums">{fmt(data.summary.total_income)}</div>
                                <div className={`flex items-center gap-1 text-xs mt-1 ${getVariationColor(data.comparison.income_variation)}`}>
                                    {getVariationIcon(data.comparison.income_variation)}
                                    {fmtPct(data.comparison.income_variation)} vs mês anterior
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="border-border shadow-xs">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Despesas</CardTitle>
                                <ArrowDownCircle className="h-4 w-4 text-rose-600" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-xl font-semibold text-rose-600 tabular-nums">{fmt(data.summary.total_expense)}</div>
                                <div className={`flex items-center gap-1 text-xs mt-1 ${getVariationColor(data.comparison.expense_variation, true)}`}>
                                    {getVariationIcon(data.comparison.expense_variation)}
                                    {fmtPct(data.comparison.expense_variation)} vs mês anterior
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="border-border shadow-xs">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Resultado Líquido</CardTitle>
                                {data.summary.net_result >= 0 ? (
                                    <TrendingUp className="h-4 w-4 text-[#155E4B]" />
                                ) : (
                                    <TrendingDown className="h-4 w-4 text-rose-600" />
                                )}
                            </CardHeader>
                            <CardContent>
                                <div className={`text-xl font-semibold tabular-nums ${data.summary.net_result >= 0 ? 'text-[#155E4B]' : 'text-rose-600'}`}>
                                    {fmt(data.summary.net_result)}
                                </div>
                                <div className={`flex items-center gap-1 text-xs mt-1 ${getVariationColor(data.comparison.result_variation)}`}>
                                    {getVariationIcon(data.comparison.result_variation)}
                                    {fmtPct(data.comparison.result_variation)} vs mês anterior
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="border-border shadow-xs">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Sessões</CardTitle>
                                <Users className="h-4 w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-xl font-semibold text-foreground tabular-nums">{data.summary.total_sessions}</div>
                                <div className={`flex items-center gap-1 text-xs mt-1 ${getVariationColor(data.comparison.session_variation)}`}>
                                    {getVariationIcon(data.comparison.session_variation)}
                                    {fmtPct(data.comparison.session_variation)} vs mês anterior
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="border-border shadow-xs">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Ticket Médio</CardTitle>
                                <DollarSign className="h-4 w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-xl font-semibold text-foreground tabular-nums">{fmt(data.summary.ticket_medio)}</div>
                                <p className="text-xs text-muted-foreground mt-1">Por sessão realizada</p>
                            </CardContent>
                        </Card>

                        <Card className="border-border shadow-xs">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Pendências</CardTitle>
                                <AlertTriangle className="h-4 w-4 text-amber-600" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-xl font-semibold text-amber-700 tabular-nums">{fmt(data.summary.total_pending)}</div>
                                <p className="text-xs text-muted-foreground mt-1">
                                    {data.summary.pending_count} {data.summary.pending_count === 1 ? 'lançamento' : 'lançamentos'}
                                </p>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Tabelas Analíticas */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <Card className="border-border shadow-xs">
                            <CardHeader>
                                <CardTitle className="text-base font-semibold flex items-center gap-2">
                                    <Users className="h-4 w-4 text-[#155E4B]" />
                                    Receita por Profissional
                                </CardTitle>
                                <CardDescription className="text-xs">Produtividade individual na competência</CardDescription>
                            </CardHeader>
                            <CardContent>
                                {data.breakdown.by_professional.length === 0 ? (
                                    <p className="text-sm text-muted-foreground text-center py-6">Nenhum dado para este mês</p>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <Table>
                                            <TableHeader>
                                                <TableRow>
                                                    <TableHead>Profissional</TableHead>
                                                    <TableHead className="text-center">Sessões</TableHead>
                                                    <TableHead className="text-right">Receita</TableHead>
                                                    <TableHead className="text-right">% Total</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {data.breakdown.by_professional.map((item, i) => (
                                                    <TableRow key={i}>
                                                        <TableCell className="font-medium text-foreground">{item.name}</TableCell>
                                                        <TableCell className="text-center">
                                                            <Badge variant="secondary" className="font-mono">{item.sessions}</Badge>
                                                        </TableCell>
                                                        <TableCell className="text-right font-medium text-[#155E4B] tabular-nums">
                                                            {fmt(item.revenue)}
                                                        </TableCell>
                                                        <TableCell className="text-right text-muted-foreground tabular-nums">
                                                            {profPctDenominator > 0
                                                                ? `${((item.revenue / profPctDenominator) * 100).toFixed(1)}%`
                                                                : '—'}
                                                        </TableCell>
                                                    </TableRow>
                                                ))}
                                                <TableRow className="bg-muted/40 font-semibold">
                                                    <TableCell>Total</TableCell>
                                                    <TableCell className="text-center font-mono">
                                                        {data.breakdown.by_professional.reduce((a, b) => a + b.sessions, 0)}
                                                    </TableCell>
                                                    <TableCell className="text-right text-[#155E4B] tabular-nums">
                                                        {fmt(totalProfRevenue)}
                                                    </TableCell>
                                                    <TableCell className="text-right tabular-nums">
                                                        {profPctDenominator > 0
                                                            ? `${((totalProfRevenue / profPctDenominator) * 100).toFixed(1)}%`
                                                            : '—'}
                                                    </TableCell>
                                                </TableRow>
                                            </TableBody>
                                        </Table>
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        <Card className="border-border shadow-xs">
                            <CardHeader>
                                <CardTitle className="text-base font-semibold flex items-center gap-2">
                                    <CreditCard className="h-4 w-4 text-[#155E4B]" />
                                    Receita por Forma de Pagamento
                                </CardTitle>
                                <CardDescription className="text-xs">Distribuição dos recebimentos liquidados</CardDescription>
                            </CardHeader>
                            <CardContent>
                                {data.breakdown.by_payment_method.length === 0 ? (
                                    <p className="text-sm text-muted-foreground text-center py-6">
                                        Nenhum lançamento liquidado com forma de pagamento neste mês
                                    </p>
                                ) : (
                                    <div className="space-y-3">
                                        {data.breakdown.by_payment_method.map((item, i) => {
                                            const pct = data.summary.total_income > 0 ? (item.amount / data.summary.total_income) * 100 : 0
                                            return (
                                                <div key={i} className="space-y-1">
                                                    <div className="flex justify-between text-sm">
                                                        <span className="font-medium text-foreground">{item.method}</span>
                                                        <span className="text-[#155E4B] font-medium tabular-nums">{fmt(item.amount)}</span>
                                                    </div>
                                                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                                                        <div
                                                            className="h-full bg-[#155E4B] rounded-full transition-all duration-500"
                                                            style={{ width: `${Math.min(pct, 100)}%` }}
                                                        />
                                                    </div>
                                                    <p className="text-xs text-muted-foreground text-right tabular-nums">{pct.toFixed(1)}%</p>
                                                </div>
                                            )
                                        })}
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        <Card className="border-border shadow-xs">
                            <CardHeader>
                                <CardTitle className="text-base font-semibold flex items-center gap-2">
                                    <ArrowUpCircle className="h-4 w-4 text-[#155E4B]" />
                                    Receitas por Categoria
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                {data.breakdown.by_income_category.length === 0 ? (
                                    <p className="text-sm text-muted-foreground text-center py-6">Nenhum dado para este mês</p>
                                ) : (
                                    <div className="space-y-3">
                                        {data.breakdown.by_income_category.map((item, i) => {
                                            const pct = data.summary.total_income > 0 ? (item.amount / data.summary.total_income) * 100 : 0
                                            return (
                                                <div key={i} className="space-y-1">
                                                    <div className="flex justify-between text-sm">
                                                        <span className="font-medium text-foreground">{item.category}</span>
                                                        <span className="text-[#155E4B] font-medium tabular-nums">{fmt(item.amount)}</span>
                                                    </div>
                                                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                                                        <div
                                                            className="h-full bg-[#155E4B] rounded-full transition-all duration-500"
                                                            style={{ width: `${Math.min(pct, 100)}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            )
                                        })}
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        <Card className="border-border shadow-xs">
                            <CardHeader>
                                <CardTitle className="text-base font-semibold flex items-center gap-2">
                                    <ArrowDownCircle className="h-4 w-4 text-rose-600" />
                                    Despesas por Categoria
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                {data.breakdown.by_expense_category.length === 0 ? (
                                    <p className="text-sm text-muted-foreground text-center py-6">Nenhum dado para este mês</p>
                                ) : (
                                    <div className="space-y-3">
                                        {data.breakdown.by_expense_category.map((item, i) => {
                                            const pct = data.summary.total_expense > 0 ? (item.amount / data.summary.total_expense) * 100 : 0
                                            return (
                                                <div key={i} className="space-y-1">
                                                    <div className="flex justify-between text-sm">
                                                        <span className="font-medium text-foreground">{item.category}</span>
                                                        <span className="text-rose-600 font-medium tabular-nums">{fmt(item.amount)}</span>
                                                    </div>
                                                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                                                        <div
                                                            className="h-full bg-rose-600 rounded-full transition-all duration-500"
                                                            style={{ width: `${Math.min(pct, 100)}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            )
                                        })}
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>

                    {/* Pendências */}
                    {data.pending_items.length > 0 && (
                        <Card className="border-border shadow-xs">
                            <CardHeader>
                                <CardTitle className="text-base font-semibold flex items-center gap-2">
                                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                                    Lançamentos Pendentes e Vencidos
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    {data.summary.pending_count}{' '}
                                    {data.summary.pending_count === 1 ? 'item pendente' : 'itens pendentes'} no mês
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="overflow-x-auto">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Descrição</TableHead>
                                                <TableHead>Tipo</TableHead>
                                                <TableHead>Vencimento</TableHead>
                                                <TableHead>Situação</TableHead>
                                                <TableHead className="text-right">Valor</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {data.pending_items.map((item) => (
                                                <TableRow key={item.id}>
                                                    <TableCell className="font-medium text-foreground">{item.description}</TableCell>
                                                    <TableCell>
                                                        <Badge
                                                            variant="outline"
                                                            className={
                                                                item.entry_type === 'INCOME'
                                                                    ? 'bg-[#E8F2EE] text-[#155E4B] border-[#155E4B]/25'
                                                                    : 'bg-rose-50 text-rose-700 border-rose-200'
                                                            }
                                                        >
                                                            {item.entry_type === 'INCOME' ? 'Receita' : 'Despesa'}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="tabular-nums">
                                                        {new Date(item.due_date.slice(0, 10) + 'T12:00:00').toLocaleDateString('pt-BR')}
                                                    </TableCell>
                                                    <TableCell>
                                                        {item.status === 'OVERDUE' ? (
                                                            <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-200">
                                                                <AlertTriangle className="h-3 w-3 mr-1" />
                                                                Vencido
                                                            </Badge>
                                                        ) : (
                                                            <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200">
                                                                <Clock className="h-3 w-3 mr-1" />
                                                                Pendente
                                                            </Badge>
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="text-right font-medium tabular-nums">
                                                        {fmt(Number(item.amount))}
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            </CardContent>
                        </Card>
                    )}

                    {/* Empty State */}
                    {data.summary.total_income === 0 &&
                        data.summary.total_expense === 0 &&
                        data.summary.total_sessions === 0 && (
                            <Card className="border-dashed border-border bg-muted/20">
                                <CardContent className="flex flex-col items-center justify-center py-14">
                                    <BarChart3 className="h-10 w-10 text-muted-foreground/40 mb-3" />
                                    <h3 className="text-base font-semibold text-foreground">Nenhum dado encontrado</h3>
                                    <p className="text-xs text-muted-foreground mt-1">
                                        Não há lançamentos financeiros ou sessões registradas para {MONTH_NAMES[month - 1]} de {year}.
                                    </p>
                                </CardContent>
                            </Card>
                        )}
                </>
            ) : null}
        </div>
    )
}
