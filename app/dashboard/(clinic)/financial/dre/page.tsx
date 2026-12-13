'use client'

import { useState, useEffect, useCallback, Fragment } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from 'sonner'
import {
    TrendingUp,
    TrendingDown,
    Loader2,
    FileSpreadsheet,
    Download,
    RefreshCcw,
    ChevronDown,
    ChevronRight,
    BarChart3,
    CalendarDays,
    Layers,
} from 'lucide-react'
import { formatCurrency, cn } from '@/lib/utils'

interface StatementLine {
    code: string
    label: string
    level: 'group' | 'item' | 'category' | 'subtotal' | 'total'
    current: number
    previous: number
    av_pct: number
    ah_pct: number | null
    count?: number
    items?: { id: string; date: string; description: string; amount: number; status: string; payment_method: string | null }[]
}

interface DailyRow {
    date: string
    label: string
    sessions: number
    revenue: number
    expenses: number
    net_day: number
    accumulated_revenue: number
    accumulated_result: number
}

interface AnnualRow {
    month: string
    label: string
    full_label: string
    gross_revenue: number
    deductions: number
    net_revenue: number
    direct_costs: number
    operational_expenses: number
    ebitda: number
    net_profit: number
    margin_pct: number
    sessions: number
}

interface DREPayload {
    clinic: { name: string; cnpj: string }
    regime: 'cash' | 'accrual'
    revenue_source: 'entries' | 'payroll' | 'production'
    period: {
        month: string
        prev_month: string
        start: string
        end: string
        cutoff_day: number
        label: string
        prev_label: string
    }
    summary: {
        gross_revenue: number
        deductions: number
        net_revenue: number
        direct_costs: number
        gross_profit: number
        gross_margin_pct: number
        operational_expenses: number
        ebitda: number
        ebitda_margin_pct: number
        financial_net: number
        net_profit: number
        net_margin_pct: number
        ah_gross_revenue: number | null
        ah_net_revenue: number | null
        ah_ebitda: number | null
        ah_net_profit: number | null
    }
    statement: StatementLine[]
    daily: DailyRow[]
    annual: AnnualRow[]
    annual_totals: {
        gross_revenue: number
        deductions: number
        net_revenue: number
        direct_costs: number
        operational_expenses: number
        ebitda: number
        net_profit: number
        margin_pct: number
        sessions: number
    }
    entries_detail: {
        id: string
        date: string
        due_date: string
        entry_type: string
        category: string
        description: string
        payment_method: string
        status: string
        amount: number
    }[]
    kpis: {
        total_appointments: number
        average_ticket: number
    }
}

function getMonthOptions() {
    const months = []
    const now = new Date()
    for (let i = 0; i < 24; i++) {
        const date = new Date(now.getFullYear(), now.getMonth() - i, 1)
        const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
        const rawLabel = date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
        const label = rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1)
        months.push({ value, label })
    }
    return months
}

function formatPct(val: number | null | undefined): string {
    if (val === null || val === undefined || Number.isNaN(val)) return '—'
    return `${val.toFixed(1)}%`
}

function formatAh(val: number | null | undefined): string {
    if (val === null || val === undefined || Number.isNaN(val)) return '—'
    const sign = val > 0 ? '+' : ''
    return `${sign}${val.toFixed(1)}%`
}

