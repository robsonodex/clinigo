'use client'

import { useState, useEffect, useCallback } from 'react'
import dynamic from 'next/dynamic'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import {
    Receipt,
    Search,
    Plus,
    Download,
    Upload,
    FileText,
    CheckCircle2,
    Clock,
    AlertCircle,
    Building2,
    Calendar,
    DollarSign,
    Send,
    BarChart3,
    ArrowRightLeft,
    ShieldAlert,
    Copy,
    Printer,
    Trash2,
} from 'lucide-react'
import Link from 'next/link'
import { toast } from 'sonner'
import { useFaturamentoPremium } from '@/lib/tiss/use-faturamento-premium'
import { StatusFilterTabs, type StatusFilterOption } from '@/components/tiss/status-filter-tabs'
import { AccountElaborationTab } from '@/components/tiss/account-elaboration-tab'
import { TissPresetHelpButton } from '@/components/tiss/tiss-contextual-help'
import { TissRevenueRadarCard } from '@/components/tiss/TissRevenueRadarCard'

const NewGuideDialog = dynamic(
    () => import('./new-guide-dialog').then((m) => m.NewGuideDialog),
    { ssr: false }
)
const GuideValidationPanel = dynamic(
    () => import('@/components/tiss/guide-validation-panel').then((m) => m.GuideValidationPanel),
    { ssr: false }
)
const CancelGuideDialog = dynamic(
    () => import('@/components/tiss/cancel-guide-dialog').then((m) => m.CancelGuideDialog),
    { ssr: false }
)
const GuidePrintModal = dynamic(
    () => import('@/components/tiss/guide-print-modal').then((m) => m.GuidePrintModal),
    { ssr: false }
)
const HistoryDrawer = dynamic(
    () => import('@/components/tiss/HistoryDrawer').then((m) => m.HistoryDrawer),
    { ssr: false }
)

interface TissGuia {
    id: string
    numero: string
    tipo: 'consulta' | 'sadt' | 'internacao'
    paciente: string
    procedimento: string
    operadora: string
    valor: number
    status: 'pendente' | 'enviada' | 'aprovada' | 'negada' | 'paga'
    data_criacao: string
}

