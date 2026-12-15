'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table'
import { Shield, Search, Download, RefreshCw, Calendar, AlertTriangle, Info, AlertCircle, Loader2 } from 'lucide-react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'

interface AuditLog {
    id: string
    user_name: string
    user_email: string
    action: string
    entity_type: string
    entity_id: string | null
    ip_address: string
    user_agent: string
    severity: string
    created_at: string
}

const SEVERITY_CONFIG: Record<string, { label: string; color: string; icon: any }> = {
    info: { label: 'Info', color: 'bg-muted text-foreground/80 border-border', icon: Info },
    low: { label: 'Baixa', color: 'bg-muted text-foreground/80 border-border', icon: Info },
    warning: { label: 'Atenção', color: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50', icon: AlertTriangle },
    error: { label: 'Erro', color: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/50', icon: AlertCircle },
    critical: { label: 'Crítico', color: 'bg-red-100 text-red-800 border-red-300 dark:bg-red-950/60 dark:text-red-200 dark:border-red-700', icon: AlertCircle },
}

const ACTION_LABELS: Record<string, string> = {
    'VIEW': 'Visualizou',
    'CREATE': 'Criou',
    'UPDATE': 'Atualizou',
    'DELETE': 'Excluiu',
    'EXPORT': 'Exportou',
    'LOGIN': 'Logou',
    'LOGOUT': 'Deslogou',
    'PAYMENT_RECONCILED': 'Conciliou Pagamento',
    'CONSENT_ACCEPTED': 'Aceitou Consentimento',
    'CONSENT_REVOKED': 'Revogou Consentimento',
}

const ENTITY_LABELS: Record<string, string> = {
    'PRONTUARIO': 'Prontuário',
    'APPOINTMENT': 'Agendamento',
    'PATIENT': 'Paciente',
    'DOCTOR': 'Profissional',
    'CLINIC': 'Clínica',
    'FINANCIAL': 'Financeiro',
    'USER': 'Usuário',
    'TELECONSULTA': 'Teleconsulta',
    'RECORDING': 'Gravação',
    'SYSTEM': 'Sistema',
    'SCHEDULE': 'Horário',
}

export default function AuditoriaPage() {
    const [logs, setLogs] = useState<AuditLog[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [filters, setFilters] = useState({
        action: 'all',
        severity: 'all',
        entity_type: 'all',
        date_from: '',
        date_to: '',
        search: '',
    })

    const fetchLogs = async () => {
        setIsLoading(true)
        try {
            const params = new URLSearchParams()
            if (filters.action !== 'all') params.append('action', filters.action)
            if (filters.severity !== 'all') params.append('severity', filters.severity)
            if (filters.entity_type !== 'all') params.append('entity_type', filters.entity_type)
            if (filters.date_from) params.append('date_from', filters.date_from)
            if (filters.date_to) params.append('date_to', filters.date_to)
            params.append('limit', '100')

            const res = await fetch(`/api/audit-logs?${params}`)
            if (res.ok) {
                const data = await res.json()
                setLogs(data.data || [])
            }
        } catch (error) {
            console.error('Error fetching audit logs:', error)
        } finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        fetchLogs()
    }, [])

    const handleFilter = () => {
        fetchLogs()
    }

    const handleExportCSV = () => {
        const headers = ['Data/Hora', 'Usuário', 'Email', 'Ação', 'Entidade', 'IP', 'Severidade']
        const rows = logs.map(log => [
            format(new Date(log.created_at), "dd/MM/yyyy HH:mm:ss", { locale: ptBR }),
            log.user_name,
            log.user_email,
            ACTION_LABELS[log.action] || log.action,
            ENTITY_LABELS[log.entity_type] || log.entity_type,
            log.ip_address,
            SEVERITY_CONFIG[log.severity]?.label || log.severity,
        ])

        const csv = [headers.join(','), ...rows.map(r => r.map(c => `"${c}"`).join(','))].join('\n')
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `auditoria_${format(new Date(), 'yyyy-MM-dd')}.csv`
        link.click()
        URL.revokeObjectURL(url)
    }

    const filteredLogs = filters.search
        ? logs.filter(log =>
            log.user_name?.toLowerCase().includes(filters.search.toLowerCase()) ||
            log.user_email?.toLowerCase().includes(filters.search.toLowerCase()) ||
            log.action?.toLowerCase().includes(filters.search.toLowerCase())
        )
        : logs

    const uniqueUsersCount = new Set(filteredLogs.map(l => l.user_name)).size
    const warningCount = filteredLogs.filter(l => l.severity === 'warning').length
    const errorCount = filteredLogs.filter(l => ['error', 'critical'].includes(l.severity)).length

    return (
        <div className="space-y-6 max-w-[1600px] mx-auto px-1 sm:px-4 py-2">
            {/* Header Editorial */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-border">
                <div>
                    <h1 className="text-xl font-semibold text-foreground tracking-tight">Auditoria</h1>
                    <p className="text-xs text-muted-foreground mt-0.5">Trilha de conformidade LGPD com registro de acessos e alterações no sistema</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    <Button variant="outline" onClick={fetchLogs} className="h-9 rounded-md text-xs font-medium">
                        <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                        Atualizar
                    </Button>
                    <Button variant="outline" onClick={handleExportCSV} disabled={logs.length === 0} className="h-9 rounded-md text-xs font-medium">
                        <Download className="h-3.5 w-3.5 mr-1.5" />
                        Exportar CSV
                    </Button>
                </div>
            </div>

            {/* Faixa Compacta de Indicadores */}
            <div className="rounded-lg border border-border bg-card grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 divide-x divide-border overflow-hidden">
                <div className="px-4 py-3.5">
                    <p className="text-xs font-medium text-muted-foreground">Registros Exibidos</p>
                    <p className="text-lg font-semibold text-foreground tabular-nums mt-0.5">{filteredLogs.length}</p>
                </div>
                <div className="px-4 py-3.5">
                    <p className="text-xs font-medium text-muted-foreground">Usuários Distintos</p>
                    <p className="text-lg font-semibold text-foreground tabular-nums mt-0.5">{uniqueUsersCount}</p>
                </div>
                <div className="px-4 py-3.5">
                    <p className="text-xs font-medium text-muted-foreground">Alertas</p>
                    <p className={`text-lg font-semibold tabular-nums mt-0.5 ${warningCount > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-foreground'}`}>
                        {warningCount}
                    </p>
                </div>
                <div className="px-4 py-3.5">
                    <p className="text-xs font-medium text-muted-foreground">Erros</p>
                    <p className={`text-lg font-semibold tabular-nums mt-0.5 ${errorCount > 0 ? 'text-destructive' : 'text-foreground'}`}>
                        {errorCount}
                    </p>
                </div>
            </div>

            {/* Barra de Filtros Compacta */}
            <div className="rounded-lg border border-border bg-card p-3.5">
                <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
                    <div className="space-y-1">
                        <Label className="text-xs font-medium text-muted-foreground">Buscar</Label>
                        <div className="relative">
                            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                            <Input
                                placeholder="Nome ou e-mail..."
                                className="pl-8 h-9 rounded-md text-xs"
                                value={filters.search}
                                onChange={(e) => setFilters(f => ({ ...f, search: e.target.value }))}
                            />
                        </div>
                    </div>
                    <div className="space-y-1">
                        <Label className="text-xs font-medium text-muted-foreground">Ação</Label>
                        <Select value={filters.action} onValueChange={(v) => setFilters(f => ({ ...f, action: v }))}>
                            <SelectTrigger className="h-9 rounded-md text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Todas</SelectItem>
                                <SelectItem value="VIEW">Visualização</SelectItem>
                                <SelectItem value="CREATE">Criação</SelectItem>
                                <SelectItem value="UPDATE">Atualização</SelectItem>
                                <SelectItem value="DELETE">Exclusão</SelectItem>
                                <SelectItem value="LOGIN">Login</SelectItem>
                                <SelectItem value="EXPORT">Exportação</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1">
                        <Label className="text-xs font-medium text-muted-foreground">Severidade</Label>
                        <Select value={filters.severity} onValueChange={(v) => setFilters(f => ({ ...f, severity: v }))}>
                            <SelectTrigger className="h-9 rounded-md text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Todas</SelectItem>
                                <SelectItem value="info">Info</SelectItem>
                                <SelectItem value="warning">Atenção</SelectItem>
                                <SelectItem value="error">Erro</SelectItem>
                                <SelectItem value="critical">Crítico</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1">
                        <Label className="text-xs font-medium text-muted-foreground">Data Início</Label>
                        <Input
                            type="date"
                            className="h-9 rounded-md text-xs tabular-nums"
                            value={filters.date_from}
                            onChange={(e) => setFilters(f => ({ ...f, date_from: e.target.value }))}
                        />
                    </div>
                    <div className="space-y-1">
                        <Label className="text-xs font-medium text-muted-foreground">Data Fim</Label>
                        <Input
                            type="date"
                            className="h-9 rounded-md text-xs tabular-nums"
                            value={filters.date_to}
                            onChange={(e) => setFilters(f => ({ ...f, date_to: e.target.value }))}
                        />
                    </div>
                    <div>
                        <Button onClick={handleFilter} className="w-full h-9 rounded-md text-xs font-medium bg-primary hover:bg-primary/90 text-primary-foreground">
                            <Search className="h-3.5 w-3.5 mr-1.5" />
                            Filtrar
                        </Button>
                    </div>
                </div>
            </div>

            {/* Tabela de Auditoria */}
            <Card className="rounded-lg border-border shadow-none overflow-hidden">
                <CardHeader className="pb-3 border-b border-border/60">
                    <CardTitle className="text-sm font-semibold">Registros de Auditoria</CardTitle>
                    <CardDescription className="text-xs">
                        Histórico de ações realizadas no sistema, rastreável por usuário, ação e horário
                    </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                    {isLoading ? (
                        <div className="flex justify-center p-10">
                            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                        </div>
                    ) : filteredLogs.length === 0 ? (
                        <div className="text-center py-12 text-muted-foreground px-4">
                            <Shield className="h-8 w-8 mx-auto mb-2.5 opacity-50" />
                            <p className="text-sm font-medium text-foreground">Nenhum registro de auditoria encontrado</p>
                            <p className="text-xs mt-1">Os registros aparecerão conforme os usuários interagirem com o sistema.</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader className="bg-muted/40">
                                    <TableRow className="hover:bg-transparent">
                                        <TableHead className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Data/Hora</TableHead>
                                        <TableHead className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Usuário</TableHead>
                                        <TableHead className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Ação</TableHead>
                                        <TableHead className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Entidade</TableHead>
                                        <TableHead className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">IP</TableHead>
                                        <TableHead className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Severidade</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredLogs.map((log) => {
                                        const severityConfig = SEVERITY_CONFIG[log.severity] || SEVERITY_CONFIG.info
                                        const SeverityIcon = severityConfig.icon
                                        return (
                                            <TableRow key={log.id} className="hover:bg-muted/30">
                                                <TableCell className="whitespace-nowrap text-xs text-foreground/85 tabular-nums">
                                                    <div className="flex items-center gap-1.5">
                                                        <Calendar className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                                        {format(new Date(log.created_at), "dd/MM/yy HH:mm", { locale: ptBR })}
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <div>
                                                        <p className="font-medium text-sm text-foreground">{log.user_name}</p>
                                                        <p className="text-xs text-muted-foreground">{log.user_email}</p>
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline" className="text-xs font-normal">
                                                        {ACTION_LABELS[log.action] || log.action}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-sm text-foreground/85">
                                                    {ENTITY_LABELS[log.entity_type] || log.entity_type}
                                                </TableCell>
                                                <TableCell className="text-xs text-muted-foreground tabular-nums">
                                                    {log.ip_address || '—'}
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline" className={`text-xs font-medium ${severityConfig.color}`}>
                                                        <SeverityIcon className="h-3 w-3 mr-1" />
                                                        {severityConfig.label}
                                                    </Badge>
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
