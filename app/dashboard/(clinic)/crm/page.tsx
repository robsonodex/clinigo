'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog'
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
    Send,
    Plus,
    Loader2,
    CheckCircle2,
    Pause,
    Mail,
    MessageSquare,
    Bell,
    Trash2,
    RefreshCw,
    RotateCcw,
    Edit3,
    Wifi,
    WifiOff,
    ExternalLink,
    TrendingUp,
    Search,
    CheckSquare,
} from 'lucide-react'
import { toast } from 'sonner'
import { useRole } from '@/lib/hooks/use-auth'

interface Campaign {
    id: string
    name: string
    type: string
    sector?: string
    content?: string
    subject?: string
    status: string
    target_all_patients?: boolean
    total_recipients: number
    sent_count: number
    opened_count: number
    error_count?: number
    scheduled_at: string | null
    created_at: string
}

interface WhatsAppSessionItem {
    sector: string
    status: string
    phone_number: string | null
    connected: boolean
}

type ConfirmAction =
    | { type: 'send'; campaign: Campaign }
    | { type: 'delete'; campaign: Campaign }
    | { type: 'reset'; campaign: Campaign }

const SECTOR_OPTIONS = [
    { value: 'financeiro', label: 'Financeiro' },
    { value: 'default', label: 'Principal' },
    { value: 'comercial', label: 'Comercial' },
    { value: 'recepcao', label: 'Recepção' },
    { value: 'clinico', label: 'Clínico' },
]

const EMPTY_CAMPAIGN_FORM = {
    name: '',
    type: 'WHATSAPP',
    content: '',
    subject: '',
    sector: 'financeiro',
    target_all_patients: true,
}