function exportTissGuidesCsv(guides: TissGuia[]) {
    if (!guides.length) {
        toast.info('Nenhuma guia disponível para exportar')
        return
    }
    const headers = ['Número', 'Tipo', 'Paciente', 'Procedimento', 'Operadora', 'Valor (R$)', 'Status', 'Data']
    const escapeCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const rows = [
        headers.join(';'),
        ...guides.map((g) =>
            [
                escapeCell(g.numero),
                escapeCell(g.tipo),
                escapeCell(g.paciente),
                escapeCell(g.procedimento),
                escapeCell(g.operadora),
                Number(g.valor || 0).toFixed(2).replace('.', ','),
                escapeCell(g.status),
                escapeCell(g.data_criacao),
            ].join(';')
        ),
    ]
    const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `guias-tiss-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    toast.success(`${guides.length} guia(s) exportada(s) em CSV`)
}

// =============================================================================
// PÁGINA LEGADA (Renderizada exclusivamente quando faturamento_premium = false)
// =============================================================================

function LegacyTissPage() {
    const [search, setSearch] = useState('')
    const [periodMonth, setPeriodMonth] = useState('')
    const [sectionView, setSectionView] = useState<'elaboracao' | 'guias'>('elaboracao')
    const [tab, setTab] = useState('all')
    const [isLoading, setIsLoading] = useState(false)
    const [guiasLoaded, setGuiasLoaded] = useState(false)
    const [guias, setGuias] = useState<TissGuia[]>([])
    const [mountNewGuide, setMountNewGuide] = useState(false)

    const fetchGuias = useCallback(async () => {
        setIsLoading(true)
        try {
            const response = await fetch('/api/tiss/guides?limit=100')
            if (response.ok) {
                const data = await response.json()
                setGuias(data.guides || [])
            } else {
                setGuias([])
            }
        } catch (error) {
            console.error('Error fetching TISS guides:', error)
            setGuias([])
        } finally {
            setIsLoading(false)
            setGuiasLoaded(true)
        }
    }, [])

    useEffect(() => {
        if (sectionView === 'guias' && !guiasLoaded) {
            fetchGuias()
        }
    }, [sectionView, guiasLoaded, fetchGuias])

    const getStatusBadge = (status: TissGuia['status']) => {
        switch (status) {
            case 'pendente':
                return <Badge variant="secondary"><Clock className="w-3 h-3 mr-1" />Pendente</Badge>
            case 'enviada':
                return <Badge variant="outline" className="text-blue-700 border-blue-200"><Send className="w-3 h-3 mr-1" />Enviada</Badge>
            case 'aprovada':
                return <Badge variant="default" className="bg-emerald-600"><CheckCircle2 className="w-3 h-3 mr-1" />Aprovada</Badge>
            case 'negada':
                return <Badge variant="destructive"><AlertCircle className="w-3 h-3 mr-1" />Negada</Badge>
            case 'paga':
                return <Badge variant="default" className="bg-emerald-700"><DollarSign className="w-3 h-3 mr-1" />Paga</Badge>
            default:
                return <Badge variant="secondary">{status}</Badge>
        }
    }

    const filteredGuias = guias.filter((g) => {
        const matchesSearch =
            !search.trim() ||
            g.paciente?.toLowerCase().includes(search.toLowerCase()) ||
            g.numero?.toLowerCase().includes(search.toLowerCase()) ||
            g.operadora?.toLowerCase().includes(search.toLowerCase())
        const matchesPeriod =
            !periodMonth ||
            (g.data_criacao && (g.data_criacao.includes(periodMonth) || g.data_criacao.includes(`${periodMonth.slice(5, 7)}/${periodMonth.slice(0, 4)}`)))
        return matchesSearch && matchesPeriod
    })

    return (
        <div className="space-y-6">
            <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
                <div className="min-w-0">
                    <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
                        <Receipt className="w-6 h-6 shrink-0" />
                        <span>Faturamento TISS</span>
                        <Badge variant="secondary" className="bg-blue-100 text-blue-700 text-xs">
                            PRO
                        </Badge>
                    </h1>
                    <p className="text-muted-foreground text-xs mt-0.5">
                        Gerenciamento de contas médicas, remessas XML e guias TISS para convênios
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                    <Button asChild variant="outline" className="h-9 min-h-[36px] px-3 gap-1.5 text-xs font-medium rounded-md shadow-none shrink-0 whitespace-nowrap">
                        <Link href="/dashboard/tiss/batches" prefetch={false}>
                            <FileText className="w-3.5 h-3.5 shrink-0" />
                            <span>Remessas / Lotes</span>
                        </Link>
                    </Button>
                    <Button asChild variant="outline" className="h-9 min-h-[36px] px-3 gap-1.5 text-xs font-medium rounded-md shadow-none shrink-0 whitespace-nowrap border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100">
                        <Link href="/dashboard/tiss/glosas" prefetch={false}>
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>Glosas</span>
                        </Link>
                    </Button>
                    <Button asChild variant="outline" className="h-9 min-h-[36px] px-3 gap-1.5 text-xs font-medium rounded-md shadow-none shrink-0 whitespace-nowrap">
                        <Link href="/dashboard/tiss/reports/loss-analysis" prefetch={false}>
                            <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                            <span>BI de Perdas</span>
                        </Link>
                    </Button>
                    <Button asChild variant="outline" className="h-9 min-h-[36px] px-3 gap-1.5 text-xs font-medium rounded-md shadow-none shrink-0 whitespace-nowrap">
                        <Link href="/dashboard/tiss/migration" prefetch={false}>
                            <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                            <span>Migração</span>
                        </Link>
                    </Button>
                    <Button variant="outline" className="h-9 min-h-[36px] px-3 gap-1.5 text-xs font-medium rounded-md shadow-none shrink-0 whitespace-nowrap" onClick={() => { setSectionView('guias'); setTab('import'); }}>
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        <span>Importar XML</span>
                    </Button>
                    <TissPresetHelpButton topicKey="tiss-elaboracao-contas" triggerLabel="Ajuda TISS" />
                    {mountNewGuide ? (
                        <NewGuideDialog onSuccess={fetchGuias} overridePremium={false} defaultOpen={true} />
                    ) : (
                        <Button
                            type="button"
                            onClick={() => setMountNewGuide(true)}
                            className="h-9 min-h-[36px] px-3.5 gap-1.5 text-xs font-medium rounded-md shadow-none shrink-0 whitespace-nowrap"
                        >
                            <Plus className="w-3.5 h-3.5 shrink-0" />
                            <span>Nova Guia</span>
                        </Button>
                    )}
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
                <Button
                    type="button"
                    variant={sectionView === 'elaboracao' ? 'default' : 'outline'}
                    onClick={() => setSectionView('elaboracao')}
                    className="h-9 min-h-[36px] px-3.5 text-xs font-medium rounded-md shadow-none"
                >
                    Elaboração de Contas
                </Button>
                <Button
                    type="button"
                    variant={sectionView === 'guias' ? 'default' : 'outline'}
                    onClick={() => setSectionView('guias')}
                    className="h-9 min-h-[36px] px-3.5 text-xs font-medium rounded-md shadow-none"
                >
                    {guiasLoaded ? `Guias TISS (${guias.length})` : 'Guias TISS'}
                </Button>
            </div>

            {sectionView === 'elaboracao' ? (
                <AccountElaborationTab onUpdated={fetchGuias} />
            ) : (
                <>
            <div className="grid gap-4 md:grid-cols-5">
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold">{guias.length}</div>
                        <p className="text-sm text-muted-foreground">Total de guias</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-amber-600">
                            {guias.filter((g) => g.status === 'pendente').length}
                        </div>
                        <p className="text-sm text-muted-foreground">Pendentes</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-blue-600">
                            {guias.filter((g) => g.status === 'enviada').length}
                        </div>
                        <p className="text-sm text-muted-foreground">Enviadas</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-green-600">
                            {guias.filter((g) => g.status === 'aprovada' || g.status === 'paga').length}
                        </div>
                        <p className="text-sm text-muted-foreground">Aprovadas/Pagas</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-green-600">
                            R$ {guias.filter((g) => g.status === 'paga').reduce((acc, g) => acc + g.valor, 0).toLocaleString('pt-BR')}
                        </div>
                        <p className="text-sm text-muted-foreground">Valor recebido</p>
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardContent className="pt-6">
                    <div className="flex flex-wrap gap-3">
                        <div className="relative flex-1 min-w-[220px]">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                            <Input
                                placeholder="Buscar por paciente, número ou operadora..."
                                className="pl-9"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                        <Input
                            type="month"
                            aria-label="Filtrar por mês"
                            value={periodMonth}
                            onChange={(e) => setPeriodMonth(e.target.value)}
                            className="w-44"
                        />
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => exportTissGuidesCsv(filteredGuias.filter((g) => tab === 'all' || g.status === tab))}
                        >
                            <Download className="w-4 h-4 mr-2" />
                            Exportar CSV
                        </Button>
                    </div>
                </CardContent>
            </Card>

            <Tabs value={tab} onValueChange={setTab} className="space-y-4">
                <TabsList>
                    <TabsTrigger value="all">Todas</TabsTrigger>
                    <TabsTrigger value="pendente">Pendentes</TabsTrigger>
                    <TabsTrigger value="enviada">Enviadas</TabsTrigger>
                    <TabsTrigger value="aprovada">Aprovadas</TabsTrigger>
                    <TabsTrigger value="import" className="gap-2">
                        <Upload className="w-4 h-4" />
                        Importar
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="import">
                    <Card>
                        <CardHeader>
                            <CardTitle>Importar Guias TISS</CardTitle>
                            <CardDescription>
                                Importe lotes de guias a partir de arquivos XML ou Excel/CSV
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="flex flex-col items-center justify-center border-2 border-dashed rounded-lg p-12 space-y-4">
                                <div className="p-4 bg-muted rounded-full">
                                    <Upload className="w-8 h-8 text-muted-foreground" />
                                </div>
                                <div className="text-center space-y-1">
                                    <h3 className="font-medium">Arraste arquivos aqui ou clique para selecionar</h3>
                                    <p className="text-sm text-muted-foreground">
                                        Suporta arquivos .xml, .xlsx, .csv
                                    </p>
                                </div>
                                <Input
                                    type="file"
                                    className="max-w-xs mt-4"
                                    accept=".xml,.xlsx,.csv"
                                    onChange={async (e) => {
                                        const file = e.target.files?.[0]
                                        if (!file) return

                                        const formData = new FormData()
                                        formData.append('file', file)

                                        try {
                                            toast('Importando arquivo...')
                                            const res = await fetch('/api/tiss/import', {
                                                method: 'POST',
                                                body: formData
                                            })

                                            const data = await res.json()
                                            if (res.ok) {
                                                toast.success(data.message || 'Arquivo TISS importado com sucesso')
                                                setTab('all')
                                            } else {
                                                const errText = typeof data.error === 'string' ? data.error : data.error?.message || data.message || 'Erro ao importar';
                                                toast.error(errText)
                                            }
                                        } catch (err) {
                                            console.error(err)
                                            toast.error('Erro ao importar arquivo TISS')
                                        }
                                    }}
                                />
                                <div className="text-xs text-muted-foreground mt-4 max-w-sm text-center">
                                    <p>Certifique-se que o arquivo segue o padrão TISS 4.0 ou o modelo de importação do CliniGo.</p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value={tab} className="space-y-4">
                    {filteredGuias
                        .filter((g) => tab === 'all' || g.status === tab)
                        .map((guia) => (
                            <Card key={guia.id} className="hover:shadow-md transition-shadow">
                                <CardContent className="pt-6">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-4">
                                            <div className="p-3 bg-primary/10 rounded-lg">
                                                <FileText className="w-6 h-6 text-primary" />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <h3 className="font-semibold">{guia.numero}</h3>
                                                    <Badge variant="secondary" className="text-xs">
                                                        {guia.tipo.toUpperCase()}
                                                    </Badge>
                                                </div>
                                                <p className="text-sm">{guia.paciente}</p>
                                                <p className="text-sm text-muted-foreground">
                                                    {guia.procedimento}
                                                </p>
                                                <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                                                    <Building2 className="w-3 h-3" />
                                                    {guia.operadora}
                                                    <span>•</span>
                                                    <Calendar className="w-3 h-3" />
                                                    {guia.data_criacao}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-4">
                                            <div className="text-right">
                                                <p className="font-semibold text-lg">
                                                    R$ {guia.valor.toLocaleString('pt-BR')}
                                                </p>
                                                {getStatusBadge(guia.status)}
                                            </div>
                                            <div className="flex gap-2">
                                                <Button asChild variant="outline" size="sm">
                                                    <Link href="/dashboard/tiss/batches">
                                                        Gerenciar Lotes
                                                    </Link>
                                                </Button>
                                            </div>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        ))}

                    {filteredGuias.filter((g) => tab === 'all' || g.status === tab).length === 0 && (
                        <Card>
                            <CardContent className="py-12 text-center">
                                <Receipt className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                                <p className="font-medium">Nenhuma guia encontrada</p>
                                <p className="text-sm text-muted-foreground mt-1">
                                    Clique em "Nova Guia" para criar
                                </p>
                            </CardContent>
                        </Card>
                    )}
                </TabsContent>
            </Tabs>

            <Card className="bg-blue-50 border-blue-200">
                <CardContent className="pt-6">
                    <div className="flex items-start gap-3">
                        <Receipt className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                        <div>
                            <h4 className="font-medium text-blue-900">Padrão TISS 4.0</h4>
                            <p className="text-sm text-blue-800 mt-1">
                                Este módulo segue as especificações TISS (Troca de Informações em Saúde
                                Suplementar) da ANS. As guias são geradas em formato XML compatível
                                com todas as operadoras de saúde.
                            </p>
                        </div>
                    </div>
                </CardContent>
            </Card>
                </>
            )}
        </div>
    )
}

// =============================================================================
// PÁGINA PREMIUM (Renderizada exclusivamente quando faturamento_premium = true)
// =============================================================================

function PremiumTissPage() {
    const [search, setSearch] = useState('')
    const [periodMonth, setPeriodMonth] = useState('')
    const [sectionView, setSectionView] = useState<'elaboracao' | 'guias'>('elaboracao')
    const [tab, setTab] = useState('all')
    const [isLoading, setIsLoading] = useState(false)
    const [guiasLoaded, setGuiasLoaded] = useState(false)
    const [guias, setGuias] = useState<TissGuia[]>([])
    const [mountNewGuide, setMountNewGuide] = useState(false)

    // Estados para modais de ações G3, G4, G6
    const [validationGuide, setValidationGuide] = useState<TissGuia | null>(null)
    const [cancelGuide, setCancelGuide] = useState<TissGuia | null>(null)
    const [printGuide, setPrintGuide] = useState<TissGuia | null>(null)
    const [isDuplicatingId, setIsDuplicatingId] = useState<string | null>(null)
    const [historyGuideId, setHistoryGuideId] = useState<string | null>(null)
    const [isImportModalOpen, setIsImportModalOpen] = useState(false)

    const statusOptions: StatusFilterOption[] = [
        { value: 'all', label: 'Todas', count: guias.length },
        { value: 'pendente', label: 'Pendentes', count: guias.filter((g) => g.status === 'pendente').length },
        { value: 'enviada', label: 'Enviadas', count: guias.filter((g) => g.status === 'enviada').length },
        { value: 'aprovada', label: 'Aprovadas', count: guias.filter((g) => g.status === 'aprovada').length },
        { value: 'negada', label: 'Negadas', count: guias.filter((g) => g.status === 'negada').length },
        { value: 'paga', label: 'Pagas', count: guias.filter((g) => g.status === 'paga').length },
    ]

    const fetchGuias = useCallback(async () => {
        setIsLoading(true)
        try {
            const response = await fetch('/api/tiss/guides?limit=100')
            if (response.ok) {
                const data = await response.json()
                setGuias(data.guides || [])
            } else {
                setGuias([])
            }
        } catch (error) {
            console.error('Error fetching TISS guides:', error)
            setGuias([])
        } finally {
            setIsLoading(false)
            setGuiasLoaded(true)
        }
    }, [])

    useEffect(() => {
        if (sectionView === 'guias' && !guiasLoaded) {
            fetchGuias()
        }
    }, [sectionView, guiasLoaded, fetchGuias])

    const handleDuplicate = async (guiaId: string) => {
        setIsDuplicatingId(guiaId)
        try {
            const res = await fetch(`/api/tiss/guides/${guiaId}/duplicate`, {
                method: 'POST',
            })
            const data = await res.json()
            if (!res.ok) {
                const errorMsg = typeof data.error === 'string' ? data.error : data.error?.message || data.message || 'Erro ao duplicar guia';
                throw new Error(errorMsg);
            }

            toast.success(data.message || 'Guia duplicada com sucesso!')
            fetchGuias()
        } catch (err: any) {
            toast.error(err.message || 'Falha ao duplicar guia')
        } finally {
            setIsDuplicatingId(null)
        }
    }

    const getStatusBadge = (status: TissGuia['status']) => {
        switch (status) {
            case 'pendente':
                return <Badge variant="secondary"><Clock className="w-3 h-3 mr-1" />Pendente</Badge>
            case 'enviada':
                return <Badge variant="outline" className="border-blue-300 text-blue-800"><Send className="w-3 h-3 mr-1" />Enviada</Badge>
            case 'aprovada':
                return <Badge variant="default" className="bg-emerald-600"><CheckCircle2 className="w-3 h-3 mr-1" />Aprovada</Badge>
            case 'negada':
                return <Badge variant="destructive"><AlertCircle className="w-3 h-3 mr-1" />Negada</Badge>
            case 'paga':
                return <Badge variant="default" className="bg-emerald-700"><DollarSign className="w-3 h-3 mr-1" />Paga</Badge>
            default:
                return <Badge variant="secondary">{status}</Badge>
        }
    }

    const filteredGuias = guias.filter((g) => {
        const matchesSearch =
            !search.trim() ||
            g.paciente?.toLowerCase().includes(search.toLowerCase()) ||
            g.numero?.toLowerCase().includes(search.toLowerCase()) ||
            g.operadora?.toLowerCase().includes(search.toLowerCase())
        const matchesPeriod =
            !periodMonth ||
            (g.data_criacao && (g.data_criacao.includes(periodMonth) || g.data_criacao.includes(`${periodMonth.slice(5, 7)}/${periodMonth.slice(0, 4)}`)))
        return matchesSearch && matchesPeriod
    })

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-3 pb-3 border-b border-border">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <h1 className="text-xl font-semibold tracking-tight text-foreground">
                                Faturamento TISS
                            </h1>
                            <Badge variant="secondary" className="bg-emerald-50 text-emerald-800 border-emerald-200 font-medium text-[11px]">
                                Premium
                            </Badge>
                        </div>
                        <p className="text-muted-foreground text-xs mt-0.5">
                            Gestão integral de faturamento conforme padrão ANS com prevenção ativa de glosas
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <Button asChild variant="outline" className="h-9 px-2.5 gap-1.5 text-xs font-medium rounded-md shadow-none shrink-0 whitespace-nowrap">
                            <Link href="/dashboard/tiss/batches" prefetch={false}>
                                <FileText className="w-3.5 h-3.5 shrink-0" />
                                <span>Lotes</span>
                            </Link>
                        </Button>
                        <Button asChild variant="outline" className="h-9 px-2.5 gap-1.5 text-xs font-medium rounded-md shadow-none shrink-0 whitespace-nowrap border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100">
                            <Link href="/dashboard/tiss/glosas" prefetch={false}>
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>Glosas</span>
                            </Link>
                        </Button>
                        <Button asChild variant="outline" className="h-9 px-2.5 gap-1.5 text-xs font-medium rounded-md shadow-none shrink-0 whitespace-nowrap">
                            <Link href="/dashboard/tiss/reports/loss-analysis" prefetch={false}>
                                <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                                <span>BI de Perdas</span>
                            </Link>
                        </Button>
                        <Button asChild variant="outline" className="h-9 px-2.5 gap-1.5 text-xs font-medium rounded-md shadow-none shrink-0 whitespace-nowrap">
                            <Link href="/dashboard/tiss/migration" prefetch={false}>
                                <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                                <span>Migração</span>
                            </Link>
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            className="h-9 px-2.5 gap-1.5 text-xs font-medium rounded-md shadow-none shrink-0 whitespace-nowrap"
                            onClick={() => setIsImportModalOpen(true)}
                        >
                            <Upload className="w-3.5 h-3.5 shrink-0" />
                            <span>Importar XML</span>
                        </Button>
                        <TissPresetHelpButton topicKey="tiss-elaboracao-contas" triggerLabel="Ajuda" />
                        {mountNewGuide ? (
                            <NewGuideDialog onSuccess={fetchGuias} overridePremium={true} defaultOpen={true} />
                        ) : (
                            <Button
                                type="button"
                                onClick={() => setMountNewGuide(true)}
                                className="h-9 px-3.5 gap-1.5 text-xs font-medium rounded-md shadow-none shrink-0 whitespace-nowrap"
                            >
                                <Plus className="w-3.5 h-3.5 shrink-0" />
                                <span>Nova Guia</span>
                            </Button>
                        )}
                    </div>
                </div>
            </div>

            <TissRevenueRadarCard onGoToElaboration={() => setSectionView('elaboracao')} />

            <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
                <Button
                    type="button"
                    data-help-target="tiss-tab-elaboracao"
                    variant={sectionView === 'elaboracao' ? 'default' : 'outline'}
                    onClick={() => setSectionView('elaboracao')}
                    className="h-9 min-h-[36px] px-3.5 text-xs font-medium rounded-md shadow-none"
                >
                    Elaboração de Contas
                </Button>
                <Button
                    type="button"
                    variant={sectionView === 'guias' ? 'default' : 'outline'}
                    onClick={() => setSectionView('guias')}
                    className="h-9 min-h-[36px] px-3.5 text-xs font-medium rounded-md shadow-none"
                >
                    {guiasLoaded ? `Guias TISS (${guias.length})` : 'Guias TISS'}
                </Button>
            </div>

            {sectionView === 'elaboracao' ? (
                <AccountElaborationTab onUpdated={fetchGuias} />
            ) : (
                <>
            <div className="grid gap-4 md:grid-cols-5">
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold">{guias.length}</div>
                        <p className="text-xs text-muted-foreground">Total de guias</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-amber-600">
                            {guias.filter((g) => g.status === 'pendente').length}
                        </div>
                        <p className="text-xs text-muted-foreground">Pendentes</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-blue-600">
                            {guias.filter((g) => g.status === 'enviada').length}
                        </div>
                        <p className="text-xs text-muted-foreground">Enviadas em lote</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-emerald-600">
                            {guias.filter((g) => g.status === 'aprovada' || g.status === 'paga').length}
                        </div>
                        <p className="text-xs text-muted-foreground">Aprovadas/Pagas</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-emerald-700">
                            R$ {guias.filter((g) => g.status === 'paga').reduce((acc, g) => acc + g.valor, 0).toLocaleString('pt-BR')}
                        </div>
                        <p className="text-xs text-muted-foreground">Valor recebido</p>
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardContent className="pt-6">
                    <div className="flex flex-wrap gap-3">
                        <div className="relative flex-1 min-w-[220px]">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                            <Input
                                placeholder="Buscar por paciente, número ou operadora..."
                                className="pl-9 text-xs"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                        <Input
                            type="month"
                            aria-label="Filtrar por mês"
                            value={periodMonth}
                            onChange={(e) => setPeriodMonth(e.target.value)}
                            className="w-44 h-9 text-xs"
                        />
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => exportTissGuidesCsv(filteredGuias.filter((g) => tab === 'all' || g.status === tab))}
                        >
                            <Download className="w-4 h-4 mr-1.5" />
                            Exportar CSV
                        </Button>
                    </div>
                </CardContent>
            </Card>

            <div className="space-y-4">
                <StatusFilterTabs
                    value={tab}
                    onValueChange={setTab}
                    options={statusOptions}
                    urlParamKey="status"
                />

                <div className="space-y-3">
                    {filteredGuias
                        .filter((g) => tab === 'all' || g.status === tab)
                        .map((guia) => (
                            <Card key={guia.id} className="hover:shadow-sm transition-shadow border">
                                <CardContent className="pt-4 pb-4">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-4">
                                            <div className="p-2.5 bg-primary/10 rounded-lg">
                                                <FileText className="w-5 h-5 text-primary" />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <h3 className="font-semibold text-sm">{guia.numero}</h3>
                                                    <Badge variant="secondary" className="text-[10px] uppercase font-mono">
                                                        {guia.tipo}
                                                    </Badge>
                                                </div>
                                                <p className="text-xs font-medium text-foreground">{guia.paciente}</p>
                                                <p className="text-xs text-muted-foreground">{guia.procedimento}</p>
                                                <div className="flex items-center gap-2 mt-1 text-[11px] text-muted-foreground">
                                                    <Building2 className="w-3 h-3" />
                                                    {guia.operadora}
                                                    <span>•</span>
                                                    <Calendar className="w-3 h-3" />
                                                    {guia.data_criacao}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-4">
                                            <div className="text-right">
                                                <p className="font-semibold text-sm font-mono">
                                                    R$ {guia.valor.toLocaleString('pt-BR')}
                                                </p>
                                                {getStatusBadge(guia.status)}
                                            </div>

                                            {/* Ações completas B2 + F2 */}
                                            <div className="flex items-center gap-1.5">
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => setValidationGuide(guia)}
                                                    className="h-8 text-xs gap-1"
                                                >
                                                    <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                                                    Validar
                                                </Button>

                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => handleDuplicate(guia.id)}
                                                    disabled={isDuplicatingId === guia.id}
                                                    className="h-8 text-xs gap-1"
                                                >
                                                    <Copy className="w-3.5 h-3.5 text-blue-600" />
                                                    Duplicar
                                                </Button>

                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => setPrintGuide(guia)}
                                                    className="h-8 text-xs gap-1"
                                                >
                                                    <Printer className="w-3.5 h-3.5 text-zinc-600" />
                                                    Imprimir
                                                </Button>

                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => setHistoryGuideId(guia.id)}
                                                    className="h-8 text-xs gap-1"
                                                    title="Histórico e auditoria da guia"
                                                >
                                                    <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                                                    Histórico
                                                </Button>

                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => setCancelGuide(guia)}
                                                    className="h-8 text-xs text-destructive hover:bg-destructive/10"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </Button>
                                            </div>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        ))}

                    {filteredGuias.filter((g) => tab === 'all' || g.status === tab).length === 0 && (
                        <Card>
                            <CardContent className="py-12 text-center">
                                <Receipt className="w-10 h-10 mx-auto mb-3 text-muted-foreground opacity-40" />
                                <p className="font-medium text-xs">Nenhuma guia encontrada</p>
                                <p className="text-xs text-muted-foreground mt-1">
                                    Utilize "Nova Guia" para cadastrar uma guia TISS.
                                </p>
                            </CardContent>
                        </Card>
                    )}
                </div>
            </div>

            {/* Painel de Validação G3 */}
            {validationGuide && (
                <GuideValidationPanel
                    open={Boolean(validationGuide)}
                    onOpenChange={(open) => !open && setValidationGuide(null)}
                    guide={validationGuide as any}
                    onValidationComplete={fetchGuias}
                />
            )}

            {/* Diálogo de Cancelamento / Exclusão G4 */}
            {cancelGuide && (
                <CancelGuideDialog
                    open={Boolean(cancelGuide)}
                    onOpenChange={(open) => !open && setCancelGuide(null)}
                    guide={cancelGuide as any}
                    onCancelled={() => {
                        setCancelGuide(null)
                        fetchGuias()
                    }}
                />
            )}

            {/* Modal de Impressão G6 */}
            {printGuide && (
                <GuidePrintModal
                    open={Boolean(printGuide)}
                    onOpenChange={(open) => !open && setPrintGuide(null)}
                    guide={{
                        id: printGuide.id,
                        guide_number: printGuide.numero,
                        guide_type: printGuide.tipo,
                        status: printGuide.status.toUpperCase(),
                        patient_name: printGuide.paciente,
                        procedure_name: printGuide.procedimento,
                        operator_name: printGuide.operadora,
                        total_value: printGuide.valor,
                    } as any}
                />
            )}

            {/* Gaveta de Histórico e Auditoria F2 */}
            {historyGuideId && (
                <HistoryDrawer
                    open={Boolean(historyGuideId)}
                    onOpenChange={(open) => !open && setHistoryGuideId(null)}
                    entityType="tiss_guide"
                    entityId={historyGuideId}
                    title="Histórico da Guia TISS"
                />
            )}
                </>
            )}

            <Dialog open={isImportModalOpen} onOpenChange={setIsImportModalOpen}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Importar Guias TISS</DialogTitle>
                        <DialogDescription>
                            Importe lotes de guias a partir de arquivos XML ou planilhas Excel/CSV compatíveis com o padrão TISS 4.01.00 / 4.02.00.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="flex flex-col items-center justify-center border-2 border-dashed rounded-lg p-8 space-y-4">
                        <div className="p-3 bg-muted rounded-full">
                            <Upload className="w-6 h-6 text-muted-foreground" />
                        </div>
                        <div className="text-center space-y-1">
                            <h3 className="text-sm font-medium">Selecione o arquivo para importação</h3>
                            <p className="text-xs text-muted-foreground">
                                Formatos aceitos: .xml, .xlsx, .csv
                            </p>
                        </div>
                        <Input
                            type="file"
                            className="max-w-xs text-xs"
                            accept=".xml,.xlsx,.csv"
                            onChange={async (e) => {
                                const file = e.target.files?.[0]
                                if (!file) return

                                const formData = new FormData()
                                formData.append('file', file)

                                try {
                                    toast.info('Importando arquivo...')
                                    const res = await fetch('/api/tiss/import', {
                                        method: 'POST',
                                        body: formData
                                    })

                                    const data = await res.json()
                                    if (res.ok) {
                                        toast.success(data.message || 'Arquivo importado com sucesso')
                                        setIsImportModalOpen(false)
                                        fetchGuias()
                                    } else {
                                        const errText = typeof data.error === 'string' ? data.error : data.error?.message || data.message || 'Erro ao importar'
                                        toast.error(errText)
                                    }
                                } catch {
                                    toast.error('Erro ao importar arquivo')
                                }
                            }}
                        />
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}

// =============================================================================
// EXPORTAÇÃO CONDICIONAL POR FEATURE FLAG (Parte 1.1)
// =============================================================================

export default function TissPage() {
    const { isPremium } = useFaturamentoPremium()

    if (!isPremium) {
        return <LegacyTissPage />
    }

    return <PremiumTissPage />
}
