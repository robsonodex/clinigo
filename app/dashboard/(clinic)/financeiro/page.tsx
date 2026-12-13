'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import {
    TrendingUp, TrendingDown, DollarSign, Calendar, Search,
    Plus, Filter, Loader2, ArrowUpCircle, ArrowDownCircle,
    AlertTriangle, CheckCircle, Clock, RefreshCcw, Pencil, Trash2,
    MoreHorizontal, CheckCircle2, FileSpreadsheet, Download,
} from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { toast } from 'sonner'

interface FinancialSummary {
    total_income: number
    total_expense: number
    pending_expense?: number
    net_result: number
    total_glosas: number
    total_receivables: number
    inadimplencia_rate: number
    total_overdue: number
    revenue_source?: 'entries' | 'production_fallback'
}

interface FinancialEntry {
    id: string
    entry_type: 'INCOME' | 'EXPENSE'
    description: string
    amount: number
    amount_paid?: number
    discount?: number
    due_date: string
    paid_date?: string | null
    payment_method?: string | null
    notes?: string | null
    status: string
    category?: { id: string; name: string; color?: string } | null
}

const PAYMENT_METHODS = [
    { value: 'PIX', label: 'PIX' },
    { value: 'CREDIT_CARD', label: 'Cartão de Crédito' },
    { value: 'DEBIT_CARD', label: 'Cartão de Débito' },
    { value: 'BANK_TRANSFER', label: 'Transferência Bancária' },
    { value: 'BOLETO', label: 'Boleto Bancário' },
    { value: 'INSURANCE', label: 'Convênio / Operadora' },
    { value: 'OTHER', label: 'Outro' },
]

function formatDateBR(dateStr?: string | null): string {
    if (!dateStr) return '-'
    const base = dateStr.slice(0, 10)
    const d = new Date(`${base}T12:00:00`)
    return isNaN(d.getTime()) ? dateStr : d.toLocaleDateString('pt-BR')
}

function getPaymentMethodLabel(method?: string | null): string {
    if (!method) return 'Não informado'
    const found = PAYMENT_METHODS.find((m) => m.value === method.toUpperCase())
    return found ? found.label : method
}