export default function CRMPage() {
    const router = useRouter()
    const { isClinicAdmin, isSuperAdmin, loading: roleLoading } = useRole()
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [campaigns, setCampaigns] = useState<Campaign[]>([])
    const [whatsappSessions, setWhatsappSessions] = useState<WhatsAppSessionItem[]>([])
    const [searchTerm, setSearchTerm] = useState('')

    const [showNewCampaign, setShowNewCampaign] = useState(false)
    const [showEditCampaign, setShowEditCampaign] = useState(false)
    const [editingCampaign, setEditingCampaign] = useState<Campaign | null>(null)
    const [saving, setSaving] = useState(false)
    const [campaignForm, setCampaignForm] = useState(EMPTY_CAMPAIGN_FORM)
    const [sendingCampaignId, setSendingCampaignId] = useState<string | null>(null)
    const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null)

    const getSectorStatus = (sectorName: string = 'financeiro') => {
        const s = whatsappSessions.find((item) => item.sector === sectorName)
        return {
            connected: s?.connected || false,
            status: s?.status || 'disconnected',
            phone: s?.phone_number || null,
        }
    }

    const fetchData = useCallback(async (silent = false) => {
        if (!isClinicAdmin && !isSuperAdmin) {
            setLoading(false)
            return
        }
        if (!silent) {
            setLoading(true)
        } else {
            setRefreshing(true)
        }
        try {
            const [campRes, waRes] = await Promise.all([
                fetch('/api/crm/campaigns'),
                fetch('/api/whatsapp/status?sector=all').catch(() => null),
            ])

            if (campRes.ok) {
                const data = await campRes.json()
                setCampaigns(data.campaigns || [])
            }

            if (waRes && waRes.ok) {
                const waData = await waRes.json()
                if (Array.isArray(waData.sessions)) {
                    setWhatsappSessions(
                        waData.sessions.map((s: any) => ({
                            sector: s.sector || 'default',
                            status: s.status || 'disconnected',
                            phone_number: s.phone_number || null,
                            connected: s.status === 'connected',
                        }))
                    )
                }
            }
        } catch (error) {
            console.error('Erro ao carregar dados do CRM:', error)
            if (!silent) toast.error('Erro ao carregar campanhas')
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }, [isClinicAdmin, isSuperAdmin])

    useEffect(() => {
        if (!roleLoading) {
            if (isClinicAdmin || isSuperAdmin) {
                fetchData()
            } else {
                setLoading(false)
                router.replace('/dashboard?error=unauthorized_role')
            }
        }
    }, [roleLoading, isClinicAdmin, isSuperAdmin, fetchData, router])

    useEffect(() => {
        const hasRunning = campaigns.some((c) => c.status === 'RUNNING')
        if (!hasRunning) return

        const interval = setInterval(() => {
            if (typeof document !== 'undefined' && document.hidden) return
            fetchData(true)
        }, 30000)

        return () => clearInterval(interval)
    }, [campaigns, fetchData])

    const handleCreateCampaign = async (andSend: boolean = false) => {
        if (!campaignForm.name.trim() || !campaignForm.content.trim()) {
            toast.error('Preencha nome e conteúdo da mensagem')
            return
        }

        setSaving(true)
        try {
            const res = await fetch('/api/crm/campaigns', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(campaignForm),
            })

            const data = await res.json()
            if (!res.ok) {
                toast.error(data.error || 'Erro ao criar campanha')
                return
            }

            toast.success('Campanha criada com sucesso')
            setShowNewCampaign(false)
            setCampaignForm(EMPTY_CAMPAIGN_FORM)
            fetchData(true)

            if (andSend && data.campaign) {
                requestSendCampaign(data.campaign)
            }
        } catch {
            toast.error('Erro ao salvar campanha')
        } finally {
            setSaving(false)
        }
    }

    const requestSendCampaign = (camp: Campaign) => {
        if (camp.type === 'WHATSAPP') {
            const sectorName = camp.sector || 'financeiro'
            const secStatus = getSectorStatus(sectorName)

            if (!secStatus.connected) {
                const secLabel = SECTOR_OPTIONS.find((o) => o.value === sectorName)?.label || sectorName
                toast.error(
                    `O WhatsApp do setor "${secLabel}" está desconectado. Conecte o WhatsApp em Menu > WhatsApp antes de disparar.`,
                    {
                        action: {
                            label: 'Conectar WhatsApp',
                            onClick: () => {
                                router.push('/dashboard/whatsapp')
                            },
                        },
                        duration: 8000,
                    }
                )
                return
            }
        }
        setConfirmAction({ type: 'send', campaign: camp })
    }

    const executeSendCampaign = async (camp: Campaign) => {
        setSendingCampaignId(camp.id)
        try {
            const res = await fetch('/api/crm/campaigns', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'send',
                    campaign_id: camp.id,
                }),
            })
            const data = await res.json()
            if (!res.ok) {
                toast.error(data.error || 'Erro ao disparar campanha')
                return
            }

            toast.success(data.message || `Disparo iniciado (${camp.total_recipients} destinatários)`)
            fetchData(true)
        } catch {
            toast.error('Erro ao conectar ao servidor para disparo')
        } finally {
            setSendingCampaignId(null)
        }
    }

    const handleOpenEditCampaign = (camp: Campaign) => {
        setEditingCampaign({ ...camp })
        setShowEditCampaign(true)
    }

    const handleSaveEditCampaign = async () => {
        if (!editingCampaign) return
        if (!editingCampaign.name.trim() || !(editingCampaign.content || '').trim()) {
            toast.error('Preencha nome e conteúdo da mensagem')
            return
        }

        setSaving(true)
        try {
            const res = await fetch('/api/crm/campaigns', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: editingCampaign.id,
                    name: editingCampaign.name,
                    content: editingCampaign.content,
                    subject: editingCampaign.subject,
                    sector: editingCampaign.sector,
                    target_all_patients: editingCampaign.target_all_patients,
                }),
            })
            const data = await res.json()
            if (!res.ok) {
                toast.error(data.error || 'Erro ao atualizar campanha')
                return
            }
            toast.success('Campanha atualizada com sucesso')
            setShowEditCampaign(false)
            setEditingCampaign(null)
            fetchData(true)
        } catch {
            toast.error('Erro ao conectar ao servidor para atualizar campanha')
        } finally {
            setSaving(false)
        }
    }

    const executeDeleteCampaign = async (camp: Campaign) => {
        try {
            const res = await fetch(`/api/crm/campaigns?id=${camp.id}`, {
                method: 'DELETE',
            })
            if (!res.ok) {
                const data = await res.json().catch(() => ({}))
                toast.error(data.error || 'Erro ao excluir campanha')
                return
            }

            toast.success('Campanha excluída com sucesso')
            fetchData(true)
        } catch {
            toast.error('Erro ao excluir campanha')
        }
    }

    const executeResetCampaign = async (camp: Campaign) => {
        try {
            const res = await fetch('/api/crm/campaigns', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'reset',
                    campaign_id: camp.id,
                }),
            })
            const data = await res.json()
            if (!res.ok) {
                toast.error(data.error || 'Erro ao redefinir campanha')
                return
            }

            toast.success('Campanha redefinida para rascunho')
            fetchData(true)
        } catch {
            toast.error('Erro ao conectar ao servidor para redefinir campanha')
        }
    }

    const handleConfirmModalAction = async () => {
        if (!confirmAction) return
        const action = confirmAction
        setConfirmAction(null)
        if (action.type === 'send') await executeSendCampaign(action.campaign)
        if (action.type === 'delete') await executeDeleteCampaign(action.campaign)
        if (action.type === 'reset') await executeResetCampaign(action.campaign)
    }

    const getCampaignTypeIcon = (type: string) => {
        switch (type) {
            case 'EMAIL':
                return <Mail className="h-4 w-4" />
            case 'WHATSAPP':
                return <MessageSquare className="h-4 w-4" />
            case 'PUSH':
                return <Bell className="h-4 w-4" />
            default:
                return <Send className="h-4 w-4" />
        }
    }

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'DRAFT':
                return <Badge variant="outline">Rascunho</Badge>
            case 'SCHEDULED':
                return <Badge className="bg-blue-600 text-white">Agendada</Badge>
            case 'RUNNING':
                return <Badge className="bg-amber-500 text-white">Em andamento</Badge>
            case 'COMPLETED':
                return <Badge className="bg-emerald-600 text-white">Concluída</Badge>
            case 'FAILED':
                return <Badge variant="destructive">Com falha</Badge>
            case 'CANCELLED':
                return <Badge variant="destructive">Cancelada</Badge>
            default:
                return <Badge variant="outline">{status}</Badge>
        }
    }

    const queryLower = searchTerm.trim().toLowerCase()
    const filteredCampaigns = queryLower
        ? campaigns.filter((c) => c.name.toLowerCase().includes(queryLower))
        : campaigns

    const completedCampaignsCount = campaigns.filter((c) => c.status === 'COMPLETED').length
    const totalMessagesSent = campaigns.reduce((sum, c) => sum + (c.sent_count || 0), 0)
    const connectedWhatsAppCount = whatsappSessions.filter((s) => s.connected).length

    return (
        <div className="container mx-auto py-6 px-4 space-y-6 max-w-7xl">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">Campanhas e Relacionamento</h1>
                    <p className="text-sm text-muted-foreground mt-0.5">
                        Envio cadenciado de campanhas por WhatsApp e e-mail para os pacientes da clínica
                    </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    <div className="relative">
                        <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                        <Input
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Buscar campanhas..."
                            className="pl-9 h-9 w-48 sm:w-56 text-sm"
                        />
                    </div>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => fetchData(true)}
                        disabled={refreshing}
                        className="h-9 rounded-md gap-1.5"
                    >
                        <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
                        Atualizar
                    </Button>
                    <Button asChild variant="outline" size="sm" className="h-9 rounded-md gap-1.5">
                        <Link href="/dashboard/tarefas">
                            <CheckSquare className="h-4 w-4" />
                            Tarefas
                        </Link>
                    </Button>
                    <Button asChild size="sm" className="h-9 rounded-md gap-1.5 bg-[#155E4B] hover:bg-[#114A3B] text-white">
                        <Link href="/dashboard/crm/pipeline">
                            <TrendingUp className="h-4 w-4" />
                            Pipeline Kanban
                        </Link>
                    </Button>
                </div>
            </div>

            {loading || roleLoading ? (
                <div className="flex items-center justify-center h-64">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
            ) : !isClinicAdmin && !isSuperAdmin ? null : (
                <>
                    {/* KPI Summary Bar */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        <Card className="border-border">
                            <CardContent className="p-4 flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-medium text-muted-foreground">Total de Campanhas</p>
                                    <p className="text-xl font-bold text-foreground mt-0.5 tabular-nums">{campaigns.length}</p>
                                </div>
                                <div className="p-2 rounded-md bg-muted text-foreground">
                                    <Send className="h-4 w-4" />
                                </div>
                            </CardContent>
                        </Card>
                        <Card className="border-border">
                            <CardContent className="p-4 flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-medium text-muted-foreground">Concluídas</p>
                                    <p className="text-xl font-bold text-foreground mt-0.5 tabular-nums">{completedCampaignsCount}</p>
                                </div>
                                <div className="p-2 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400">
                                    <CheckCircle2 className="h-4 w-4" />
                                </div>
                            </CardContent>
                        </Card>
                        <Card className="border-border">
                            <CardContent className="p-4 flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-medium text-muted-foreground">Mensagens Enviadas</p>
                                    <p className="text-xl font-bold text-foreground mt-0.5 tabular-nums">{totalMessagesSent}</p>
                                </div>
                                <div className="p-2 rounded-md bg-muted text-foreground">
                                    <MessageSquare className="h-4 w-4" />
                                </div>
                            </CardContent>
                        </Card>
                        <Card className="border-border">
                            <CardContent className="p-4 flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-medium text-muted-foreground">WhatsApp Conectado</p>
                                    <p className="text-xl font-bold text-foreground mt-0.5 tabular-nums">
                                        {connectedWhatsAppCount}{' '}
                                        <span className="text-xs font-normal text-muted-foreground">setor(es)</span>
                                    </p>
                                </div>
                                <div
                                    className={`p-2 rounded-md ${
                                        connectedWhatsAppCount > 0
                                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400'
                                            : 'bg-muted text-muted-foreground'
                                    }`}
                                >
                                    {connectedWhatsAppCount > 0 ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Campaigns Section */}
                    <div className="space-y-4">
                        <div className="flex justify-between items-center gap-3 flex-wrap">
                            <p className="text-sm text-muted-foreground">
                                {filteredCampaigns.length}{' '}
                                {filteredCampaigns.length === 1 ? 'campanha cadastrada' : 'campanhas cadastradas'}
                            </p>
                            <Dialog open={showNewCampaign} onOpenChange={setShowNewCampaign}>
                                <DialogTrigger asChild>
                                    <Button size="sm" className="h-9 rounded-md gap-1.5 bg-[#155E4B] hover:bg-[#114A3B] text-white">
                                        <Plus className="h-4 w-4" />
                                        Nova Campanha
                                    </Button>
                                </DialogTrigger>
                                <DialogContent className="sm:max-w-xl max-h-[85vh] p-0 gap-0 flex flex-col overflow-hidden">
                                    <DialogHeader className="px-5 pt-5 pb-3 border-b shrink-0">
                                        <DialogTitle>Nova Campanha</DialogTitle>
                                        <DialogDescription>
                                            Crie uma campanha de comunicação para os pacientes da clínica
                                        </DialogDescription>
                                    </DialogHeader>
                                    <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div className="space-y-1.5">
                                                <Label className="text-xs font-medium">Nome *</Label>
                                                <Input
                                                    value={campaignForm.name}
                                                    onChange={(e) => setCampaignForm((f) => ({ ...f, name: e.target.value }))}
                                                    placeholder="Ex: Campanha de Retorno"
                                                    className="h-9"
                                                />
                                            </div>
                                            <div className="space-y-1.5">
                                                <Label className="text-xs font-medium">Canal</Label>
                                                <Select
                                                    value={campaignForm.type}
                                                    onValueChange={(v) => setCampaignForm((f) => ({ ...f, type: v }))}
                                                >
                                                    <SelectTrigger className="h-9">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="WHATSAPP">WhatsApp</SelectItem>
                                                        <SelectItem value="EMAIL">E-mail</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        </div>
                                        {campaignForm.type === 'EMAIL' && (
                                            <div className="space-y-1.5">
                                                <Label className="text-xs font-medium">Assunto</Label>
                                                <Input
                                                    value={campaignForm.subject}
                                                    onChange={(e) => setCampaignForm((f) => ({ ...f, subject: e.target.value }))}
                                                    placeholder="Assunto do e-mail"
                                                    className="h-9"
                                                />
                                            </div>
                                        )}
                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-medium">Mensagem *</Label>
                                            <Textarea
                                                value={campaignForm.content}
                                                onChange={(e) => setCampaignForm((f) => ({ ...f, content: e.target.value }))}
                                                placeholder="Olá {{patient_name}}..."
                                                rows={3}
                                            />
                                            <p className="text-[11px] text-muted-foreground">
                                                Variáveis: {'{{patient_name}}'}, {'{{clinic_name}}'}, {'{{doctor_name}}'}
                                            </p>
                                        </div>
                                        <div className="flex items-center justify-between py-1">
                                            <Label className="text-xs font-medium">Enviar para todos os pacientes ativos</Label>
                                            <Switch
                                                checked={campaignForm.target_all_patients}
                                                onCheckedChange={(v) => setCampaignForm((f) => ({ ...f, target_all_patients: v }))}
                                            />
                                        </div>
                                        {campaignForm.type === 'WHATSAPP' && (
                                            <div className="space-y-1.5">
                                                <Label className="text-xs font-medium">WhatsApp de Envio (Setor)</Label>
                                                <Select
                                                    value={campaignForm.sector}
                                                    onValueChange={(v) => setCampaignForm((f) => ({ ...f, sector: v }))}
                                                >
                                                    <SelectTrigger className="h-9">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {SECTOR_OPTIONS.map((opt) => {
                                                            const status = getSectorStatus(opt.value)
                                                            return (
                                                                <SelectItem key={opt.value} value={opt.value}>
                                                                    {opt.label} ({status.connected ? 'Conectado' : 'Desconectado'})
                                                                </SelectItem>
                                                            )
                                                        })}
                                                    </SelectContent>
                                                </Select>
                                                {!getSectorStatus(campaignForm.sector).connected && (
                                                    <div className="flex items-center justify-between p-2.5 rounded-md border border-amber-200 bg-amber-50 text-amber-900 text-xs">
                                                        <span>O setor selecionado está desconectado. Conecte antes de disparar.</span>
                                                        <Link
                                                            href="/dashboard/whatsapp"
                                                            className="text-[#155E4B] underline font-medium ml-2 shrink-0"
                                                        >
                                                            Conectar WhatsApp
                                                        </Link>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                    <DialogFooter className="px-5 py-3 border-t bg-muted/20 shrink-0 flex flex-row justify-end gap-2 flex-wrap">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setShowNewCampaign(false)}
                                            disabled={saving}
                                            className="h-9 rounded-md"
                                        >
                                            Cancelar
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => handleCreateCampaign(false)}
                                            disabled={saving}
                                            className="h-9 rounded-md gap-1.5"
                                        >
                                            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                                            Salvar Rascunho
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={() => handleCreateCampaign(true)}
                                            disabled={saving}
                                            className="h-9 rounded-md gap-1.5 bg-[#155E4B] hover:bg-[#114A3B] text-white"
                                        >
                                            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                            Salvar e Disparar
                                        </Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>

                            {/* Edit Campaign Dialog */}
                            <Dialog open={showEditCampaign} onOpenChange={setShowEditCampaign}>
                                <DialogContent className="sm:max-w-xl max-h-[85vh] p-0 gap-0 flex flex-col overflow-hidden">
                                    <DialogHeader className="px-5 pt-5 pb-3 border-b shrink-0">
                                        <DialogTitle>Editar Campanha</DialogTitle>
                                        <DialogDescription>
                                            Altere as configurações, setor de envio ou mensagem da campanha
                                        </DialogDescription>
                                    </DialogHeader>
                                    {editingCampaign && (
                                        <>
                                            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
                                                <div className="space-y-1.5">
                                                    <Label className="text-xs font-medium">Nome *</Label>
                                                    <Input
                                                        value={editingCampaign.name}
                                                        onChange={(e) =>
                                                            setEditingCampaign((c) => (c ? { ...c, name: e.target.value } : null))
                                                        }
                                                        placeholder="Nome da campanha"
                                                        className="h-9"
                                                    />
                                                </div>
                                                {editingCampaign.type === 'EMAIL' && (
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-medium">Assunto</Label>
                                                        <Input
                                                            value={editingCampaign.subject || ''}
                                                            onChange={(e) =>
                                                                setEditingCampaign((c) => (c ? { ...c, subject: e.target.value } : null))
                                                            }
                                                            placeholder="Assunto do e-mail"
                                                            className="h-9"
                                                        />
                                                    </div>
                                                )}
                                                <div className="space-y-1.5">
                                                    <Label className="text-xs font-medium">Mensagem *</Label>
                                                    <Textarea
                                                        value={editingCampaign.content || ''}
                                                        onChange={(e) =>
                                                            setEditingCampaign((c) => (c ? { ...c, content: e.target.value } : null))
                                                        }
                                                        rows={3}
                                                    />
                                                    <p className="text-[11px] text-muted-foreground">
                                                        Variáveis: {'{{patient_name}}'}, {'{{clinic_name}}'}, {'{{doctor_name}}'}
                                                    </p>
                                                </div>
                                                <div className="flex items-center justify-between py-1">
                                                    <Label className="text-xs font-medium">Enviar para todos os pacientes ativos</Label>
                                                    <Switch
                                                        checked={editingCampaign.target_all_patients ?? true}
                                                        onCheckedChange={(v) =>
                                                            setEditingCampaign((c) => (c ? { ...c, target_all_patients: v } : null))
                                                        }
                                                    />
                                                </div>
                                                {editingCampaign.type === 'WHATSAPP' && (
                                                    <div className="space-y-1.5">
                                                        <Label className="text-xs font-medium">WhatsApp de Envio (Setor)</Label>
                                                        <Select
                                                            value={editingCampaign.sector || 'financeiro'}
                                                            onValueChange={(v) =>
                                                                setEditingCampaign((c) => (c ? { ...c, sector: v } : null))
                                                            }
                                                        >
                                                            <SelectTrigger className="h-9">
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                {SECTOR_OPTIONS.map((opt) => {
                                                                    const status = getSectorStatus(opt.value)
                                                                    return (
                                                                        <SelectItem key={opt.value} value={opt.value}>
                                                                            {opt.label} ({status.connected ? 'Conectado' : 'Desconectado'})
                                                                        </SelectItem>
                                                                    )
                                                                })}
                                                            </SelectContent>
                                                        </Select>
                                                        {!getSectorStatus(editingCampaign.sector || 'financeiro').connected && (
                                                            <div className="flex items-center justify-between p-2.5 rounded-md border border-amber-200 bg-amber-50 text-amber-900 text-xs">
                                                                <span>O setor selecionado está desconectado. Conecte antes de disparar.</span>
                                                                <Link
                                                                    href="/dashboard/whatsapp"
                                                                    className="text-[#155E4B] underline font-medium ml-2 shrink-0"
                                                                >
                                                                    Conectar WhatsApp
                                                                </Link>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                            <DialogFooter className="px-5 py-3 border-t bg-muted/20 shrink-0 flex flex-row justify-end gap-2">
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => setShowEditCampaign(false)}
                                                    disabled={saving}
                                                    className="h-9 rounded-md"
                                                >
                                                    Cancelar
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    onClick={handleSaveEditCampaign}
                                                    disabled={saving}
                                                    className="h-9 rounded-md gap-1.5"
                                                >
                                                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                                                    Salvar Alterações
                                                </Button>
                                            </DialogFooter>
                                        </>
                                    )}
                                </DialogContent>
                            </Dialog>
                        </div>

                        {filteredCampaigns.length === 0 ? (
                            <Card>
                                <CardContent className="flex flex-col items-center justify-center py-12">
                                    <Send className="h-10 w-10 text-muted-foreground mb-3" />
                                    <h3 className="font-medium text-foreground">Nenhuma campanha encontrada</h3>
                                    <p className="text-muted-foreground text-sm mt-1">
                                        Crie sua primeira campanha para engajar os pacientes da clínica
                                    </p>
                                </CardContent>
                            </Card>
                        ) : (
                            <div className="grid gap-3">
                                {filteredCampaigns.map((camp) => (
                                    <Card key={camp.id} className="border-border">
                                        <CardContent className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 py-4">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="p-2 bg-muted text-foreground rounded-md shrink-0">
                                                    {getCampaignTypeIcon(camp.type)}
                                                </div>
                                                <div className="min-w-0">
                                                    <h3 className="font-medium text-foreground truncate">{camp.name}</h3>
                                                    <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground mt-0.5">
                                                        <span>{camp.total_recipients} destinatários</span>
                                                        {camp.type === 'WHATSAPP' && (
                                                            <>
                                                                <span>•</span>
                                                                <span>
                                                                    Setor:{' '}
                                                                    {SECTOR_OPTIONS.find((o) => o.value === (camp.sector || 'financeiro'))
                                                                        ?.label ||
                                                                        camp.sector ||
                                                                        'Financeiro'}
                                                                </span>
                                                                {getSectorStatus(camp.sector || 'financeiro').connected ? (
                                                                    <Badge
                                                                        variant="outline"
                                                                        className="text-emerald-700 border-emerald-200 bg-emerald-50 text-[11px] gap-1 py-0 px-1.5 h-5"
                                                                    >
                                                                        <Wifi className="h-2.5 w-2.5" /> WhatsApp Online
                                                                    </Badge>
                                                                ) : (
                                                                    <Badge
                                                                        variant="outline"
                                                                        className="text-amber-700 border-amber-200 bg-amber-50 text-[11px] gap-1 py-0 px-1.5 h-5"
                                                                    >
                                                                        <WifiOff className="h-2.5 w-2.5" /> WhatsApp Desconectado
                                                                    </Badge>
                                                                )}
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end flex-wrap">
                                                <div className="text-right text-xs mr-1">
                                                    <p className="font-medium text-foreground">
                                                        {camp.sent_count} enviados de {camp.total_recipients}
                                                    </p>
                                                    {camp.type === 'EMAIL' ? (
                                                        <p className="text-muted-foreground">{camp.opened_count} abertos</p>
                                                    ) : (camp.error_count ?? 0) > 0 ? (
                                                        <p className="text-red-600 font-medium">{camp.error_count} falha(s)</p>
                                                    ) : null}
                                                </div>
                                                {getStatusBadge(camp.status)}
                                                {camp.type === 'WHATSAPP' && camp.status !== 'COMPLETED' && (
                                                    <Button
                                                        size="sm"
                                                        className="bg-[#155E4B] hover:bg-[#114A3B] h-9 rounded-md gap-1.5 text-white"
                                                        onClick={() => requestSendCampaign(camp)}
                                                        disabled={sendingCampaignId === camp.id || camp.status === 'RUNNING'}
                                                    >
                                                        {sendingCampaignId === camp.id ? (
                                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                        ) : (
                                                            <Send className="h-3.5 w-3.5" />
                                                        )}
                                                        {camp.status === 'RUNNING'
                                                            ? 'Enviando...'
                                                            : sendingCampaignId === camp.id
                                                                ? 'Iniciando...'
                                                                : camp.status === 'FAILED'
                                                                    ? 'Tentar novamente'
                                                                    : 'Disparar WhatsApp'}
                                                    </Button>
                                                )}
                                                {camp.status === 'FAILED' && (
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className="text-emerald-700 border-emerald-200 hover:bg-emerald-50 h-9 rounded-md gap-1.5"
                                                        onClick={() => setConfirmAction({ type: 'reset', campaign: camp })}
                                                        title="Redefinir para rascunho e zerar falhas"
                                                    >
                                                        <RotateCcw className="h-3.5 w-3.5" />
                                                        Redefinir
                                                    </Button>
                                                )}
                                                {(camp.status === 'DRAFT' || camp.status === 'FAILED') && (
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className="h-9 rounded-md gap-1.5"
                                                        onClick={() => handleOpenEditCampaign(camp)}
                                                        title="Editar campanha"
                                                    >
                                                        <Edit3 className="h-3.5 w-3.5" />
                                                        Editar
                                                    </Button>
                                                )}
                                                {camp.status === 'RUNNING' && (
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className="text-amber-700 border-amber-200 hover:bg-amber-50 h-9 rounded-md gap-1.5"
                                                        onClick={() => setConfirmAction({ type: 'reset', campaign: camp })}
                                                        title="Interromper envio"
                                                    >
                                                        <Pause className="h-3.5 w-3.5" />
                                                        Interromper
                                                    </Button>
                                                )}
                                                {camp.type === 'WHATSAPP' && !getSectorStatus(camp.sector || 'financeiro').connected && (
                                                    <Button variant="outline" size="sm" asChild className="h-9 rounded-md gap-1.5">
                                                        <Link href="/dashboard/whatsapp">
                                                            <ExternalLink className="h-3.5 w-3.5" />
                                                            Conectar
                                                        </Link>
                                                    </Button>
                                                )}
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="text-red-600 border-red-200 hover:bg-red-50 h-9 w-9 p-0 rounded-md"
                                                    onClick={() => setConfirmAction({ type: 'delete', campaign: camp })}
                                                    title="Excluir campanha"
                                                    aria-label="Excluir campanha"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                            </div>
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>
                        )}
                    </div>
                </>
            )}

            <AlertDialog open={Boolean(confirmAction)} onOpenChange={(open) => !open && setConfirmAction(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {confirmAction?.type === 'send' && 'Confirmar disparo de campanha'}
                            {confirmAction?.type === 'delete' && 'Excluir campanha'}
                            {confirmAction?.type === 'reset' && 'Redefinir campanha para rascunho'}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {confirmAction?.type === 'send' &&
                                `Deseja disparar a campanha "${confirmAction.campaign.name}" para ${confirmAction.campaign.total_recipients} destinatário(s) via WhatsApp? O envio será realizado de forma segura e cadenciada.`}
                            {confirmAction?.type === 'delete' &&
                                `Tem certeza que deseja excluir a campanha "${confirmAction.campaign.name}"? Esta ação não pode ser desfeita.`}
                            {confirmAction?.type === 'reset' &&
                                `Deseja interromper ou redefinir a campanha "${confirmAction.campaign.name}" para rascunho? Você poderá dispará-la novamente depois.`}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleConfirmModalAction}
                            className={
                                confirmAction?.type === 'delete'
                                    ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                                    : 'bg-[#155E4B] hover:bg-[#114A3B] text-white'
                            }
                        >
                            {confirmAction?.type === 'send' && 'Disparar'}
                            {confirmAction?.type === 'delete' && 'Excluir'}
                            {confirmAction?.type === 'reset' && 'Confirmar'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