export default function DREPage() {
    const [selectedMonth, setSelectedMonth] = useState(() => {
        const now = new Date()
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    })
    const [regime, setRegime] = useState<'cash' | 'accrual'>('cash')
    const [viewTab, setViewTab] = useState<'monthly' | 'daily' | 'annual'>('monthly')
    const [data, setData] = useState<DREPayload | null>(null)
    const [loading, setLoading] = useState(true)
    const [exporting, setExporting] = useState<'excel' | 'pdf' | null>(null)
    const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({})

    const fetchDre = useCallback(async () => {
        setLoading(true)
        try {
            const res = await fetch('/api/financial/dre', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ month: selectedMonth, regime }),
            })
            const json = await res.json()
            if (!res.ok || !json.success) {
                throw new Error(json.error || 'Erro ao carregar DRE')
            }
            setData(json.data)
        } catch (err: any) {
            toast.error(err.message || 'Erro ao carregar DRE')
        } finally {
            setLoading(false)
        }
    }, [selectedMonth, regime])

    useEffect(() => {
        fetchDre()
    }, [fetchDre])

    const toggleCategory = (code: string) => {
        setExpandedCategories((prev) => ({ ...prev, [code]: !prev[code] }))
    }

    const handleExportExcel = async () => {
        if (!data) return
        setExporting('excel')
        try {
            const ExcelJS = (await import('exceljs')).default
            const wb = new ExcelJS.Workbook()
            wb.creator = 'CliniGo'
            wb.created = new Date()

            // Aba 1: Resumo DRE (Mensal com AV% e AH%)
            const wsDre = wb.addWorksheet('DRE Gerencial')
            wsDre.mergeCells('A1:F1')
            wsDre.getCell('A1').value = `DEMONSTRAÇÃO DO RESULTADO DO EXERCÍCIO (DRE) — ${data.clinic.name.toUpperCase()}`
            wsDre.getCell('A1').font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } }
            wsDre.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF155E4B' } }
            wsDre.getCell('A1').alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
            wsDre.getRow(1).height = 28

            wsDre.mergeCells('A2:F2')
            wsDre.getCell('A2').value = `Competência: ${data.period.label} (${data.period.start} a ${data.period.end})  |  Regime: ${
                data.regime === 'cash' ? 'Realizado' : 'Competência'
            }${data.clinic.cnpj ? `  |  CNPJ: ${data.clinic.cnpj}` : ''}`
            wsDre.getCell('A2').font = { italic: true, size: 10, color: { argb: 'FF475569' } }

            wsDre.getRow(4).values = ['Código', 'Conta Contábil / Gerencial', data.period.label, '% AV', data.period.prev_label, '% AH']
            wsDre.getRow(4).font = { bold: true, color: { argb: 'FFFFFFFF' } }
            wsDre.getRow(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F493A' } }
            wsDre.columns = [
                { key: 'code', width: 10 },
                { key: 'label', width: 46 },
                { key: 'current', width: 18 },
                { key: 'av', width: 12 },
                { key: 'previous', width: 18 },
                { key: 'ah', width: 12 },
            ]

            data.statement.forEach((line) => {
                const row = wsDre.addRow({
                    code: line.code,
                    label: line.level === 'item' || line.level === 'category' ? `    ${line.label}` : line.label,
                    current: line.current,
                    av: line.av_pct / 100,
                    previous: line.previous,
                    ah: line.ah_pct !== null ? line.ah_pct / 100 : null,
                })
                row.getCell('current').numFmt = 'R$ #,##0.00;[Red]-R$ #,##0.00'
                row.getCell('previous').numFmt = 'R$ #,##0.00;[Red]-R$ #,##0.00'
                row.getCell('av').numFmt = '0.0%'
                if (line.ah_pct !== null) row.getCell('ah').numFmt = '+0.0%;-0.0%;0.0%'

                if (line.level === 'subtotal' || line.level === 'total') {
                    row.font = { bold: true }
                    row.fill = {
                        type: 'pattern',
                        pattern: 'solid',
                        fgColor: { argb: line.level === 'total' ? 'FFE8F2EE' : 'FFF1F5F9' },
                    }
                } else if (line.level === 'group') {
                    row.font = { bold: true }
                }
            })

            // Aba 2: Acompanhamento Diário
            const wsDaily = wb.addWorksheet('Acompanhamento Diário')
            wsDaily.columns = [
                { header: 'Data', key: 'date', width: 14 },
                { header: 'Sessões', key: 'sessions', width: 12 },
                { header: 'Receita do Dia (R$)', key: 'revenue', width: 20 },
                { header: 'Despesas do Dia (R$)', key: 'expenses', width: 20 },
                { header: 'Resultado do Dia (R$)', key: 'net_day', width: 20 },
                { header: 'Receita Acumulada (R$)', key: 'acc_rev', width: 22 },
                { header: 'Resultado Acumulado (R$)', key: 'acc_res', width: 24 },
            ]
            wsDaily.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
            wsDaily.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF155E4B' } }
            data.daily.forEach((d) => {
                const r = wsDaily.addRow({
                    date: d.date.split('-').reverse().join('/'),
                    sessions: d.sessions,
                    revenue: d.revenue,
                    expenses: d.expenses,
                    net_day: d.net_day,
                    acc_rev: d.accumulated_revenue,
                    acc_res: d.accumulated_result,
                })
                ;['revenue', 'expenses', 'net_day', 'acc_rev', 'acc_res'].forEach((k) => {
                    r.getCell(k).numFmt = 'R$ #,##0.00;[Red]-R$ #,##0.00'
                })
            })
            if (data.daily.length > 0) {
                const lastIdx = data.daily.length + 1
                const totRow = wsDaily.addRow({
                    date: 'TOTAL',
                    sessions: { formula: `SUM(B2:B${lastIdx})` },
                    revenue: { formula: `SUM(C2:C${lastIdx})` },
                    expenses: { formula: `SUM(D2:D${lastIdx})` },
                    net_day: { formula: `SUM(E2:E${lastIdx})` },
                    acc_rev: '',
                    acc_res: '',
                })
                totRow.font = { bold: true }
                ;['revenue', 'expenses', 'net_day'].forEach((k) => {
                    totRow.getCell(k).numFmt = 'R$ #,##0.00;[Red]-R$ #,##0.00'
                })
            }

            // Aba 3: Acumulado Anual (YTD)
            const wsAnnual = wb.addWorksheet('Acumulado Anual')
            wsAnnual.columns = [
                { header: 'Mês', key: 'label', width: 16 },
                { header: 'Sessões', key: 'sessions', width: 10 },
                { header: 'Receita Bruta', key: 'gross', width: 18 },
                { header: 'Deduções', key: 'ded', width: 16 },
                { header: 'Receita Líquida', key: 'net', width: 18 },
                { header: 'Custos Diretos', key: 'direct', width: 18 },
                { header: 'Desp. Operacionais', key: 'opex', width: 18 },
                { header: 'EBITDA', key: 'ebitda', width: 18 },
                { header: 'Resultado Líquido', key: 'profit', width: 18 },
                { header: 'Margem (%)', key: 'margin', width: 12 },
            ]
            wsAnnual.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
            wsAnnual.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF155E4B' } }
            data.annual.forEach((m) => {
                const r = wsAnnual.addRow({
                    label: m.full_label,
                    sessions: m.sessions,
                    gross: m.gross_revenue,
                    ded: m.deductions,
                    net: m.net_revenue,
                    direct: m.direct_costs,
                    opex: m.operational_expenses,
                    ebitda: m.ebitda,
                    profit: m.net_profit,
                    margin: m.margin_pct / 100,
                })
                ;['gross', 'ded', 'net', 'direct', 'opex', 'ebitda', 'profit'].forEach((k) => {
                    r.getCell(k).numFmt = 'R$ #,##0.00;[Red]-R$ #,##0.00'
                })
                r.getCell('margin').numFmt = '0.0%'
            })

            // Aba 4: Detalhamento de Lançamentos
            const wsDetail = wb.addWorksheet('Detalhamento')
            wsDetail.columns = [
                { header: 'Data', key: 'date', width: 14 },
                { header: 'Tipo', key: 'type', width: 12 },
                { header: 'Categoria', key: 'category', width: 24 },
                { header: 'Descrição', key: 'description', width: 40 },
                { header: 'Forma', key: 'method', width: 18 },
                { header: 'Situação', key: 'status', width: 14 },
                { header: 'Valor (R$)', key: 'amount', width: 16 },
            ]
            wsDetail.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
            wsDetail.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF155E4B' } }
            data.entries_detail.forEach((e) => {
                const r = wsDetail.addRow({
                    date: e.date ? e.date.split('-').reverse().join('/') : '-',
                    type: e.entry_type === 'INCOME' ? 'Receita' : 'Despesa',
                    category: e.category,
                    description: e.description,
                    method: e.payment_method,
                    status: e.status === 'PAID' ? 'Pago' : e.status === 'PENDING' ? 'Pendente' : e.status,
                    amount: e.entry_type === 'EXPENSE' ? -Math.abs(e.amount) : e.amount,
                })
                r.getCell('amount').numFmt = 'R$ #,##0.00;[Red]-R$ #,##0.00'
            })

            const buffer = await wb.xlsx.writeBuffer()
            const blob = new Blob([buffer], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            })
            const url = URL.createObjectURL(blob)
            const link = document.createElement('a')
            link.href = url
            link.download = `DRE-${data.period.month}-${data.regime}.xlsx`
            link.click()
            URL.revokeObjectURL(url)
            toast.success('DRE exportada em Excel com 4 abas estruturadas')
        } catch {
            toast.error('Erro ao exportar DRE em Excel')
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

            // Cabeçalho timbrado
            doc.setFillColor(21, 94, 75)
            doc.rect(0, 0, 210, 28, 'F')
            doc.setTextColor(255, 255, 255)
            doc.setFontSize(14)
            doc.text('DEMONSTRAÇÃO DO RESULTADO DO EXERCÍCIO (DRE)', 14, 11)
            doc.setFontSize(9.5)
            doc.text(
                `${data.clinic.name}${data.clinic.cnpj ? ` • CNPJ: ${data.clinic.cnpj}` : ''}`,
                14,
                18
            )
            doc.text(
                `Competência: ${data.period.label} (${data.period.start} a ${data.period.end}) • Regime: ${
                    data.regime === 'cash' ? 'Realizado' : 'Competência'
                }`,
                14,
                24
            )

            // Quadro resumo executivo
            doc.setTextColor(15, 23, 42)
            autoTable(doc, {
                startY: 34,
                head: [['Receita Bruta', 'Receita Líquida', 'Margem Contrib.', 'EBITDA', 'Resultado Líquido']],
                body: [[
                    formatCurrency(data.summary.gross_revenue),
                    formatCurrency(data.summary.net_revenue),
                    `${formatCurrency(data.summary.gross_profit)} (${formatPct(data.summary.gross_margin_pct)})`,
                    `${formatCurrency(data.summary.ebitda)} (${formatPct(data.summary.ebitda_margin_pct)})`,
                    `${formatCurrency(data.summary.net_profit)} (${formatPct(data.summary.net_margin_pct)})`,
                ]],
                theme: 'grid',
                headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontSize: 8 },
                bodyStyles: { fontSize: 8.5, fontStyle: 'bold' },
            })

            const stmtStartY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 8 : 58

            // Tabela DRE completa
            autoTable(doc, {
                startY: stmtStartY,
                head: [['Cód.', 'Conta Contábil / Gerencial', data.period.label, '% AV', data.period.prev_label, '% AH']],
                body: data.statement.map((l) => [
                    l.code,
                    l.level === 'item' || l.level === 'category' ? `   ${l.label}` : l.label,
                    formatCurrency(l.current),
                    formatPct(l.av_pct),
                    formatCurrency(l.previous),
                    formatAh(l.ah_pct),
                ]),
                theme: 'grid',
                headStyles: { fillColor: [21, 94, 75], textColor: [255, 255, 255], fontSize: 8.5 },
                styles: { fontSize: 8.2, cellPadding: 2.2 },
                columnStyles: {
                    0: { cellWidth: 14 },
                    2: { halign: 'right', cellWidth: 30 },
                    3: { halign: 'right', cellWidth: 16 },
                    4: { halign: 'right', cellWidth: 30 },
                    5: { halign: 'right', cellWidth: 16 },
                },
                didParseCell: (hookData) => {
                    if (hookData.section !== 'body') return
                    const line = data.statement[hookData.row.index]
                    if (!line) return
                    if (line.level === 'total') {
                        hookData.cell.styles.fillColor = [232, 242, 238]
                        hookData.cell.styles.fontStyle = 'bold'
                    } else if (line.level === 'subtotal') {
                        hookData.cell.styles.fillColor = [241, 245, 249]
                        hookData.cell.styles.fontStyle = 'bold'
                    } else if (line.level === 'group') {
                        hookData.cell.styles.fontStyle = 'bold'
                    }
                },
            })

            // Rodapé institucional
            const pageCount = doc.getNumberOfPages()
            for (let i = 1; i <= pageCount; i++) {
                doc.setPage(i)
                doc.setFontSize(8)
                doc.setTextColor(100, 116, 139)
                doc.text(
                    `Emitido em ${new Date().toLocaleString('pt-BR')} • CliniGo Controladoria • Página ${i} de ${pageCount}`,
                    14,
                    290
                )
            }

            doc.save(`DRE-${data.period.month}-${data.regime}.pdf`)
            toast.success('DRE exportada em PDF timbrado')
        } catch {
            toast.error('Erro ao exportar DRE em PDF')
        } finally {
            setExporting(null)
        }
    }

    const monthOptions = getMonthOptions()

    return (
        <div className="max-w-[1600px] mx-auto px-2 sm:px-4 py-4 space-y-6">
            {/* Cabeçalho Corporativo */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-border">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[#E8F2EE] border border-[#155E4B]/20 flex items-center justify-center text-[#155E4B] shrink-0">
                        <BarChart3 className="w-4 h-4" />
                    </div>
                    <div>
                        <h1 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight">
                            DRE Gerencial e Contábil
                        </h1>
                        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                            Demonstração de Resultados com Análise Vertical, Horizontal, acompanhamento diário e acumulado anual
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                        <SelectTrigger className="w-[190px] min-h-[44px] sm:min-h-[40px] text-xs font-medium">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {monthOptions.map((m) => (
                                <SelectItem key={m.value} value={m.value}>
                                    {m.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    <div className="inline-flex items-center p-1 rounded-lg bg-muted border border-border">
                        <button
                            type="button"
                            onClick={() => setRegime('cash')}
                            className={cn(
                                'px-3 py-1.5 text-xs font-medium rounded-md transition-colors min-h-[32px]',
                                regime === 'cash' ? 'bg-card text-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground'
                            )}
                        >
                            Realizado
                        </button>
                        <button
                            type="button"
                            onClick={() => setRegime('accrual')}
                            className={cn(
                                'px-3 py-1.5 text-xs font-medium rounded-md transition-colors min-h-[32px]',
                                regime === 'accrual' ? 'bg-card text-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground'
                            )}
                        >
                            Competência
                        </button>
                    </div>

                    <Button
                        variant="outline"
                        size="icon"
                        onClick={fetchDre}
                        disabled={loading}
                        className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px]"
                        title="Recalcular DRE"
                    >
                        <RefreshCcw className={cn('w-4 h-4', loading && 'animate-spin')} />
                    </Button>

                    <Button
                        variant="outline"
                        onClick={handleExportExcel}
                        disabled={!data || exporting !== null}
                        className="min-h-[44px] sm:min-h-[40px] text-xs gap-1.5"
                    >
                        {exporting === 'excel' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4 text-[#155E4B]" />}
                        Excel (.xlsx)
                    </Button>

                    <Button
                        onClick={handleExportPdf}
                        disabled={!data || exporting !== null}
                        className="min-h-[44px] sm:min-h-[40px] text-xs gap-1.5 bg-[#155E4B] hover:bg-[#114D3E] text-white"
                    >
                        {exporting === 'pdf' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                        Exportar PDF
                    </Button>
                </div>
            </div>

            {data && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant="outline" className="font-medium">
                        Período contábil: {data.period.start.split('-').reverse().join('/')} a {data.period.end.split('-').reverse().join('/')}
                    </Badge>
                    <Badge variant="outline" className="font-normal text-muted-foreground">
                        {data.kpis.total_appointments} atendimentos • Ticket médio {formatCurrency(data.kpis.average_ticket)}
                    </Badge>
                    {data.revenue_source !== 'entries' && (
                        <Badge variant="outline" className="bg-[#E8F2EE] text-[#155E4B] border-[#155E4B]/25 font-normal">
                            {data.revenue_source === 'payroll'
                                ? 'Receita consolidada via Folha de Repasse'
                                : 'Receita consolidada via Produção de Atendimentos'}
                        </Badge>
                    )}
                </div>
            )}

            {loading && !data ? (
                <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                        {[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
                    </div>
                    <Skeleton className="h-96 rounded-xl" />
                </div>
            ) : data ? (
                <>
                    {/* 5 KPIs Executivos da DRE */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                        <Card className="border-border shadow-xs">
                            <CardHeader className="pb-1.5">
                                <CardDescription className="text-xs uppercase tracking-wider">Receita Bruta</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <p className="text-xl font-semibold text-foreground tabular-nums">
                                    {formatCurrency(data.summary.gross_revenue)}
                                </p>
                                <p className="text-xs text-muted-foreground mt-1">
                                    AH vs anterior: <span className="font-medium">{formatAh(data.summary.ah_gross_revenue)}</span>
                                </p>
                            </CardContent>
                        </Card>

                        <Card className="border-border shadow-xs">
                            <CardHeader className="pb-1.5">
                                <CardDescription className="text-xs uppercase tracking-wider">Receita Líquida</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <p className="text-xl font-semibold text-foreground tabular-nums">
                                    {formatCurrency(data.summary.net_revenue)}
                                </p>
                                <p className="text-xs text-muted-foreground mt-1">
                                    Deduções: {formatCurrency(data.summary.deductions)}
                                </p>
                            </CardContent>
                        </Card>

                        <Card className="border-border shadow-xs">
                            <CardHeader className="pb-1.5">
                                <CardDescription className="text-xs uppercase tracking-wider">Margem Contribuição</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <p className="text-xl font-semibold text-foreground tabular-nums">
                                    {formatCurrency(data.summary.gross_profit)}
                                </p>
                                <p className="text-xs text-muted-foreground mt-1">
                                    Margem bruta: <span className="font-medium">{formatPct(data.summary.gross_margin_pct)}</span>
                                </p>
                            </CardContent>
                        </Card>

                        <Card className="border-border shadow-xs">
                            <CardHeader className="pb-1.5">
                                <CardDescription className="text-xs uppercase tracking-wider">EBITDA Operacional</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <p
                                    className={cn(
                                        'text-xl font-semibold tabular-nums',
                                        data.summary.ebitda >= 0 ? 'text-[#155E4B]' : 'text-rose-600'
                                    )}
                                >
                                    {formatCurrency(data.summary.ebitda)}
                                </p>
                                <p className="text-xs text-muted-foreground mt-1">
                                    Margem EBITDA: <span className="font-medium">{formatPct(data.summary.ebitda_margin_pct)}</span>
                                </p>
                            </CardContent>
                        </Card>

                        <Card className="border-[#155E4B]/30 bg-[#E8F2EE]/40 shadow-xs">
                            <CardHeader className="pb-1.5 flex flex-row items-center justify-between space-y-0">
                                <CardDescription className="text-xs uppercase tracking-wider font-medium text-foreground">
                                    Resultado Líquido
                                </CardDescription>
                                {data.summary.net_profit >= 0 ? (
                                    <TrendingUp className="w-4 h-4 text-[#155E4B]" />
                                ) : (
                                    <TrendingDown className="w-4 h-4 text-rose-600" />
                                )}
                            </CardHeader>
                            <CardContent>
                                <p
                                    className={cn(
                                        'text-xl font-semibold tabular-nums',
                                        data.summary.net_profit >= 0 ? 'text-[#155E4B]' : 'text-rose-600'
                                    )}
                                >
                                    {formatCurrency(data.summary.net_profit)}
                                </p>
                                <p className="text-xs text-muted-foreground mt-1">
                                    Margem líquida: <span className="font-medium">{formatPct(data.summary.net_margin_pct)}</span>
                                </p>
                            </CardContent>
                        </Card>
                    </div>

                    {/* 3 Visões Executivas: Mensal | Diária | Acumulado Anual */}
                    <Tabs value={viewTab} onValueChange={(v) => setViewTab(v as any)} className="space-y-4">
                        <TabsList>
                            <TabsTrigger value="monthly" className="gap-2">
                                <Layers className="w-4 h-4" />
                                DRE Mensal (AV e AH)
                            </TabsTrigger>
                            <TabsTrigger value="daily" className="gap-2">
                                <CalendarDays className="w-4 h-4" />
                                Acompanhamento Diário
                            </TabsTrigger>
                            <TabsTrigger value="annual" className="gap-2">
                                <BarChart3 className="w-4 h-4" />
                                Acumulado Anual ({selectedMonth.split('-')[0]})
                            </TabsTrigger>
                        </TabsList>

                        {/* VISÃO 1: DRE CONTÁBIL COMPLETA */}
                        <TabsContent value="monthly">
                            <Card className="border-border shadow-xs">
                                <CardHeader className="pb-3 border-b border-border/70">
                                    <CardTitle className="text-base font-semibold">
                                        Demonstração de Resultados — {data.period.label}
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Clique em qualquer categoria de despesa operacional para auditar os lançamentos individuais.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="p-0">
                                    <div className="overflow-x-auto">
                                        <Table>
                                            <TableHeader>
                                                <TableRow className="bg-muted/40">
                                                    <TableHead className="w-16">Cód.</TableHead>
                                                    <TableHead>Conta Contábil / Gerencial</TableHead>
                                                    <TableHead className="text-right">{data.period.label}</TableHead>
                                                    <TableHead className="text-right w-20">% AV</TableHead>
                                                    <TableHead className="text-right">{data.period.prev_label}</TableHead>
                                                    <TableHead className="text-right w-24">% AH</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {data.statement.map((line) => {
                                                    const isExpandable = line.level === 'category' && line.items && line.items.length > 0
                                                    const isExpanded = Boolean(expandedCategories[line.code])

                                                    return (
                                                        <Fragment key={line.code}>
                                                            <TableRow
                                                                onClick={isExpandable ? () => toggleCategory(line.code) : undefined}
                                                                className={cn(
                                                                    isExpandable && 'cursor-pointer hover:bg-muted/40',
                                                                    line.level === 'total' && 'bg-[#E8F2EE]/60 font-semibold border-t-2 border-[#155E4B]/30',
                                                                    line.level === 'subtotal' && 'bg-muted/50 font-semibold',
                                                                    line.level === 'group' && 'font-medium bg-muted/20'
                                                                )}
                                                            >
                                                                <TableCell className="font-mono text-xs text-muted-foreground">
                                                                    {line.code}
                                                                </TableCell>
                                                                <TableCell
                                                                    className={cn(
                                                                        'text-sm',
                                                                        (line.level === 'item' || line.level === 'category') && 'pl-7 text-muted-foreground'
                                                                    )}
                                                                >
                                                                    <div className="flex items-center gap-1.5">
                                                                        {isExpandable &&
                                                                            (isExpanded ? (
                                                                                <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                                                            ) : (
                                                                                <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                                                            ))}
                                                                        <span className={line.level === 'total' || line.level === 'subtotal' ? 'text-foreground' : ''}>
                                                                            {line.label}
                                                                        </span>
                                                                        {line.count ? (
                                                                            <span className="text-[11px] text-muted-foreground font-mono">
                                                                                ({line.count})
                                                                            </span>
                                                                        ) : null}
                                                                    </div>
                                                                </TableCell>
                                                                <TableCell
                                                                    className={cn(
                                                                        'text-right tabular-nums text-sm',
                                                                        line.level === 'total'
                                                                            ? line.current >= 0
                                                                                ? 'text-[#155E4B] font-semibold'
                                                                                : 'text-rose-600 font-semibold'
                                                                            : line.current < 0
                                                                            ? 'text-rose-600'
                                                                            : 'text-foreground'
                                                                    )}
                                                                >
                                                                    {formatCurrency(line.current)}
                                                                </TableCell>
                                                                <TableCell className="text-right tabular-nums text-xs text-muted-foreground">
                                                                    {formatPct(line.av_pct)}
                                                                </TableCell>
                                                                <TableCell className="text-right tabular-nums text-sm text-muted-foreground">
                                                                    {formatCurrency(line.previous)}
                                                                </TableCell>
                                                                <TableCell className="text-right tabular-nums text-xs text-muted-foreground">
                                                                    {formatAh(line.ah_pct)}
                                                                </TableCell>
                                                            </TableRow>

                                                            {isExpandable &&
                                                                isExpanded &&
                                                                line.items!.map((item) => (
                                                                    <TableRow key={`${line.code}-${item.id}`} className="bg-muted/15 text-xs">
                                                                        <TableCell />
                                                                        <TableCell className="pl-12 text-muted-foreground">
                                                                            <span className="font-mono mr-2">
                                                                                {item.date ? item.date.split('-').reverse().join('/') : '-'}
                                                                            </span>
                                                                            {item.description}
                                                                        </TableCell>
                                                                        <TableCell className="text-right tabular-nums text-rose-600">
                                                                            -{formatCurrency(item.amount)}
                                                                        </TableCell>
                                                                        <TableCell colSpan={3} className="text-right text-muted-foreground">
                                                                            {item.payment_method || item.status}
                                                                        </TableCell>
                                                                    </TableRow>
                                                                ))}
                                                        </Fragment>
                                                    )
                                                })}
                                            </TableBody>
                                        </Table>
                                    </div>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        {/* VISÃO 2: ACOMPANHAMENTO DIÁRIO */}
                        <TabsContent value="daily">
                            <Card className="border-border shadow-xs">
                                <CardHeader className="pb-3 border-b border-border/70">
                                    <CardTitle className="text-base font-semibold">
                                        Acompanhamento Diário — {data.period.label}
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Evolução diária de sessões, receitas, despesas e resultado acumulado no mês.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="p-0">
                                    <div className="overflow-x-auto">
                                        <Table>
                                            <TableHeader>
                                                <TableRow className="bg-muted/40">
                                                    <TableHead>Dia</TableHead>
                                                    <TableHead className="text-center">Sessões</TableHead>
                                                    <TableHead className="text-right">Receita do Dia</TableHead>
                                                    <TableHead className="text-right">Despesas do Dia</TableHead>
                                                    <TableHead className="text-right">Resultado do Dia</TableHead>
                                                    <TableHead className="text-right">Receita Acumulada</TableHead>
                                                    <TableHead className="text-right">Resultado Acumulado</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {data.daily.map((d) => {
                                                    const hasMovement = d.sessions > 0 || d.revenue > 0 || d.expenses > 0
                                                    return (
                                                        <TableRow key={d.date} className={cn(!hasMovement && 'opacity-55')}>
                                                            <TableCell className="font-mono text-xs font-medium">{d.label}</TableCell>
                                                            <TableCell className="text-center font-mono text-xs">{d.sessions}</TableCell>
                                                            <TableCell className="text-right tabular-nums text-xs text-[#155E4B]">
                                                                {formatCurrency(d.revenue)}
                                                            </TableCell>
                                                            <TableCell className="text-right tabular-nums text-xs text-rose-600">
                                                                {formatCurrency(d.expenses)}
                                                            </TableCell>
                                                            <TableCell
                                                                className={cn(
                                                                    'text-right tabular-nums text-xs font-medium',
                                                                    d.net_day > 0
                                                                        ? 'text-[#155E4B]'
                                                                        : d.net_day < 0
                                                                        ? 'text-rose-600'
                                                                        : 'text-muted-foreground'
                                                                )}
                                                            >
                                                                {formatCurrency(d.net_day)}
                                                            </TableCell>
                                                            <TableCell className="text-right tabular-nums text-xs text-muted-foreground">
                                                                {formatCurrency(d.accumulated_revenue)}
                                                            </TableCell>
                                                            <TableCell
                                                                className={cn(
                                                                    'text-right tabular-nums text-xs font-semibold',
                                                                    d.accumulated_result >= 0 ? 'text-[#155E4B]' : 'text-rose-600'
                                                                )}
                                                            >
                                                                {formatCurrency(d.accumulated_result)}
                                                            </TableCell>
                                                        </TableRow>
                                                    )
                                                })}
                                            </TableBody>
                                        </Table>
                                    </div>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        {/* VISÃO 3: ACUMULADO ANUAL (YTD) */}
                        <TabsContent value="annual">
                            <Card className="border-border shadow-xs">
                                <CardHeader className="pb-3 border-b border-border/70">
                                    <CardTitle className="text-base font-semibold">
                                        Comparativo Mensal e Acumulado Anual — {selectedMonth.split('-')[0]}
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Visão consolidada de janeiro a dezembro para análise de sazonalidade e margem.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="p-0">
                                    <div className="overflow-x-auto">
                                        <Table>
                                            <TableHeader>
                                                <TableRow className="bg-muted/40">
                                                    <TableHead>Mês</TableHead>
                                                    <TableHead className="text-center">Sessões</TableHead>
                                                    <TableHead className="text-right">Receita Bruta</TableHead>
                                                    <TableHead className="text-right">Deduções</TableHead>
                                                    <TableHead className="text-right">Receita Líquida</TableHead>
                                                    <TableHead className="text-right">Custos Diretos</TableHead>
                                                    <TableHead className="text-right">Desp. Operac.</TableHead>
                                                    <TableHead className="text-right">EBITDA</TableHead>
                                                    <TableHead className="text-right">Resultado Líquido</TableHead>
                                                    <TableHead className="text-right">Margem</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {data.annual.map((m) => (
                                                    <TableRow
                                                        key={m.month}
                                                        className={cn(
                                                            'cursor-pointer hover:bg-muted/40',
                                                            m.month === selectedMonth && 'bg-[#E8F2EE]/40 font-medium'
                                                        )}
                                                        onClick={() => {
                                                            setSelectedMonth(m.month)
                                                            setViewTab('monthly')
                                                        }}
                                                    >
                                                        <TableCell className="text-xs font-medium whitespace-nowrap">{m.full_label}</TableCell>
                                                        <TableCell className="text-center font-mono text-xs">{m.sessions}</TableCell>
                                                        <TableCell className="text-right tabular-nums text-xs">{formatCurrency(m.gross_revenue)}</TableCell>
                                                        <TableCell className="text-right tabular-nums text-xs text-muted-foreground">{formatCurrency(m.deductions)}</TableCell>
                                                        <TableCell className="text-right tabular-nums text-xs">{formatCurrency(m.net_revenue)}</TableCell>
                                                        <TableCell className="text-right tabular-nums text-xs text-rose-600">{formatCurrency(m.direct_costs)}</TableCell>
                                                        <TableCell className="text-right tabular-nums text-xs text-rose-600">{formatCurrency(m.operational_expenses)}</TableCell>
                                                        <TableCell className="text-right tabular-nums text-xs">{formatCurrency(m.ebitda)}</TableCell>
                                                        <TableCell
                                                            className={cn(
                                                                'text-right tabular-nums text-xs font-semibold',
                                                                m.net_profit >= 0 ? 'text-[#155E4B]' : 'text-rose-600'
                                                            )}
                                                        >
                                                            {formatCurrency(m.net_profit)}
                                                        </TableCell>
                                                        <TableCell className="text-right tabular-nums text-xs text-muted-foreground">
                                                            {formatPct(m.margin_pct)}
                                                        </TableCell>
                                                    </TableRow>
                                                ))}
                                                <TableRow className="bg-[#E8F2EE]/60 font-semibold border-t-2 border-[#155E4B]/30">
                                                    <TableCell className="text-xs">ACUMULADO ANUAL</TableCell>
                                                    <TableCell className="text-center font-mono text-xs">{data.annual_totals.sessions}</TableCell>
                                                    <TableCell className="text-right tabular-nums text-xs">{formatCurrency(data.annual_totals.gross_revenue)}</TableCell>
                                                    <TableCell className="text-right tabular-nums text-xs">{formatCurrency(data.annual_totals.deductions)}</TableCell>
                                                    <TableCell className="text-right tabular-nums text-xs">{formatCurrency(data.annual_totals.net_revenue)}</TableCell>
                                                    <TableCell className="text-right tabular-nums text-xs text-rose-600">{formatCurrency(data.annual_totals.direct_costs)}</TableCell>
                                                    <TableCell className="text-right tabular-nums text-xs text-rose-600">{formatCurrency(data.annual_totals.operational_expenses)}</TableCell>
                                                    <TableCell className="text-right tabular-nums text-xs">{formatCurrency(data.annual_totals.ebitda)}</TableCell>
                                                    <TableCell
                                                        className={cn(
                                                            'text-right tabular-nums text-xs',
                                                            data.annual_totals.net_profit >= 0 ? 'text-[#155E4B]' : 'text-rose-600'
                                                        )}
                                                    >
                                                        {formatCurrency(data.annual_totals.net_profit)}
                                                    </TableCell>
                                                    <TableCell className="text-right tabular-nums text-xs">
                                                        {formatPct(data.annual_totals.margin_pct)}
                                                    </TableCell>
                                                </TableRow>
                                            </TableBody>
                                        </Table>
                                    </div>
                                </CardContent>
                            </Card>
                        </TabsContent>
                    </Tabs>
                </>
            ) : null}
        </div>
    )
}