export default function FinancialPage() {
    const [loading, setLoading] = useState(true)
    const [summary, setSummary] = useState<FinancialSummary | null>(null)
    const [entries, setEntries] = useState<FinancialEntry[]>([])
    const [dateRange, setDateRange] = useState('month')
    const [filterType, setFilterType] = useState<string>('all')
    const [filterStatus, setFilterStatus] = useState<string>('all')
    const [searchQuery, setSearchQuery] = useState('')

    // Dialogs state
    const [showNewDialog, setShowNewDialog] = useState(false)
    const [saving, setSaving] = useState(false)
    const [editingEntry, setEditingEntry] = useState<FinancialEntry | null>(null)
    const [showEditDialog, setShowEditDialog] = useState(false)
    const [payingEntry, setPayingEntry] = useState<FinancialEntry | null>(null)
    const [payForm, setPayForm] = useState({
        payment_method: 'PIX',
        paid_date: new Date().toISOString().split('T')[0],
    })
    const [showDeleteDialog, setShowDeleteDialog] = useState(false)
    const [deletingId, setDeletingId] = useState<string | null>(null)
    const [deleting, setDeleting] = useState(false)
    const [exporting, setExporting] = useState(false)

    // Create form
    const [form, setForm] = useState({
        entry_type: 'INCOME' as 'INCOME' | 'EXPENSE',
        description: '',
        amount: '',
        discount: '0',
        due_date: new Date().toISOString().split('T')[0],
        payment_method: 'PIX',
        status: 'PENDING',
        notes: '',
    })

    // Edit form
    const [editForm, setEditForm] = useState({
        entry_type: 'INCOME' as 'INCOME' | 'EXPENSE',
        description: '',
        amount: '',
        due_date: '',
        paid_date: '',
        payment_method: 'PIX',
        status: 'PENDING',
        notes: '',
    })

    const getDateRange = useCallback(() => {
        const now = new Date()
        let startDate: Date

        switch (dateRange) {
            case 'week':
                startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
                break
            case 'month':
                startDate = new Date(now.getFullYear(), now.getMonth(), 1)
                break
            case 'quarter':
                startDate = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1)
                break
            case 'year':
                startDate = new Date(now.getFullYear(), 0, 1)
                break
            default:
                startDate = new Date(now.getFullYear(), now.getMonth(), 1)
        }

        const endDate =
            dateRange === 'month'
                ? new Date(now.getFullYear(), now.getMonth() + 1, 0)
                : now

        return {
            start_date: startDate.toISOString().split('T')[0],
            end_date: endDate.toISOString().split('T')[0],
        }
    }, [dateRange])

    const fetchData = useCallback(async () => {
        setLoading(true)
        try {
            const { start_date, end_date } = getDateRange()

            const entriesParams = new URLSearchParams({
                start_date,
                end_date,
                limit: '1000',
            })
            if (filterType !== 'all') entriesParams.set('type', filterType)
            if (filterStatus !== 'all') entriesParams.set('status', filterStatus)

            const [summaryRes, entriesRes] = await Promise.all([
                fetch(`/api/financial/dashboard/executive?start_date=${start_date}&end_date=${end_date}`),
                fetch(`/api/financial/entries?${entriesParams}`),
            ])

            if (summaryRes.ok) {
                const data = await summaryRes.json()
                if (data.success) setSummary(data.data.summary)
            }

            if (entriesRes.ok) {
                const data = await entriesRes.json()
                setEntries(data.entries || [])
            }
        } catch (error) {
            console.error('Error fetching financial data:', error)
            toast.error('Erro ao carregar dados financeiros')
        } finally {
            setLoading(false)
        }
    }, [getDateRange, filterType, filterStatus])

    useEffect(() => {
        fetchData()
    }, [fetchData])

    const filteredEntries = useMemo(() => {
        const q = searchQuery.trim().toLowerCase()
        if (!q) return entries
        return entries.filter((entry) => {
            const desc = (entry.description || '').toLowerCase()
            const cat = (entry.category?.name || '').toLowerCase()
            const method = getPaymentMethodLabel(entry.payment_method).toLowerCase()
            return desc.includes(q) || cat.includes(q) || method.includes(q)
        })
    }, [entries, searchQuery])

    const resetForm = () => {
        setForm({
            entry_type: 'INCOME',
            description: '',
            amount: '',
            discount: '0',
            due_date: new Date().toISOString().split('T')[0],
            payment_method: 'PIX',
            status: 'PENDING',
            notes: '',
        })
    }

    const handleSubmit = async () => {
        if (!form.description.trim() || !form.amount || !form.due_date) {
            toast.error('Preencha descrição, valor e data de vencimento')
            return
        }

        setSaving(true)
        try {
            const numericAmount = parseFloat(form.amount)
            const res = await fetch('/api/financial/entries', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    entry_type: form.entry_type,
                    description: form.description.trim(),
                    amount: numericAmount,
                    discount: parseFloat(form.discount) || 0,
                    due_date: form.due_date,
                    payment_method: form.payment_method,
                    notes: form.notes.trim() || undefined,
                }),
            })

            const data = await res.json()
            if (!res.ok) {
                toast.error(data.error || 'Erro ao salvar lançamento')
                return
            }

            // Se já criado como Pago, atualiza status e data de liquidação
            if (form.status === 'PAID' && data.entry?.id) {
                await fetch(`/api/financial/entries/${data.entry.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        status: 'PAID',
                        paid_date: form.due_date,
                        payment_method: form.payment_method,
                    }),
                })
            }

            toast.success('Lançamento registrado com sucesso')
            setShowNewDialog(false)
            resetForm()
            fetchData()
        } catch {
            toast.error('Erro ao salvar lançamento')
        } finally {
            setSaving(false)
        }
    }

    const openEditDialog = (entry: FinancialEntry) => {
        setEditingEntry(entry)
        setEditForm({
            entry_type: entry.entry_type || 'EXPENSE',
            description: entry.description || '',
            amount: String(entry.amount || ''),
            due_date: entry.due_date ? entry.due_date.slice(0, 10) : '',
            paid_date: entry.paid_date ? entry.paid_date.slice(0, 10) : '',
            payment_method: entry.payment_method || 'PIX',
            status: entry.status || 'PENDING',
            notes: entry.notes || '',
        })
        setShowEditDialog(true)
    }

    const handleUpdate = async () => {
        if (!editingEntry) return
        if (!editForm.description.trim() || !editForm.amount || !editForm.due_date) {
            toast.error('Preencha os campos obrigatórios')
            return
        }
        setSaving(true)
        try {
            const res = await fetch(`/api/financial/entries/${editingEntry.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    entry_type: editForm.entry_type,
                    description: editForm.description.trim(),
                    amount: parseFloat(editForm.amount),
                    due_date: editForm.due_date,
                    paid_date: editForm.paid_date || null,
                    payment_method: editForm.payment_method || null,
                    status: editForm.status,
                    notes: editForm.notes.trim() || null,
                }),
            })
            if (!res.ok) {
                const data = await res.json()
                toast.error(data.error || 'Erro ao atualizar lançamento')
                return
            }
            toast.success('Lançamento atualizado com sucesso')
            setShowEditDialog(false)
            setEditingEntry(null)
            fetchData()
        } catch {
            toast.error('Erro ao atualizar lançamento')
        } finally {
            setSaving(false)
        }
    }

    const handleConfirmPay = async () => {
        if (!payingEntry) return
        setSaving(true)
        try {
            const res = await fetch(`/api/financial/entries/${payingEntry.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: 'PAID',
                    paid_date: payForm.paid_date,
                    payment_method: payForm.payment_method,
                    amount: payingEntry.amount,
                }),
            })
            if (!res.ok) {
                const data = await res.json()
                throw new Error(data.error || 'Erro ao registrar baixa')
            }
            toast.success('Baixa registrada com sucesso')
            setPayingEntry(null)
            fetchData()
        } catch (err: any) {
            toast.error(err.message || 'Erro ao registrar baixa')
        } finally {
            setSaving(false)
        }
    }

    const handleDelete = async () => {
        if (!deletingId) return
        setDeleting(true)
        try {
            const res = await fetch(`/api/financial/entries/${deletingId}`, { method: 'DELETE' })
            if (!res.ok) {
                const data = await res.json()
                toast.error(data.error || 'Erro ao excluir lançamento')
                return
            }
            toast.success('Lançamento excluído com sucesso')
            setShowDeleteDialog(false)
            setDeletingId(null)
            fetchData()
        } catch {
            toast.error('Erro ao excluir lançamento')
        } finally {
            setDeleting(false)
        }
    }

    const handleExportExcel = async () => {
        if (filteredEntries.length === 0) {
            toast.error('Nenhum lançamento para exportar')
            return
        }
        setExporting(true)
        try {
            const ExcelJS = (await import('exceljs')).default
            const wb = new ExcelJS.Workbook()
            const ws = wb.addWorksheet('Lançamentos')
            ws.columns = [
                { header: 'Vencimento', key: 'due_date', width: 14 },
                { header: 'Liquidação', key: 'paid_date', width: 14 },
                { header: 'Tipo', key: 'type', width: 12 },
                { header: 'Descrição', key: 'description', width: 38 },
                { header: 'Categoria', key: 'category', width: 22 },
                { header: 'Forma de Pagamento', key: 'payment_method', width: 22 },
                { header: 'Status', key: 'status', width: 14 },
                { header: 'Valor (R$)', key: 'amount', width: 16 },
            ]
            ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
            ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF155E4B' } }

            filteredEntries.forEach((e) => {
                const row = ws.addRow({
                    due_date: formatDateBR(e.due_date),
                    paid_date: formatDateBR(e.paid_date),
                    type: e.entry_type === 'INCOME' ? 'Receita' : 'Despesa',
                    description: e.description,
                    category: e.category?.name || 'Geral',
                    payment_method: getPaymentMethodLabel(e.payment_method),
                    status:
                        e.status === 'PAID'
                            ? 'Pago'
                            : e.status === 'PENDING'
                            ? 'Pendente'
                            : e.status === 'OVERDUE'
                            ? 'Vencido'
                            : e.status,
                    amount: e.entry_type === 'EXPENSE' ? -Math.abs(Number(e.amount)) : Number(e.amount),
                })
                row.getCell('amount').numFmt = 'R$ #,##0.00'
            })

            const buffer = await wb.xlsx.writeBuffer()
            const blob = new Blob([buffer], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            })
            const url = URL.createObjectURL(blob)
            const link = document.createElement('a')
            link.href = url
            link.download = `lancamentos-financeiros-${dateRange}.xlsx`
            link.click()
            URL.revokeObjectURL(url)
            toast.success('Planilha Excel exportada com sucesso')
        } catch {
            toast.error('Erro ao exportar Excel')
        } finally {
            setExporting(false)
        }
    }

    const formatCurrency = (value: number) =>
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value || 0)

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'PAID':
                return (
                    <Badge variant="outline" className="bg-[#E8F2EE] text-[#155E4B] border-[#155E4B]/25 font-medium text-xs">
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Pago
                    </Badge>
                )
            case 'PENDING':
                return (
                    <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 font-medium text-xs">
                        <Clock className="h-3 w-3 mr-1" />
                        Pendente
                    </Badge>
                )
            case 'OVERDUE':
                return (
                    <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-200 font-medium text-xs">
                        <AlertTriangle className="h-3 w-3 mr-1" />
                        Vencido
                    </Badge>
                )
            case 'PARTIALLY_PAID':
                return (
                    <Badge variant="outline" className="bg-slate-100 text-slate-700 border-slate-200 font-medium text-xs">
                        Parcial
                    </Badge>
                )
            case 'CANCELLED':
                return (
                    <Badge variant="outline" className="text-muted-foreground font-medium text-xs">
                        Cancelado
                    </Badge>
                )
            default:
                return <Badge variant="outline">{status}</Badge>
        }
    }

    return (
        <div className="space-y-6 max-w-[1600px] mx-auto px-2 sm:px-4 py-3">
            {/* Cabeçalho */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-border">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[#E8F2EE] border border-[#155E4B]/20 flex items-center justify-center text-[#155E4B] shrink-0">
                        <DollarSign className="w-4 h-4" />
                    </div>
                    <div>
                        <h1 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight">
                            Lançamentos Financeiros
                        </h1>
                        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                            Controle de receitas, despesas, baixas e contas em aberto da clínica
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Select value={dateRange} onValueChange={setDateRange}>
                        <SelectTrigger className="w-40 min-h-[44px] sm:min-h-[40px] text-xs font-medium">
                            <SelectValue placeholder="Período" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="week">Última Semana</SelectItem>
                            <SelectItem value="month">Este Mês</SelectItem>
                            <SelectItem value="quarter">Este Trimestre</SelectItem>
                            <SelectItem value="year">Este Ano</SelectItem>
                        </SelectContent>
                    </Select>

                    <Button
                        variant="outline"
                        size="icon"
                        onClick={fetchData}
                        className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px]"
                        title="Atualizar dados"
                    >
                        <RefreshCcw className="h-4 w-4" />
                    </Button>

                    <Button
                        variant="outline"
                        onClick={handleExportExcel}
                        disabled={exporting || filteredEntries.length === 0}
                        className="min-h-[44px] sm:min-h-[40px] text-xs gap-1.5"
                    >
                        {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4 text-[#155E4B]" />}
                        Excel
                    </Button>

                    <Dialog open={showNewDialog} onOpenChange={setShowNewDialog}>
                        <DialogTrigger asChild>
                            <Button className="min-h-[44px] sm:min-h-[40px] bg-[#155E4B] hover:bg-[#114D3E] text-white text-xs font-medium">
                                <Plus className="h-4 w-4 mr-1.5" />
                                Novo Lançamento
                            </Button>
                        </DialogTrigger>
                        <DialogContent className="sm:max-w-md">
                            <DialogHeader>
                                <DialogTitle>Novo Lançamento</DialogTitle>
                                <DialogDescription>
                                    Registre uma receita ou despesa no período selecionado.
                                </DialogDescription>
                            </DialogHeader>

                            <div className="space-y-4 py-2">
                                <div className="grid grid-cols-2 gap-2">
                                    <Button
                                        type="button"
                                        variant={form.entry_type === 'INCOME' ? 'default' : 'outline'}
                                        className={form.entry_type === 'INCOME' ? 'bg-[#155E4B] hover:bg-[#114D3E] text-white min-h-[44px]' : 'min-h-[44px]'}
                                        onClick={() => setForm((f) => ({ ...f, entry_type: 'INCOME' }))}
                                    >
                                        <ArrowUpCircle className="h-4 w-4 mr-2" />
                                        Receita
                                    </Button>
                                    <Button
                                        type="button"
                                        variant={form.entry_type === 'EXPENSE' ? 'default' : 'outline'}
                                        className={form.entry_type === 'EXPENSE' ? 'bg-destructive hover:bg-destructive/90 text-white min-h-[44px]' : 'min-h-[44px]'}
                                        onClick={() => setForm((f) => ({ ...f, entry_type: 'EXPENSE' }))}
                                    >
                                        <ArrowDownCircle className="h-4 w-4 mr-2" />
                                        Despesa
                                    </Button>
                                </div>

                                <div className="space-y-1.5">
                                    <Label>Descrição *</Label>
                                    <Input
                                        value={form.description}
                                        onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                                        placeholder="Ex: Consulta particular, Aluguel, Energia..."
                                        className="min-h-[44px]"
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <Label>Valor (R$) *</Label>
                                        <Input
                                            type="number"
                                            step="0.01"
                                            value={form.amount}
                                            onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                                            placeholder="0,00"
                                            className="min-h-[44px]"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Desconto (R$)</Label>
                                        <Input
                                            type="number"
                                            step="0.01"
                                            value={form.discount}
                                            onChange={(e) => setForm((f) => ({ ...f, discount: e.target.value }))}
                                            placeholder="0,00"
                                            className="min-h-[44px]"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <Label>Vencimento *</Label>
                                        <Input
                                            type="date"
                                            value={form.due_date}
                                            onChange={(e) => setForm((f) => ({ ...f, due_date: e.target.value }))}
                                            className="min-h-[44px]"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Situação</Label>
                                        <Select value={form.status} onValueChange={(v) => setForm((f) => ({ ...f, status: v }))}>
                                            <SelectTrigger className="min-h-[44px]">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="PENDING">Pendente</SelectItem>
                                                <SelectItem value="PAID">Pago</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <Label>Forma de Pagamento</Label>
                                    <Select value={form.payment_method} onValueChange={(v) => setForm((f) => ({ ...f, payment_method: v }))}>
                                        <SelectTrigger className="min-h-[44px]">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {PAYMENT_METHODS.map((m) => (
                                                <SelectItem key={m.value} value={m.value}>
                                                    {m.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="space-y-1.5">
                                    <Label>Observações</Label>
                                    <Textarea
                                        value={form.notes}
                                        onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                                        placeholder="Informações complementares..."
                                        rows={2}
                                    />
                                </div>

                                <Button
                                    onClick={handleSubmit}
                                    disabled={saving}
                                    className="w-full min-h-[44px] bg-[#155E4B] hover:bg-[#114D3E] text-white"
                                >
                                    {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                                    Salvar Lançamento
                                </Button>
                            </div>
                        </DialogContent>
                    </Dialog>
                </div>
            </div>

            {loading ? (
                <div className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {[1, 2, 3, 4].map((i) => (
                            <Skeleton key={i} className="h-28 rounded-xl" />
                        ))}
                    </div>
                    <Skeleton className="h-72 rounded-xl" />
                </div>
            ) : (
                <>
                    {/* 4 KPIs Simétricos — Limpos e Executivos */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <Card className="border-border bg-card shadow-xs">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                    Receitas no Período
                                </CardTitle>
                                <ArrowUpCircle className="h-4 w-4 text-[#155E4B]" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-semibold text-[#155E4B] tabular-nums">
                                    {formatCurrency(summary?.total_income || 0)}
                                </div>
                                <p className="text-xs text-muted-foreground mt-1">
                                    {summary?.revenue_source === 'production_fallback'
                                        ? 'Calculado pela produção concluída'
                                        : 'Lançamentos recebidos e liquidados'}
                                </p>
                            </CardContent>
                        </Card>

                        <Card className="border-border bg-card shadow-xs">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                    Despesas Pagas
                                </CardTitle>
                                <ArrowDownCircle className="h-4 w-4 text-rose-600" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-semibold text-rose-600 tabular-nums">
                                    {formatCurrency(summary?.total_expense || 0)}
                                </div>
                                <p className="text-xs text-muted-foreground mt-1">
                                    {summary?.pending_expense
                                        ? `A pagar: ${formatCurrency(summary.pending_expense)}`
                                        : 'Saídas liquidadas no período'}
                                </p>
                            </CardContent>
                        </Card>

                        <Card className="border-border bg-card shadow-xs">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                    Em Aberto a Receber
                                </CardTitle>
                                <AlertTriangle className="h-4 w-4 text-amber-600" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-semibold text-amber-700 tabular-nums">
                                    {formatCurrency(summary?.total_receivables || 0)}
                                </div>
                                <p className="text-xs text-muted-foreground mt-1">
                                    {summary?.total_overdue
                                        ? `Vencidos: ${formatCurrency(summary.total_overdue)} (${summary.inadimplencia_rate.toFixed(1)}%)`
                                        : summary?.total_glosas
                                        ? `Glosas TISS: ${formatCurrency(summary.total_glosas)}`
                                        : 'Nenhum título vencido no período'}
                                </p>
                            </CardContent>
                        </Card>

                        <Card className="border-border bg-card shadow-xs">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                    Resultado Líquido
                                </CardTitle>
                                {(summary?.net_result || 0) >= 0 ? (
                                    <TrendingUp className="h-4 w-4 text-[#155E4B]" />
                                ) : (
                                    <TrendingDown className="h-4 w-4 text-rose-600" />
                                )}
                            </CardHeader>
                            <CardContent>
                                <div
                                    className={`text-2xl font-semibold tabular-nums ${
                                        (summary?.net_result || 0) >= 0 ? 'text-[#155E4B]' : 'text-rose-600'
                                    }`}
                                >
                                    {formatCurrency(summary?.net_result || 0)}
                                </div>
                                <p className="text-xs text-muted-foreground mt-1">
                                    Receitas menos despesas liquidadas
                                </p>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Lista de Lançamentos */}
                    <Card className="border-border bg-card shadow-xs">
                        <CardHeader className="pb-4 border-b border-border/70 space-y-3">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                                <div>
                                    <CardTitle className="text-base font-semibold">Movimentações do Período</CardTitle>
                                    <CardDescription className="text-xs mt-0.5">
                                        {filteredEntries.length} {filteredEntries.length === 1 ? 'lançamento' : 'lançamentos'}
                                    </CardDescription>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <div className="relative flex-1 sm:flex-initial sm:w-64">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                        <Input
                                            placeholder="Buscar descrição ou forma..."
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            className="pl-9 min-h-[44px] sm:min-h-[38px] text-xs"
                                        />
                                    </div>
                                    <Select value={filterType} onValueChange={setFilterType}>
                                        <SelectTrigger className="w-32 min-h-[44px] sm:min-h-[38px] text-xs">
                                            <Filter className="h-3.5 w-3.5 mr-1.5" />
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="all">Todos</SelectItem>
                                            <SelectItem value="INCOME">Receitas</SelectItem>
                                            <SelectItem value="EXPENSE">Despesas</SelectItem>
                                        </SelectContent>
                                    </Select>

                                    <Select value={filterStatus} onValueChange={setFilterStatus}>
                                        <SelectTrigger className="w-32 min-h-[44px] sm:min-h-[38px] text-xs">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="all">Todos</SelectItem>
                                            <SelectItem value="PENDING">Pendente</SelectItem>
                                            <SelectItem value="PAID">Pago</SelectItem>
                                            <SelectItem value="OVERDUE">Vencido</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="pt-4">
                            {filteredEntries.length === 0 ? (
                                <div className="text-center py-12 text-muted-foreground border border-dashed border-border rounded-xl bg-muted/20">
                                    <DollarSign className="h-9 w-9 mx-auto mb-2 opacity-40" />
                                    <p className="text-sm font-medium text-foreground">Nenhum lançamento encontrado</p>
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                        Ajuste os filtros ou registre um novo lançamento no botão acima.
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {filteredEntries.map((entry) => (
                                        <div
                                            key={entry.id}
                                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 border border-border rounded-xl hover:bg-muted/30 transition-colors"
                                        >
                                            <div className="flex items-start sm:items-center gap-3 min-w-0">
                                                <div
                                                    className={`p-2 rounded-lg shrink-0 ${
                                                        entry.entry_type === 'INCOME'
                                                            ? 'bg-[#E8F2EE] text-[#155E4B]'
                                                            : 'bg-rose-50 text-rose-600'
                                                    }`}
                                                >
                                                    {entry.entry_type === 'INCOME' ? (
                                                        <ArrowUpCircle className="h-4 w-4" />
                                                    ) : (
                                                        <ArrowDownCircle className="h-4 w-4" />
                                                    )}
                                                </div>

                                                <div className="min-w-0">
                                                    <p className="text-sm font-medium text-foreground truncate">
                                                        {entry.description}
                                                    </p>
                                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground mt-0.5">
                                                        <span className="inline-flex items-center gap-1">
                                                            <Calendar className="h-3 w-3" />
                                                            Vencimento: {formatDateBR(entry.due_date)}
                                                        </span>
                                                        {entry.paid_date && (
                                                            <span>Pago em: {formatDateBR(entry.paid_date)}</span>
                                                        )}
                                                        {entry.payment_method && (
                                                            <span>{getPaymentMethodLabel(entry.payment_method)}</span>
                                                        )}
                                                        {entry.category?.name && (
                                                            <Badge variant="outline" className="text-[11px] font-normal">
                                                                {entry.category.name}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-between sm:justify-end gap-3 pl-11 sm:pl-0">
                                                <p
                                                    className={`text-sm font-semibold tabular-nums ${
                                                        entry.entry_type === 'INCOME' ? 'text-[#155E4B]' : 'text-rose-600'
                                                    }`}
                                                >
                                                    {entry.entry_type === 'EXPENSE' ? '-' : '+'}
                                                    {formatCurrency(entry.amount)}
                                                </p>

                                                {getStatusBadge(entry.status)}

                                                {(entry.status === 'PENDING' || entry.status === 'OVERDUE') && (
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => {
                                                            setPayingEntry(entry)
                                                            setPayForm({
                                                                payment_method: entry.payment_method || 'PIX',
                                                                paid_date: new Date().toISOString().split('T')[0],
                                                            })
                                                        }}
                                                        className="min-h-[36px] text-xs gap-1 border-[#155E4B]/30 text-[#155E4B] hover:bg-[#E8F2EE]"
                                                    >
                                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                                        Dar baixa
                                                    </Button>
                                                )}

                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" size="icon" className="h-9 w-9 min-h-[36px] min-w-[36px]">
                                                            <MoreHorizontal className="h-4 w-4" />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem onClick={() => openEditDialog(entry)} className="cursor-pointer">
                                                            <Pencil className="h-4 w-4 mr-2" />
                                                            Editar
                                                        </DropdownMenuItem>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem
                                                            className="text-destructive cursor-pointer"
                                                            onClick={() => {
                                                                setDeletingId(entry.id)
                                                                setShowDeleteDialog(true)
                                                            }}
                                                        >
                                                            <Trash2 className="h-4 w-4 mr-2" />
                                                            Excluir
                                                        </DropdownMenuItem>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </>
            )}

            {/* Modal Dar Baixa */}
            <Dialog open={!!payingEntry} onOpenChange={(open) => !open && setPayingEntry(null)}>
                <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle>Confirmar Baixa de Lançamento</DialogTitle>
                        <DialogDescription>
                            {payingEntry?.description} — {formatCurrency(payingEntry?.amount || 0)}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                        <div className="space-y-1.5">
                            <Label>Data da Liquidação</Label>
                            <Input
                                type="date"
                                value={payForm.paid_date}
                                onChange={(e) => setPayForm((f) => ({ ...f, paid_date: e.target.value }))}
                                className="min-h-[44px]"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label>Forma de Pagamento</Label>
                            <Select value={payForm.payment_method} onValueChange={(v) => setPayForm((f) => ({ ...f, payment_method: v }))}>
                                <SelectTrigger className="min-h-[44px]">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {PAYMENT_METHODS.map((m) => (
                                        <SelectItem key={m.value} value={m.value}>
                                            {m.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button variant="outline" onClick={() => setPayingEntry(null)} className="min-h-[44px]">
                            Cancelar
                        </Button>
                        <Button
                            onClick={handleConfirmPay}
                            disabled={saving}
                            className="bg-[#155E4B] hover:bg-[#114D3E] text-white min-h-[44px]"
                        >
                            {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                            Confirmar baixa
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal de Edição */}
            <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Editar Lançamento</DialogTitle>
                        <DialogDescription>Atualize os dados do lançamento financeiro.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                        <div className="grid grid-cols-2 gap-2">
                            <Button
                                type="button"
                                variant={editForm.entry_type === 'INCOME' ? 'default' : 'outline'}
                                className={editForm.entry_type === 'INCOME' ? 'bg-[#155E4B] hover:bg-[#114D3E] text-white min-h-[44px]' : 'min-h-[44px]'}
                                onClick={() => setEditForm((f) => ({ ...f, entry_type: 'INCOME' }))}
                            >
                                <ArrowUpCircle className="h-4 w-4 mr-2" /> Receita
                            </Button>
                            <Button
                                type="button"
                                variant={editForm.entry_type === 'EXPENSE' ? 'default' : 'outline'}
                                className={editForm.entry_type === 'EXPENSE' ? 'bg-destructive hover:bg-destructive/90 text-white min-h-[44px]' : 'min-h-[44px]'}
                                onClick={() => setEditForm((f) => ({ ...f, entry_type: 'EXPENSE' }))}
                            >
                                <ArrowDownCircle className="h-4 w-4 mr-2" /> Despesa
                            </Button>
                        </div>
                        <div className="space-y-1.5">
                            <Label>Descrição *</Label>
                            <Input value={editForm.description} onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))} className="min-h-[44px]" />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <Label>Valor (R$) *</Label>
                                <Input type="number" step="0.01" value={editForm.amount} onChange={(e) => setEditForm((f) => ({ ...f, amount: e.target.value }))} className="min-h-[44px]" />
                            </div>
                            <div className="space-y-1.5">
                                <Label>Situação</Label>
                                <Select value={editForm.status} onValueChange={(v) => setEditForm((f) => ({ ...f, status: v }))}>
                                    <SelectTrigger className="min-h-[44px]"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="PENDING">Pendente</SelectItem>
                                        <SelectItem value="PAID">Pago</SelectItem>
                                        <SelectItem value="OVERDUE">Vencido</SelectItem>
                                        <SelectItem value="CANCELLED">Cancelado</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <Label>Vencimento *</Label>
                                <Input type="date" value={editForm.due_date} onChange={(e) => setEditForm((f) => ({ ...f, due_date: e.target.value }))} className="min-h-[44px]" />
                            </div>
                            <div className="space-y-1.5">
                                <Label>Data de Liquidação</Label>
                                <Input type="date" value={editForm.paid_date} onChange={(e) => setEditForm((f) => ({ ...f, paid_date: e.target.value }))} className="min-h-[44px]" />
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <Label>Forma de Pagamento</Label>
                            <Select value={editForm.payment_method || 'PIX'} onValueChange={(v) => setEditForm((f) => ({ ...f, payment_method: v }))}>
                                <SelectTrigger className="min-h-[44px]"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {PAYMENT_METHODS.map((m) => (
                                        <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1.5">
                            <Label>Observações</Label>
                            <Textarea value={editForm.notes} onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))} rows={2} />
                        </div>
                        <Button onClick={handleUpdate} disabled={saving} className="w-full min-h-[44px] bg-[#155E4B] hover:bg-[#114D3E] text-white">
                            {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                            Salvar alterações
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Confirmação de Exclusão */}
            <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Excluir lançamento</AlertDialogTitle>
                        <AlertDialogDescription>
                            Tem certeza que deseja excluir este lançamento? Esta ação não pode ser desfeita.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleDelete}
                            disabled={deleting}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            {deleting ? 'Excluindo...' : 'Excluir'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
