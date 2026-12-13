'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatCurrency } from '@/lib/utils'
import { useProfessionalLabel } from '@/lib/hooks/use-professional-label'
import {
    Calendar,
    DollarSign,
    History,
    Search,
    FileSpreadsheet,
    Download,
    ExternalLink,
    FileText,
    TrendingUp,
    Users,
    Loader2,
    Percent,
} from 'lucide-react'
import { toast } from 'sonner'

const MONTH_LABELS = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]

function formatMonthLabel(monthKey: string): string {
    if (!monthKey || !monthKey.includes('-')) return monthKey || '-'
    const [y, m] = monthKey.split('-').map(Number)
    if (!y || !m || m < 1 || m > 12) return monthKey
    return `${MONTH_LABELS[m - 1]} de ${y}`
}

function getStatusConfig(status: string): { label: string; className: string } {
    switch (status) {
        case 'PAID':
            return { label: 'Pago', className: 'bg-[#E8F2EE] text-[#155E4B] border-[#155E4B]/25' }
        case 'APPROVED':
            return { label: 'Aprovado', className: 'bg-sky-50 text-sky-700 border-sky-200' }
        case 'PENDING_APPROVAL':
            return { label: 'Aguardando aprovação', className: 'bg-amber-50 text-amber-800 border-amber-200' }
        case 'OPEN':
            return { label: 'Em aberto', className: 'bg-slate-100 text-slate-700 border-slate-200' }
        case 'CANCELLED':
            return { label: 'Cancelado', className: 'bg-rose-50 text-rose-700 border-rose-200' }
        default:
            return { label: status, className: 'bg-slate-100 text-slate-700 border-slate-200' }
    }
}

