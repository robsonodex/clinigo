'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import {
    Download,
    Filter,
    TrendingUp,
    DollarSign,
    CreditCard,
    Loader2,
    CheckCircle,
    Clock,
    AlertTriangle,
    RefreshCcw,
    Plus,
    Search,
    CheckCircle2,
} from 'lucide-react'
import { toast } from 'sonner'

interface FinancialEntry {
    id: string
    entry_type: 'INCOME' | 'EXPENSE'
    description: string
    amount: number
    amount_paid: number
    discount: number
    due_date: string
    paid_date: string | null
    payment_method: string | null
    status: string
    category: { id: string; name: string; color: string } | null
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
    const d = new Date(dateStr.slice(0, 10) + 'T12:00:00')
    return isNaN(d.getTime()) ? dateStr : d.toLocaleDateString('pt-BR')
}

function getMethodLabel(method?: string | null): string {
    if (!method) return 'Não informado'
    const found = PAYMENT_METHODS.find((m) => m.value === method.toUpperCase())
    return found ? found.label : method
}

export default function PaymentsPage() {
    const [loading, setLoading] = useState(true)
    const [entries, setEntries] = useState<FinancialEntry[]>([])
    const [dateRange, setDateRange] = useState('month')
    const [filterStatus, setFilterStatus] = useState('all')
    const [searchQuery, setSearchQuery] = useState('')

    // Modal registrar recebimento
    const [showNewModal, setShowNewModal] = useState(false)
    const [saving, setSaving] = useState(false)
    const [newForm, setNewForm] = useState({
        description: '',
        amount: '',
        due_date: new Date().toISOString().split('T')[0],
        payment_method: 'PIX',
        status: 'PAID',
    })

    // Modal dar baixa
    const [payingEntry, setPayingEntry] = useState<FinancialEntry | null>(null)
    const [payMethod, setPayMethod] = useState('PIX')
    const [payDate, setPayDate] = useState(new Date().toISOString().split('T')[0])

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
            case 'all':
                startDate = new Date(2020, 0, 1)
                break
            default:
                startDate = new Date(now.getFullYear(), now.getMonth(), 1)
        }
        const endDate = dateRange === 'month' ? new Date(now.getFullYear(), now.getMonth() + 1, 0) : now
        return {
            start_date: startDate.toISOString().split('T')[0],
            end_date: endDate.toISOString().split('T')[0],
        }
    }, [dateRange])

    const fetchData = useCallback(async () => {
        setLoading(true)
        try {
            const { start_date, end_date } = getDateRange()
            const params = new URLSearchParams({
                start_date,
                end_date,
                type: 'INCOME',
                limit: '1000',
            })
            if (filterStatus !== 'all') params.set('status', filterStatus)

            const res = await fetch(`/api/financial/entries?${params}`)
            if (res.ok) {
                const data = await res.json()
                setEntries(data.entries || [])
            } else {
                toast.error('Erro ao carregar recebimentos')
            }
        } catch {
            toast.error('Erro ao carregar recebimentos')
        } finally {
            setLoading(false)
        }
    }, [getDateRange, filterStatus])

    useEffect(() => {
        fetchData()
    }, [fetchData])

    const filteredEntries = useMemo(() => {
        const q = searchQuery.trim().toLowerCase()
        if (!q) return entries
        return entries.filter(
            (e) =>
                (e.description || '').toLowerCase().includes(q) ||
                getMethodLabel(e.payment_method).toLowerCase().includes(q)
        )
    }, [entries, searchQuery])

    const handleRegisterPayment = async () => {
        if (!newForm.description.trim() || !newForm.amount || !newForm.due_date) {
            toast.error('Preencha descrição, valor e data')
            return
        }
        setSaving(true)
        try {
            const res = await fetch('/api/financial/entries', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    entry_type: 'INCOME',
                    description: newForm.description.trim(),
                    amount: parseFloat(newForm.amount),
                    due_date: newForm.due_date,
                    payment_method: newForm.payment_method,
                }),
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error || 'Erro ao registrar pagamento')

            if (newForm.status === 'PAID' && data.entry?.id) {
                await fetch(`/api/financial/entries/${data.entry.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        status: 'PAID',
                        paid_date: newForm.due_date,
                        payment_method: newForm.payment_method,
                    }),
                })
            }

            toast.success('Pagamento registrado com sucesso')
            setShowNewModal(false)
            setNewForm({
                description: '',
                amount: '',
                due_date: new Date().toISOString().split('T')[0],
                payment_method: 'PIX',
                status: 'PAID',
            })
            fetchData()
        } catch (err: any) {
            toast.error(err.message || 'Erro ao registrar pagamento')
        } finally {
            setSaving(false)
        }
    }

    const handleConfirmBaixa = async () => {
        if (!payingEntry) return
        setSaving(true)
        try {
            const res = await fetch(`/api/financial/entries/${payingEntry.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: 'PAID',
                    paid_date: payDate,
                    payment_method: payMethod,
                    amount: payingEntry.amount,
                }),
            })
            if (!res.ok) throw new Error('Erro ao confirmar pagamento')
            toast.success('Recebimento liquidado com sucesso')
            setPayingEntry(null)
            fetchData()
        } catch (err: any) {
            toast.error(err.message || 'Erro ao liquidar recebimento')
        } finally {
            setSaving(false)
        }
    }

    const formatCurrency = (value: number) =>
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value || 0)

    const totalRevenue = filteredEntries.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0)
    const paidEntries = filteredEntries.filter((e) => e.status === 'PAID')
    const totalPaid = paidEntries.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0)
    const totalPending = filteredEntries
        .filter((e) => e.status === 'PENDING' || e.status === 'OVERDUE')
        .reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0)
    const averageTicket = filteredEntries.length ? totalRevenue / filteredEntries.length : 0

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'PAID':
                return (
                    <Badge variant="outline" className="bg-[#E8F2EE] text-[#155E4B] border-[#155E4B]/25 text-xs">
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Pago
                    </Badge>
                )
            case 'PENDING':
                return (
                    <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 text-xs">
                        <Clock className="h-3 w-3 mr-1" />
                        Pendente
                    </Badge>
                )
            case 'OVERDUE':
                return (
                    <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-200 text-xs">
                        <AlertTriangle className="h-3 w-3 mr-1" />
                        Vencido
                    </Badge>
                )
            default:
                return <Badge variant="outline" className="text-xs">{status}</Badge>
        }
    }

    const handleExportCSV = () => {
        if (filteredEntries.length === 0) {
            toast.error('Nenhum dado para exportar')
            return
        }
        const headers = ['Vencimento', 'Liquidação', 'Descrição', 'Forma de Pagamento', 'Situação', 'Valor']
        const rows = filteredEntries.map((entry) => [
            formatDateBR(entry.due_date),
            formatDateBR(entry.paid_date),
            entry.description,
            getMethodLabel(entry.payment_method),
            entry.status,
            String(entry.amount),
        ])
        const csvContent = [headers, ...rows]
            .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
            .join('\n')
        const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `pagamentos-recebimentos-${new Date().toISOString().split('T')[0]}.csv`
        link.click()
        URL.revokeObjectURL(url)
        toast.success('Exportação CSV concluída')
    }

    return (
        <div className="space-y-6 max-w-[1600px] mx-auto px-2 sm:px-4 py-3">
            {/* Cabeçalho */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-border">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[#E8F2EE] border border-[#155E4B]/20 flex items-center justify-center text-[#155E4B] shrink-0">
                        <CreditCard className="w-4 h-4" />
                    </div>
                    <div>
                        <h1 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight">
                            Pagamentos e Recebimentos
                        </h1>
                        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                            Registre recebimentos de pacientes, dê baixa em títulos pendentes e exporte extratos
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Select value={dateRange} onValueChange={setDateRange}>
                        <SelectTrigger className="w-36 min-h-[44px] sm:min-h-[40px] text-xs">
                            <SelectValue placeholder="Período" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="week">Última Semana</SelectItem>
                            <SelectItem value="month">Este Mês</SelectItem>
                            <SelectItem value="quarter">Este Trimestre</SelectItem>
                            <SelectItem value="year">Este Ano</SelectItem>
                            <SelectItem value="all">Todos</SelectItem>
                        </SelectContent>
                    </Select>

                    <Button variant="outline" size="icon" onClick={fetchData} className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px]">
                        <RefreshCcw className="h-4 w-4" />
                    </Button>

                    <Button variant="outline" onClick={handleExportCSV} className="min-h-[44px] sm:min-h-[40px] text-xs gap-1.5">
                        <Download className="w-4 h-4" />
                        CSV
                    </Button>

                    <Dialog open={showNewModal} onOpenChange={setShowNewModal}>
                        <DialogTrigger asChild>
                            <Button className="min-h-[44px] sm:min-h-[40px] bg-[#155E4B] hover:bg-[#114D3E] text-white text-xs font-medium">
                                <Plus className="w-4 h-4 mr-1.5" />
                                Registrar Pagamento
                            </Button>
                        </DialogTrigger>
                        <DialogContent className="sm:max-w-md">
                            <DialogHeader>
                                <DialogTitle>Registrar Recebimento</DialogTitle>
                                <DialogDescription>
                                    Lance um pagamento de consulta, sessão ou convênio diretamente no financeiro.
                                </DialogDescription>
                            </DialogHeader>
                            <div className="space-y-4 py-2">
                                <div className="space-y-1.5">
                                    <Label>Descrição *</Label>
                                    <Input
                                        value={newForm.description}
                                        onChange={(e) => setNewForm((f) => ({ ...f, description: e.target.value }))}
                                        placeholder="Ex: Sessão de terapia — Paciente"
                                        className="min-h-[44px]"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <Label>Valor (R$) *</Label>
                                        <Input
                                            type="number"
                                            step="0.01"
                                            value={newForm.amount}
                                            onChange={(e) => setNewForm((f) => ({ ...f, amount: e.target.value }))}
                                            placeholder="0,00"
                                            className="min-h-[44px]"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Data *</Label>
                                        <Input
                                            type="date"
                                            value={newForm.due_date}
                                            onChange={(e) => setNewForm((f) => ({ ...f, due_date: e.target.value }))}
                                            className="min-h-[44px]"
                                        />
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <Label>Forma de Pagamento</Label>
                                        <Select value={newForm.payment_method} onValueChange={(v) => setNewForm((f) => ({ ...f, payment_method: v }))}>
                                            <SelectTrigger className="min-h-[44px]"><SelectValue /></SelectTrigger>
                                            <SelectContent>
                                                {PAYMENT_METHODS.map((m) => (
                                                    <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Situação</Label>
                                        <Select value={newForm.status} onValueChange={(v) => setNewForm((f) => ({ ...f, status: v }))}>
                                            <SelectTrigger className="min-h-[44px]"><SelectValue /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="PAID">Recebido (Pago)</SelectItem>
                                                <SelectItem value="PENDING">Pendente</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                            </div>
                            <DialogFooter className="gap-2">
                                <Button variant="outline" onClick={() => setShowNewModal(false)} className="min-h-[44px]">Cancelar</Button>
                                <Button onClick={handleRegisterPayment} disabled={saving} className="bg-[#155E4B] hover:bg-[#114D3E] text-white min-h-[44px]">
                                    {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                                    Salvar pagamento
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </div>
            </div>

            {/* KPIs */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="border-border shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Total Recebido</CardTitle>
                        <DollarSign className="h-4 w-4 text-[#155E4B]" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-semibold text-[#155E4B] tabular-nums">{formatCurrency(totalPaid)}</div>
                        <p className="text-xs text-muted-foreground mt-1">{paidEntries.length} recebimento(s) liquidado(s)</p>
                    </CardContent>
                </Card>
                <Card className="border-border shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">A Receber</CardTitle>
                        <Clock className="h-4 w-4 text-amber-600" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-semibold text-amber-700 tabular-nums">{formatCurrency(totalPending)}</div>
                        <p className="text-xs text-muted-foreground mt-1">Pendentes ou vencidos no período</p>
                    </CardContent>
                </Card>
                <Card className="border-border shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Ticket Médio</CardTitle>
                        <TrendingUp className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-semibold text-foreground tabular-nums">{formatCurrency(averageTicket)}</div>
                        <p className="text-xs text-muted-foreground mt-1">Média por recebimento</p>
                    </CardContent>
                </Card>
                <Card className="border-border shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Total de Registros</CardTitle>
                        <CreditCard className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-semibold text-foreground tabular-nums">{filteredEntries.length}</div>
                        <p className="text-xs text-muted-foreground mt-1">Volume total: {formatCurrency(totalRevenue)}</p>
                    </CardContent>
                </Card>
            </div>

            {/* Tabela */}
            <Card className="border-border shadow-xs">
                <CardHeader className="pb-4 border-b border-border/70">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div>
                            <CardTitle className="text-base font-semibold">Histórico de Recebimentos</CardTitle>
                            <CardDescription className="text-xs mt-0.5">
                                {filteredEntries.length} {filteredEntries.length === 1 ? 'registro' : 'registros'}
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
                            <Select value={filterStatus} onValueChange={setFilterStatus}>
                                <SelectTrigger className="w-36 min-h-[44px] sm:min-h-[38px] text-xs">
                                    <Filter className="h-3.5 w-3.5 mr-1.5" />
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">Todas situações</SelectItem>
                                    <SelectItem value="PAID">Pago</SelectItem>
                                    <SelectItem value="PENDING">Pendente</SelectItem>
                                    <SelectItem value="OVERDUE">Vencido</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-4">
                    {loading ? (
                        <div className="space-y-3">
                            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full rounded-lg" />)}
                        </div>
                    ) : filteredEntries.length === 0 ? (
                        <div className="text-center py-12 text-muted-foreground border border-dashed border-border rounded-xl bg-muted/20">
                            <CreditCard className="h-9 w-9 mx-auto mb-2 opacity-40" />
                            <p className="text-sm font-medium text-foreground">Nenhum recebimento no período</p>
                            <p className="text-xs mt-0.5">Clique em Registrar Pagamento para adicionar um novo recebimento.</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Vencimento</TableHead>
                                        <TableHead>Descrição</TableHead>
                                        <TableHead>Forma de Pagamento</TableHead>
                                        <TableHead>Situação</TableHead>
                                        <TableHead className="text-right">Valor</TableHead>
                                        <TableHead className="text-right">Ações</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredEntries.map((entry) => (
                                        <TableRow key={entry.id}>
                                            <TableCell className="tabular-nums whitespace-nowrap">
                                                <div>{formatDateBR(entry.due_date)}</div>
                                                {entry.paid_date && (
                                                    <span className="text-[11px] text-muted-foreground">
                                                        Pago: {formatDateBR(entry.paid_date)}
                                                    </span>
                                                )}
                                            </TableCell>
                                            <TableCell className="font-medium text-foreground">{entry.description}</TableCell>
                                            <TableCell className="text-muted-foreground">{getMethodLabel(entry.payment_method)}</TableCell>
                                            <TableCell>{getStatusBadge(entry.status)}</TableCell>
                                            <TableCell className="text-right font-semibold text-[#155E4B] tabular-nums">
                                                {formatCurrency(entry.amount)}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                {(entry.status === 'PENDING' || entry.status === 'OVERDUE') ? (
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => {
                                                            setPayingEntry(entry)
                                                            setPayMethod(entry.payment_method || 'PIX')
                                                            setPayDate(new Date().toISOString().split('T')[0])
                                                        }}
                                                        className="h-8 text-xs gap-1 border-[#155E4B]/30 text-[#155E4B] hover:bg-[#E8F2EE]"
                                                    >
                                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                                        Dar baixa
                                                    </Button>
                                                ) : (
                                                    <span className="text-xs text-muted-foreground">—</span>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Modal Dar Baixa */}
            <Dialog open={!!payingEntry} onOpenChange={(o) => !o && setPayingEntry(null)}>
                <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle>Confirmar Recebimento</DialogTitle>
                        <DialogDescription>
                            {payingEntry?.description} — {formatCurrency(payingEntry?.amount || 0)}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                        <div className="space-y-1.5">
                            <Label>Data do Recebimento</Label>
                            <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} className="min-h-[44px]" />
                        </div>
                        <div className="space-y-1.5">
                            <Label>Forma de Pagamento</Label>
                            <Select value={payMethod} onValueChange={setPayMethod}>
                                <SelectTrigger className="min-h-[44px]"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {PAYMENT_METHODS.map((m) => (
                                        <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button variant="outline" onClick={() => setPayingEntry(null)} className="min-h-[44px]">Cancelar</Button>
                        <Button onClick={handleConfirmBaixa} disabled={saving} className="bg-[#155E4B] hover:bg-[#114D3E] text-white min-h-[44px]">
                            {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                            Confirmar baixa
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