export default function PayrollHistoryPage() {
    const profLabel = useProfessionalLabel()
    const [year, setYear] = useState(new Date().getFullYear().toString())
    const [doctorId, setDoctorId] = useState<string>('all')
    const [statusFilter, setStatusFilter] = useState<string>('ALL')
    const [searchQuery, setSearchQuery] = useState('')
    const [exporting, setExporting] = useState<'excel' | 'pdf' | null>(null)

    const { data: doctors } = useQuery({
        queryKey: ['doctors-list-payroll-history'],
        queryFn: async () => {
            const res = await fetch('/api/doctors?is_active=true')
            const json = await res.json()
            return json.data || []
        },
    })

    const { data: historyRes, isLoading } = useQuery({
        queryKey: ['payroll-history', year, doctorId, statusFilter],
        queryFn: async () => {
            const params = new URLSearchParams({ year })
            if (doctorId !== 'all') params.set('doctor_id', doctorId)
            if (statusFilter !== 'ALL') params.set('status', statusFilter)
            const res = await fetch(`/api/payroll/history?${params}`)
            const json = await res.json()
            if (!json.success) throw new Error(json.error)
            return json
        },
    })

    const rawHistory: any[] = historyRes?.data || []
    const clinicName: string = historyRes?.clinic_name || 'Clínica'
    const summary = historyRes?.summary || {
        total_ano: 0,
        maior_mes: 0,
        menor_mes: 0,
        total_gross_revenue: 0,
        total_gross_payroll: 0,
        total_deductions: 0,
        total_net_payroll: 0,
        total_clinic_retained: 0,
        clinic_margin_pct: 0,
        total_paid: 0,
        total_pending: 0,
        total_appointments: 0,
    }

    const filteredHistory = useMemo(() => {
        const q = searchQuery.trim().toLowerCase()
        if (!q) return rawHistory
        return rawHistory.filter((item) => {
            const name = (item.doctor_name || '').toLowerCase()
            const spec = (item.doctor_specialty || '').toLowerCase()
            const month = formatMonthLabel(item.month).toLowerCase()
            return name.includes(q) || spec.includes(q) || month.includes(q)
        })
    }, [rawHistory, searchQuery])

    const handleExportExcel = async () => {
        if (filteredHistory.length === 0) {
            toast.error('Nenhum fechamento para exportar')
            return
        }
        setExporting('excel')
        try {
            const ExcelJS = (await import('exceljs')).default
            const wb = new ExcelJS.Workbook()
            const ws = wb.addWorksheet(`Repasses ${year}`)

            ws.columns = [
                { header: 'Competência', key: 'month', width: 20 },
                { header: profLabel.singular, key: 'doctor', width: 28 },
                { header: 'Especialidade', key: 'specialty', width: 22 },
                { header: 'Sessões', key: 'appointments', width: 10 },
                { header: 'Produção Bruta (R$)', key: 'gross_revenue', width: 20 },
                { header: 'Repasse Bruto (R$)', key: 'gross_payroll', width: 20 },
                { header: 'Retenções / Deduções (R$)', key: 'deductions', width: 22 },
                { header: 'Repasse Líquido (R$)', key: 'net_payroll', width: 20 },
                { header: 'Margem Clínica (R$)', key: 'clinic_retained', width: 20 },
                { header: 'Situação', key: 'status', width: 20 },
                { header: 'Pagamento', key: 'paid_date', width: 14 },
            ]
            ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
            ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF155E4B' } }

            filteredHistory.forEach((item) => {
                const row = ws.addRow({
                    month: formatMonthLabel(item.month),
                    doctor: item.doctor_name,
                    specialty: item.doctor_specialty || '-',
                    appointments: item.total_appointments || 0,
                    gross_revenue: item.gross_revenue || 0,
                    gross_payroll: item.gross_payroll || 0,
                    deductions: item.deductions || 0,
                    net_payroll: item.net_payroll || 0,
                    clinic_retained: item.clinic_retained || 0,
                    status: getStatusConfig(item.status).label,
                    paid_date: item.payment_date
                        ? new Date(item.payment_date.slice(0, 10) + 'T12:00:00').toLocaleDateString('pt-BR')
                        : item.paid_at
                        ? new Date(item.paid_at).toLocaleDateString('pt-BR')
                        : '-',
                })
                ;['gross_revenue', 'gross_payroll', 'deductions', 'net_payroll', 'clinic_retained'].forEach((k) => {
                    row.getCell(k).numFmt = 'R$ #,##0.00'
                })
            })

            const buffer = await wb.xlsx.writeBuffer()
            const blob = new Blob([buffer], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            })
            const url = URL.createObjectURL(blob)
            const link = document.createElement('a')
            link.href = url
            link.download = `historico-repasses-${year}.xlsx`
            link.click()
            URL.revokeObjectURL(url)
            toast.success('Histórico exportado em Excel')
        } catch {
            toast.error('Erro ao exportar Excel')
        } finally {
            setExporting(null)
        }
    }

    const handleExportPdf = async () => {
        if (filteredHistory.length === 0) {
            toast.error('Nenhum fechamento para exportar')
            return
        }
        setExporting('pdf')
        try {
            const { jsPDF } = await import('jspdf')
            const autoTable = (await import('jspdf-autotable')).default
            const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })

            doc.setFillColor(21, 94, 75)
            doc.rect(0, 0, 297, 24, 'F')
            doc.setTextColor(255, 255, 255)
            doc.setFontSize(14)
            doc.text('HISTÓRICO CONSOLIDADO DE REPASSES', 14, 11)
            doc.setFontSize(9.5)
            doc.text(`${clinicName}  •  Exercício ${year}  •  ${filteredHistory.length} fechamento(s)`, 14, 18)

            autoTable(doc, {
                startY: 30,
                head: [[
                    'Competência',
                    profLabel.singular,
                    'Sessões',
                    'Produção Bruta',
                    'Repasse Bruto',
                    'Deduções',
                    'Repasse Líquido',
                    'Margem Clínica',
                    'Situação',
                ]],
                body: filteredHistory.map((item) => [
                    formatMonthLabel(item.month),
                    item.doctor_name,
                    String(item.total_appointments || 0),
                    formatCurrency(item.gross_revenue || 0),
                    formatCurrency(item.gross_payroll || 0),
                    formatCurrency(item.deductions || 0),
                    formatCurrency(item.net_payroll || 0),
                    formatCurrency(item.clinic_retained || 0),
                    getStatusConfig(item.status).label,
                ]),
                theme: 'striped',
                headStyles: { fillColor: [21, 94, 75] },
                styles: { fontSize: 8.5 },
            })

            doc.save(`historico-repasses-${year}.pdf`)
            toast.success('Histórico exportado em PDF')
        } catch {
            toast.error('Erro ao exportar PDF')
        } finally {
            setExporting(null)
        }
    }

    return (
        <div className="max-w-[1600px] mx-auto px-2 sm:px-4 py-4 space-y-6">
            {/* Cabeçalho */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-border">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[#E8F2EE] border border-[#155E4B]/20 flex items-center justify-center text-[#155E4B] shrink-0">
                        <History className="w-4 h-4" />
                    </div>
                    <div>
                        <h1 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight">
                            Histórico de Repasses
                        </h1>
                        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                            Auditoria anual de produção, retenções, margem retida e holerites por competência
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        variant="outline"
                        onClick={handleExportExcel}
                        disabled={exporting !== null || filteredHistory.length === 0}
                        className="min-h-[44px] sm:min-h-[40px] text-xs gap-1.5"
                    >
                        {exporting === 'excel' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4 text-[#155E4B]" />}
                        Excel
                    </Button>
                    <Button
                        variant="outline"
                        onClick={handleExportPdf}
                        disabled={exporting !== null || filteredHistory.length === 0}
                        className="min-h-[44px] sm:min-h-[40px] text-xs gap-1.5"
                    >
                        {exporting === 'pdf' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4 text-[#155E4B]" />}
                        PDF
                    </Button>
                </div>
            </div>

            {/* KPIs Executivos */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="border-border shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                            Produção Bruta ({year})
                        </CardTitle>
                        <TrendingUp className="w-4 h-4 text-[#155E4B]" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-semibold text-foreground tabular-nums">
                            {formatCurrency(summary.total_gross_revenue)}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                            {summary.total_appointments} atendimento(s) consolidado(s)
                        </p>
                    </CardContent>
                </Card>

                <Card className="border-border shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                            Repasse Líquido Total
                        </CardTitle>
                        <DollarSign className="w-4 h-4 text-[#155E4B]" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-semibold text-[#155E4B] tabular-nums">
                            {formatCurrency(summary.total_net_payroll)}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                            Pago: {formatCurrency(summary.total_paid)} • Pendente: {formatCurrency(summary.total_pending)}
                        </p>
                    </CardContent>
                </Card>

                <Card className="border-border shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                            Retenções e Deduções
                        </CardTitle>
                        <Percent className="w-4 h-4 text-rose-600" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-semibold text-rose-600 tabular-nums">
                            {formatCurrency(summary.total_deductions)}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                            INSS, IRRF, ISS e descontos lançados
                        </p>
                    </CardContent>
                </Card>

                <Card className="border-border shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                            Margem Retida (Clínica)
                        </CardTitle>
                        <Users className="w-4 h-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-semibold text-foreground tabular-nums">
                            {formatCurrency(summary.total_clinic_retained)}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                            Retenção média de {(summary.clinic_margin_pct || 0).toFixed(1)}% sobre a produção
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* Tabela de Fechamentos + Filtros */}
            <Card className="border-border shadow-xs">
                <CardHeader className="pb-4 border-b border-border/70 space-y-3">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div>
                            <CardTitle className="text-base font-semibold">Folhas e Fechamentos Registrados</CardTitle>
                            <CardDescription className="text-xs mt-0.5">
                                {filteredHistory.length} {filteredHistory.length === 1 ? 'folha encontrada' : 'folhas encontradas'} em {year}
                            </CardDescription>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative flex-1 sm:flex-initial sm:w-56">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                                <Input
                                    placeholder={`Buscar ${profLabel.singular.toLowerCase()} ou mês...`}
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="pl-9 min-h-[44px] sm:min-h-[38px] text-xs"
                                />
                            </div>

                            <Select value={doctorId} onValueChange={setDoctorId}>
                                <SelectTrigger className="w-[190px] min-h-[44px] sm:min-h-[38px] text-xs">
                                    <SelectValue placeholder={`Todos os ${profLabel.plural.toLowerCase()}`} />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">Todos ({profLabel.plural})</SelectItem>
                                    {(doctors || []).map((d: any) => (
                                        <SelectItem key={d.id} value={d.id}>
                                            {d.user?.full_name || d.full_name || d.name || 'Profissional'}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            <Select value={statusFilter} onValueChange={setStatusFilter}>
                                <SelectTrigger className="w-[175px] min-h-[44px] sm:min-h-[38px] text-xs">
                                    <SelectValue placeholder="Situação" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="ALL">Todas as situações</SelectItem>
                                    <SelectItem value="PAID">Pago</SelectItem>
                                    <SelectItem value="APPROVED">Aprovado</SelectItem>
                                    <SelectItem value="PENDING_APPROVAL">Aguardando aprovação</SelectItem>
                                    <SelectItem value="OPEN">Em aberto</SelectItem>
                                    <SelectItem value="CANCELLED">Cancelado</SelectItem>
                                </SelectContent>
                            </Select>

                            <Select value={year} onValueChange={setYear}>
                                <SelectTrigger className="w-[100px] min-h-[44px] sm:min-h-[38px] text-xs font-medium">
                                    <SelectValue placeholder="Ano" />
                                </SelectTrigger>
                                <SelectContent>
                                    {[0, 1, 2, 3, 4].map((offset) => {
                                        const y = (new Date().getFullYear() - offset).toString()
                                        return <SelectItem key={y} value={y}>{y}</SelectItem>
                                    })}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </CardHeader>

                <CardContent className="pt-4">
                    {isLoading ? (
                        <div className="space-y-3">
                            {[1, 2, 3, 4].map((i) => (
                                <Skeleton key={i} className="h-14 w-full rounded-lg" />
                            ))}
                        </div>
                    ) : filteredHistory.length === 0 ? (
                        <div className="text-center py-12 bg-muted/20 rounded-xl border border-dashed border-border">
                            <Calendar className="w-10 h-10 text-muted-foreground/40 mx-auto mb-2.5" />
                            <p className="text-sm font-medium text-foreground">Nenhum fechamento encontrado</p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                Ajuste os filtros ou calcule a folha em Folha de Repasse.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Competência</TableHead>
                                        <TableHead>{profLabel.singular}</TableHead>
                                        <TableHead className="text-center">Sessões</TableHead>
                                        <TableHead className="text-right">Produção Bruta</TableHead>
                                        <TableHead className="text-right">Repasse Bruto</TableHead>
                                        <TableHead className="text-right">Deduções</TableHead>
                                        <TableHead className="text-right">Repasse Líquido</TableHead>
                                        <TableHead className="text-right">Margem Clínica</TableHead>
                                        <TableHead className="text-center">Situação</TableHead>
                                        <TableHead className="text-right">Ações</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredHistory.map((item) => {
                                        const st = getStatusConfig(item.status)
                                        const paidDate = item.payment_date || item.paid_at
                                        const hasRetentions =
                                            item.retentions &&
                                            (item.retentions.inss > 0 ||
                                                item.retentions.irrf > 0 ||
                                                item.retentions.iss > 0 ||
                                                item.retentions.other > 0)

                                        return (
                                            <TableRow key={item.id}>
                                                <TableCell className="font-medium whitespace-nowrap">
                                                    <div>{formatMonthLabel(item.month)}</div>
                                                    {paidDate && (
                                                        <span className="text-[11px] text-muted-foreground">
                                                            Pago em {new Date(String(paidDate).slice(0, 10) + 'T12:00:00').toLocaleDateString('pt-BR')}
                                                        </span>
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <div className="font-medium text-foreground">{item.doctor_name}</div>
                                                    {(item.doctor_specialty || item.doctor_crm) && (
                                                        <div className="text-[11px] text-muted-foreground">
                                                            {[item.doctor_specialty, item.doctor_crm].filter(Boolean).join(' • ')}
                                                        </div>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-center font-mono">
                                                    <div>{item.total_appointments || 0}</div>
                                                    {(item.total_private_appointments > 0 || item.total_insurance_appointments > 0) && (
                                                        <div className="text-[10px] text-muted-foreground">
                                                            {item.total_private_appointments}P / {item.total_insurance_appointments}C
                                                        </div>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    {formatCurrency(item.gross_revenue || 0)}
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    {formatCurrency(item.gross_payroll || 0)}
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums text-rose-600">
                                                    <div>{item.deductions > 0 ? `-${formatCurrency(item.deductions)}` : formatCurrency(0)}</div>
                                                    {hasRetentions && (
                                                        <div className="text-[10px] text-muted-foreground">
                                                            {[
                                                                item.retentions.inss > 0 ? `INSS ${formatCurrency(item.retentions.inss)}` : null,
                                                                item.retentions.irrf > 0 ? `IRRF ${formatCurrency(item.retentions.irrf)}` : null,
                                                                item.retentions.iss > 0 ? `ISS ${formatCurrency(item.retentions.iss)}` : null,
                                                                item.retentions.other > 0 ? `Outros ${formatCurrency(item.retentions.other)}` : null,
                                                            ]
                                                                .filter(Boolean)
                                                                .join(' • ')}
                                                        </div>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right font-semibold text-[#155E4B] tabular-nums">
                                                    {formatCurrency(item.net_payroll || 0)}
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    <div>{formatCurrency(item.clinic_retained || 0)}</div>
                                                    <div className="text-[10px] text-muted-foreground">
                                                        {(item.clinic_margin_pct || 0).toFixed(1)}%
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-center">
                                                    <Badge variant="outline" className={`text-xs font-medium whitespace-nowrap ${st.className}`}>
                                                        {st.label}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <div className="flex items-center justify-end gap-1.5">
                                                        <Button variant="outline" size="sm" asChild className="h-8 text-xs gap-1">
                                                            <Link href={`/dashboard/financial/payroll/${item.id}`}>
                                                                <ExternalLink className="w-3.5 h-3.5" />
                                                                Detalhe
                                                            </Link>
                                                        </Button>
                                                        <Button variant="ghost" size="sm" asChild className="h-8 text-xs gap-1" title="Baixar Holerite PDF">
                                                            <a href={`/api/payroll/${item.id}/pdf`} target="_blank" rel="noreferrer">
                                                                <FileText className="w-3.5 h-3.5 text-[#155E4B]" />
                                                                PDF
                                                            </a>
                                                        </Button>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        )
                                    })}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
