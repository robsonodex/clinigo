'use client'

import { useState, useEffect, useCallback } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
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
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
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
import {
    Tablet,
    Plus,
    RefreshCw,
    Copy,
    Check,
    Trash2,
    RotateCcw,
    Edit2,
    ShieldCheck,
    AlertCircle,
    Loader2,
    Clock,
    MonitorSmartphone,
    Building2,
    KeyRound,
    Search,
    Laptop,
    Smartphone,
    ShieldAlert,
    BellRing,
    QrCode,
    Timer,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { toast } from 'sonner'
import { formatDistanceToNow, format } from 'date-fns'
import { ptBR } from 'date-fns/locale'

interface KioskDevice {
    id: string
    room_label: string
    status: 'active' | 'revoked'
    last_seen_at: string | null
    created_at: string
    token_masked: string
    token_last4: string
}

interface StaffDevice {
    id: string
    device_label: string
    room_label: string
    status: 'pending_activation' | 'active' | 'revoked'
    assigned_user_id: string | null
    assigned_user_name: string
    assigned_user_role: string
    device_platform: 'desktop' | 'mobile' | 'tablet' | string
    user_agent_label: string | null
    activation_expires_at: string | null
    activation_expired: boolean
    activated_at: string | null
    emergency_bypass_until: string | null
    last_seen_at: string | null
    created_at: string
    token_last4: string
}

interface StaffUserOption {
    id: string
    full_name: string
    role: string
}

interface ClinicDevicePolicy {
    require_authorized_device_for_checkin: boolean
    require_authorized_device_for_start: boolean
    patient_arrival_alerts_enabled: boolean
}

type ConfirmDeviceTarget = {
    id: string
    label: string
    scope: 'kiosk' | 'staff_device'
    status: string
    emergency_bypass_until?: string | null
}

const ROLE_LABELS: Record<string, string> = {
    DOCTOR: 'Profissional',
    CLINIC_ADMIN: 'Administrador',
    RECEPTIONIST: 'Recepção',
    NURSE: 'Enfermagem',
    STAFF: 'Equipe',
}

export default function DevicesSettingsPage() {
    const [activeTab, setActiveTab] = useState<'staff' | 'kiosk'>('staff')
    const [kioskDevices, setKioskDevices] = useState<KioskDevice[]>([])
    const [staffDevices, setStaffDevices] = useState<StaffDevice[]>([])
    const [staffUsers, setStaffUsers] = useState<StaffUserOption[]>([])
    const [policy, setPolicy] = useState<ClinicDevicePolicy>({
        require_authorized_device_for_checkin: false,
        require_authorized_device_for_start: false,
        patient_arrival_alerts_enabled: true,
    })
    const [savingPolicyKey, setSavingPolicyKey] = useState<string | null>(null)

    const [searchStaff, setSearchStaff] = useState('')
    const [searchKiosk, setSearchKiosk] = useState('')
    const [loading, setLoading] = useState(true)
    const [isRefreshing, setIsRefreshing] = useState(false)

    // Modal: Criar Terminal de Sala (Quiosque)
    const [openCreateKioskModal, setOpenCreateKioskModal] = useState(false)
    const [newRoomLabel, setNewRoomLabel] = useState('')
    const [isCreatingKiosk, setIsCreatingKiosk] = useState(false)

    // Modal: Autorizar Aparelho da Equipe
    const [openCreateStaffModal, setOpenCreateStaffModal] = useState(false)
    const [newStaffUserId, setNewStaffUserId] = useState('')
    const [newStaffDeviceLabel, setNewStaffDeviceLabel] = useState('')
    const [newStaffPlatform, setNewStaffPlatform] = useState<'desktop' | 'mobile' | 'tablet'>('desktop')
    const [isCreatingStaff, setIsCreatingStaff] = useState(false)

    // Modal: Exibição de Código Quiosque
    const [openTokenModal, setOpenTokenModal] = useState(false)
    const [generatedTokenData, setGeneratedTokenData] = useState<{
        room_label: string
        token: string
    } | null>(null)
    const [hasCopiedToken, setHasCopiedToken] = useState(false)

    // Modal: Exibição de Link / QR Code de Ativação Única (Aparelho da Equipe)
    const [openActivationModal, setOpenActivationModal] = useState(false)
    const [generatedActivation, setGeneratedActivation] = useState<{
        device_label: string
        assigned_user_name: string
        activation_url: string
        expires_at: string
    } | null>(null)
    const [hasCopiedLink, setHasCopiedLink] = useState(false)

    // Modal: Renomear Dispositivo (Kiosk ou Staff)
    const [editingDevice, setEditingDevice] = useState<ConfirmDeviceTarget | null>(null)
    const [editLabel, setEditLabel] = useState('')
    const [isEditing, setIsEditing] = useState(false)

    // Confirmações
    const [deviceToRevoke, setDeviceToRevoke] = useState<ConfirmDeviceTarget | null>(null)
    const [deviceToRegenerate, setDeviceToRegenerate] = useState<ConfirmDeviceTarget | null>(null)
    const [deviceToDelete, setDeviceToDelete] = useState<ConfirmDeviceTarget | null>(null)
    const [deviceToBypass, setDeviceToBypass] = useState<ConfirmDeviceTarget | null>(null)
    const [isProcessingAction, setIsProcessingAction] = useState(false)

    // Gestão de PIN da Recepção
    const [receptionPins, setReceptionPins] = useState<{ id: string; label: string; status: string; created_at: string }[]>([])
    const [openPinModal, setOpenPinModal] = useState(false)
    const [newPinValue, setNewPinValue] = useState('')
    const [newPinLabel, setNewPinLabel] = useState('Recepção Principal')
    const [isSavingPin, setIsSavingPin] = useState(false)

    const fetchReceptionPins = useCallback(async () => {
        try {
            const res = await fetch('/api/reception/pins')
            if (res.ok) {
                const data = await res.json()
                setReceptionPins(data.pins || [])
            }
        } catch (err) {
            console.error('[Pins] Erro ao carregar PINs:', err)
        }
    }, [])

    const fetchDevices = useCallback(async (manual = false) => {
        try {
            setIsRefreshing(true)
            const res = await fetch('/api/clinic-devices', { cache: 'no-store' })
            if (res.ok) {
                const data = await res.json()
                setKioskDevices(data.devices || [])
                setStaffDevices(data.staff_devices || [])
                setStaffUsers(data.staff_users || [])
                if (data.policy) {
                    setPolicy(data.policy)
                }
                if (manual) toast.success('Lista de dispositivos atualizada.')
            } else {
                toast.error('Não foi possível carregar os dispositivos da clínica.')
            }
        } catch (err) {
            console.error('[Devices Page] Erro:', err)
            toast.error('Erro de conexão ao carregar dispositivos.')
        } finally {
            setLoading(false)
            setIsRefreshing(false)
        }
    }, [])

    useEffect(() => {
        fetchDevices()
        fetchReceptionPins()
    }, [fetchDevices, fetchReceptionPins])

    const handleTogglePolicy = async (key: keyof ClinicDevicePolicy, nextVal: boolean) => {
        const previous = policy
        setPolicy((prev) => ({ ...prev, [key]: nextVal }))
        setSavingPolicyKey(key)
        try {
            const res = await fetch('/api/clinic-devices/settings', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ [key]: nextVal }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok || !data.success) {
                setPolicy(previous)
                toast.error(data.error || 'Erro ao atualizar configuração.')
                return
            }
            if (data.policy) setPolicy(data.policy)
            toast.success('Configuração salva com sucesso.')
        } catch {
            setPolicy(previous)
            toast.error('Falha de conexão ao salvar configuração.')
        } finally {
            setSavingPolicyKey(null)
        }
    }

    const handleCreateStaffDevice = async (e: React.FormEvent) => {
        e.preventDefault()
        const trimmedLabel = newStaffDeviceLabel.trim()
        if (!newStaffUserId) {
            toast.error('Selecione o profissional responsável pelo aparelho.')
            return
        }
        if (trimmedLabel.length < 2) {
            toast.error('Informe a identificação do aparelho (ex.: Celular Dra. Ana).')
            return
        }

        try {
            setIsCreatingStaff(true)
            const res = await fetch('/api/clinic-devices', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    device_scope: 'staff_device',
                    assigned_user_id: newStaffUserId,
                    device_label: trimmedLabel,
                    device_platform: newStaffPlatform,
                }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok || !data.success) {
                toast.error(data.error || 'Erro ao criar autorização de aparelho.')
                return
            }

            setOpenCreateStaffModal(false)
            setNewStaffDeviceLabel('')
            setNewStaffUserId('')
            setGeneratedActivation({
                device_label: data.device.device_label,
                assigned_user_name: data.device.assigned_user_name,
                activation_url: data.activation_url,
                expires_at: data.activation_expires_at,
            })
            setHasCopiedLink(false)
            setOpenActivationModal(true)
            fetchDevices()
            toast.success('Convite de autorização criado. Compartilhe o QR Code ou link.')
        } catch {
            toast.error('Erro ao conectar ao servidor.')
        } finally {
            setIsCreatingStaff(false)
        }
    }

    const handleCreateKioskDevice = async (e: React.FormEvent) => {
        e.preventDefault()
        const trimmed = newRoomLabel.trim()
        if (!trimmed || trimmed.length < 2) {
            toast.error('Informe a identificação da sala (ex.: Sala 1, Recepção).')
            return
        }

        try {
            setIsCreatingKiosk(true)
            const res = await fetch('/api/clinic-devices', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ room_label: trimmed, device_scope: 'kiosk' }),
            })

            const data = await res.json()
            if (!res.ok || !data.success) {
                toast.error(data.error || 'Erro ao cadastrar dispositivo.')
                return
            }

            setOpenCreateKioskModal(false)
            setNewRoomLabel('')
            setGeneratedTokenData({
                room_label: data.device.room_label,
                token: data.device.device_token,
            })
            setHasCopiedToken(false)
            setOpenTokenModal(true)
            fetchDevices()
            toast.success('Terminal cadastrado. Copie o código de pareamento.')
        } catch {
            toast.error('Erro ao conectar ao servidor.')
        } finally {
            setIsCreatingKiosk(false)
        }
    }

    const handleSaveNewPin = async (e: React.FormEvent) => {
        e.preventDefault()
        const cleanPin = newPinValue.trim()
        if (!cleanPin || cleanPin.length < 4 || !/^\d+$/.test(cleanPin)) {
            toast.error('O PIN deve conter entre 4 e 8 dígitos numéricos.')
            return
        }

        try {
            setIsSavingPin(true)
            const res = await fetch('/api/reception/pins', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    pin: cleanPin,
                    label: newPinLabel.trim() || 'Recepção',
                }),
            })

            const data = await res.json()
            if (!res.ok || !data.success) {
                toast.error(data.error || 'Erro ao cadastrar PIN.')
                return
            }

            toast.success('Novo PIN da recepção configurado com sucesso.')
            setOpenPinModal(false)
            setNewPinValue('')
            fetchReceptionPins()
        } catch {
            toast.error('Erro de conexão ao salvar PIN.')
        } finally {
            setIsSavingPin(false)
        }
    }

    const handleCopyText = async (text: string, mode: 'token' | 'link') => {
        try {
            await navigator.clipboard.writeText(text)
            if (mode === 'token') {
                setHasCopiedToken(true)
                setTimeout(() => setHasCopiedToken(false), 2500)
            } else {
                setHasCopiedLink(true)
                setTimeout(() => setHasCopiedLink(false), 2500)
            }
            toast.success(mode === 'token' ? 'Código copiado.' : 'Link de autorização copiado.')
        } catch {
            toast.error('Não foi possível copiar automaticamente. Selecione o texto no campo.')
        }
    }

    const handleSaveEdit = async () => {
        if (!editingDevice) return
        const trimmed = editLabel.trim()
        if (!trimmed || trimmed.length < 2) {
            toast.error('Identificação inválida.')
            return
        }

        try {
            setIsEditing(true)
            const res = await fetch(`/api/clinic-devices/${editingDevice.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ room_label: trimmed, device_label: trimmed }),
            })

            const data = await res.json()
            if (res.ok && data.success) {
                toast.success('Identificação atualizada com sucesso.')
                setEditingDevice(null)
                fetchDevices()
            } else {
                toast.error(data.error || 'Erro ao renomear dispositivo.')
            }
        } catch {
            toast.error('Erro ao salvar alteração.')
        } finally {
            setIsEditing(false)
        }
    }

    const handleToggleStatus = async (target: ConfirmDeviceTarget) => {
        const nextStatus = target.status === 'active' ? 'revoked' : 'active'
        try {
            setIsProcessingAction(true)
            const res = await fetch(`/api/clinic-devices/${target.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: nextStatus }),
            })

            if (res.ok) {
                toast.success(nextStatus === 'active' ? 'Dispositivo reativado.' : 'Acesso do dispositivo revogado.')
                setDeviceToRevoke(null)
                fetchDevices()
            } else {
                toast.error('Erro ao alterar status do dispositivo.')
            }
        } catch {
            toast.error('Falha na comunicação com o servidor.')
        } finally {
            setIsProcessingAction(false)
        }
    }

    const handleRegenerate = async (target: ConfirmDeviceTarget) => {
        try {
            setIsProcessingAction(true)
            const res = await fetch(`/api/clinic-devices/${target.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'regenerate' }),
            })

            const data = await res.json()
            if (res.ok && data.success) {
                setDeviceToRegenerate(null)
                if (target.scope === 'staff_device' && data.activation_url) {
                    const matched = staffDevices.find((d) => d.id === target.id)
                    setGeneratedActivation({
                        device_label: data.device?.device_label || target.label,
                        assigned_user_name: matched?.assigned_user_name || 'Profissional',
                        activation_url: data.activation_url,
                        expires_at: data.activation_expires_at,
                    })
                    setHasCopiedLink(false)
                    setOpenActivationModal(true)
                } else if (data.device?.device_token) {
                    setGeneratedTokenData({
                        room_label: data.device.room_label,
                        token: data.device.device_token,
                    })
                    setHasCopiedToken(false)
                    setOpenTokenModal(true)
                }
                fetchDevices()
                toast.success(data.message || 'Novo pareamento gerado com sucesso.')
            } else {
                toast.error(data.error || 'Erro ao regenerar credencial.')
            }
        } catch {
            toast.error('Falha ao regenerar credencial.')
        } finally {
            setIsProcessingAction(false)
        }
    }

    const handleToggleEmergencyBypass = async (target: ConfirmDeviceTarget) => {
        const isClearing = Boolean(target.emergency_bypass_until)
        try {
            setIsProcessingAction(true)
            const res = await fetch(`/api/clinic-devices/${target.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: isClearing ? 'clear_emergency_bypass' : 'emergency_bypass',
                    hours: 24,
                }),
            })
            const data = await res.json()
            if (res.ok && data.success) {
                toast.success(data.message || 'Contingência atualizada.')
                setDeviceToBypass(null)
                fetchDevices()
            } else {
                toast.error(data.error || 'Erro ao atualizar contingência.')
            }
        } catch {
            toast.error('Falha de conexão.')
        } finally {
            setIsProcessingAction(false)
        }
    }

    const handleDeleteDevice = async (target: ConfirmDeviceTarget) => {
        try {
            setIsProcessingAction(true)
            const res = await fetch(`/api/clinic-devices/${target.id}`, {
                method: 'DELETE',
            })

            if (res.ok) {
                toast.success('Dispositivo removido com sucesso.')
                setDeviceToDelete(null)
                fetchDevices()
            } else {
                toast.error('Erro ao excluir dispositivo.')
            }
        } catch {
            toast.error('Falha ao excluir dispositivo.')
        } finally {
            setIsProcessingAction(false)
        }
    }

    const filteredStaffDevices = staffDevices.filter((dev) => {
        if (!searchStaff.trim()) return true
        const term = searchStaff.toLowerCase()
        return (
            dev.device_label.toLowerCase().includes(term) ||
            dev.assigned_user_name.toLowerCase().includes(term) ||
            (dev.user_agent_label || '').toLowerCase().includes(term)
        )
    })

    const filteredKioskDevices = kioskDevices.filter((device) => {
        if (!searchKiosk.trim()) return true
        const term = searchKiosk.toLowerCase()
        return (
            device.room_label.toLowerCase().includes(term) ||
            device.token_last4.toLowerCase().includes(term)
        )
    })

    const activePin = receptionPins.find((p) => p.status === 'active')

    return (
        <div className="space-y-6 max-w-6xl mx-auto py-6 sm:py-8 px-4">
            {/* Cabeçalho editorial padrão CliniGo */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-border">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                        <MonitorSmartphone className="w-5 h-5" />
                    </div>
                    <div>
                        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                            Dispositivos Pareados e Controle de Acesso
                        </h1>
                        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                            Autorize equipamentos da equipe, gerencie terminais de sala em modo quiosque e configure alertas de chegada
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => fetchDevices(true)}
                        disabled={isRefreshing}
                        className="min-h-[44px] px-3 gap-1.5 flex-1 sm:flex-none"
                    >
                        <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                        <span>Atualizar</span>
                    </Button>

                    {activeTab === 'staff' ? (
                        <Button
                            type="button"
                            onClick={() => {
                                setNewStaffDeviceLabel('')
                                setNewStaffUserId('')
                                setNewStaffPlatform('desktop')
                                setOpenCreateStaffModal(true)
                            }}
                            className="bg-[#155E4B] hover:bg-[#114A3B] text-white min-h-[44px] px-4 font-medium gap-1.5 flex-1 sm:flex-none"
                        >
                            <Plus className="w-4 h-4" />
                            <span>Autorizar Aparelho</span>
                        </Button>
                    ) : (
                        <Button
                            type="button"
                            onClick={() => {
                                setNewRoomLabel('')
                                setOpenCreateKioskModal(true)
                            }}
                            className="bg-[#155E4B] hover:bg-[#114A3B] text-white min-h-[44px] px-4 font-medium gap-1.5 flex-1 sm:flex-none"
                        >
                            <Plus className="w-4 h-4" />
                            <span>Novo Terminal de Sala</span>
                        </Button>
                    )}
                </div>
            </div>

            {/* Políticas Opcionais de Segurança e Alertas da Clínica */}
            <Card className="border-border shadow-sm">
                <CardHeader className="pb-3">
                    <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-lg bg-[#E6F2EE] border border-[#C4E1D7] text-[#155E4B]">
                            <ShieldCheck className="w-4 h-4" />
                        </div>
                        <div>
                            <CardTitle className="text-base font-semibold text-foreground">
                                Políticas de Segurança por Aparelho e Alertas
                            </CardTitle>
                            <CardDescription className="text-xs text-muted-foreground">
                                Controles opcionais aplicados a todos os profissionais da clínica. Administradores mantêm acesso de gestão irrestrito.
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="divide-y divide-border pt-0">
                    <div className="flex items-center justify-between gap-4 py-3.5">
                        <div className="space-y-0.5 min-w-0">
                            <p className="text-sm font-medium text-foreground">
                                Exigir aparelho autorizado para check-in facial dos profissionais
                            </p>
                            <p className="text-xs text-muted-foreground">
                                Quando ativo, o profissional só consegue validar presença e biometria facial pelo próprio celular ou computador previamente autorizado abaixo.
                            </p>
                        </div>
                        <Switch
                            checked={policy.require_authorized_device_for_checkin}
                            disabled={savingPolicyKey === 'require_authorized_device_for_checkin'}
                            onCheckedChange={(v) => handleTogglePolicy('require_authorized_device_for_checkin', v)}
                            aria-label="Exigir aparelho autorizado para check-in facial"
                        />
                    </div>

                    <div className="flex items-center justify-between gap-4 py-3.5">
                        <div className="space-y-0.5 min-w-0">
                            <p className="text-sm font-medium text-foreground">
                                Exigir aparelho autorizado para iniciar atendimento clínico
                            </p>
                            <p className="text-xs text-muted-foreground">
                                Bloqueia o início de atendimentos a partir de aparelhos não vinculados pela administração (com liberação emergencial 24h disponível).
                            </p>
                        </div>
                        <Switch
                            checked={policy.require_authorized_device_for_start}
                            disabled={savingPolicyKey === 'require_authorized_device_for_start'}
                            onCheckedChange={(v) => handleTogglePolicy('require_authorized_device_for_start', v)}
                            aria-label="Exigir aparelho autorizado para iniciar atendimento"
                        />
                    </div>

                    <div className="flex items-center justify-between gap-4 py-3.5">
                        <div className="space-y-0.5 min-w-0">
                            <p className="text-sm font-medium text-foreground flex items-center gap-1.5">
                                <BellRing className="w-3.5 h-3.5 text-[#155E4B]" />
                                Alerta visual em tempo real de chegada do paciente para o terapeuta
                            </p>
                            <p className="text-xs text-muted-foreground">
                                Sempre que a recepção ou o totem realizar check-in, exibe imediatamente um cartão flutuante não-bloqueante na tela do profissional responsável.
                            </p>
                        </div>
                        <Switch
                            checked={policy.patient_arrival_alerts_enabled}
                            disabled={savingPolicyKey === 'patient_arrival_alerts_enabled'}
                            onCheckedChange={(v) => handleTogglePolicy('patient_arrival_alerts_enabled', v)}
                            aria-label="Alerta visual de chegada do paciente"
                        />
                    </div>
                </CardContent>
            </Card>

            {/* Abas: Aparelhos da Equipe vs Terminais Quiosque */}
            <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'staff' | 'kiosk')} className="space-y-4">
                <TabsList>
                    <TabsTrigger value="staff" className="gap-2">
                        <Laptop className="w-4 h-4" />
                        Aparelhos Autorizados da Equipe ({staffDevices.length})
                    </TabsTrigger>
                    <TabsTrigger value="kiosk" className="gap-2">
                        <Tablet className="w-4 h-4" />
                        Terminais de Sala / Quiosque ({kioskDevices.length})
                    </TabsTrigger>
                </TabsList>

                {/* ABA 1: APARELHOS AUTORIZADOS DA EQUIPE */}
                <TabsContent value="staff" className="space-y-4">
                    <Card className="border-border shadow-sm">
                        <CardHeader className="pb-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                    <CardTitle className="text-base font-semibold text-foreground">
                                        Equipamentos Vinculados por Profissional
                                    </CardTitle>
                                    <CardDescription className="text-xs text-muted-foreground">
                                        Cadastre o celular, notebook ou tablet de cada profissional e envie o QR Code ou link de ativação única (válido por 15 minutos)
                                    </CardDescription>
                                </div>
                                {staffDevices.length > 0 && (
                                    <div className="relative w-full sm:w-64">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                                        <Input
                                            value={searchStaff}
                                            onChange={(e) => setSearchStaff(e.target.value)}
                                            placeholder="Buscar profissional ou aparelho..."
                                            className="pl-9 min-h-[44px]"
                                        />
                                    </div>
                                )}
                            </div>
                        </CardHeader>

                        <CardContent className="p-0 sm:p-4 sm:pt-0">
                            {loading ? (
                                <div className="py-12 flex flex-col items-center justify-center space-y-2">
                                    <Loader2 className="w-6 h-6 animate-spin text-primary" />
                                    <p className="text-xs text-muted-foreground">Carregando aparelhos...</p>
                                </div>
                            ) : staffDevices.length === 0 ? (
                                <div className="py-12 text-center space-y-3 max-w-md mx-auto p-4">
                                    <div className="w-12 h-12 rounded-xl bg-muted text-muted-foreground flex items-center justify-center mx-auto">
                                        <Laptop className="w-6 h-6" />
                                    </div>
                                    <h3 className="text-sm font-semibold text-foreground">
                                        Nenhum aparelho da equipe cadastrado
                                    </h3>
                                    <p className="text-xs text-muted-foreground">
                                        Clique em <strong>Autorizar Aparelho</strong> para vincular o computador ou celular de um profissional com segurança criptográfica.
                                    </p>
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <Table>
                                        <TableHeader>
                                            <TableRow className="text-xs">
                                                <TableHead>Profissional</TableHead>
                                                <TableHead>Aparelho</TableHead>
                                                <TableHead>Status</TableHead>
                                                <TableHead>Último Uso</TableHead>
                                                <TableHead className="text-right">Ações</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {filteredStaffDevices.length === 0 ? (
                                                <TableRow>
                                                    <TableCell colSpan={5} className="text-center py-8 text-sm text-muted-foreground">
                                                        Nenhum aparelho encontrado para &ldquo;{searchStaff}&rdquo;.
                                                    </TableCell>
                                                </TableRow>
                                            ) : (
                                                filteredStaffDevices.map((dev) => {
                                                    const PlatformIcon =
                                                        dev.device_platform === 'mobile'
                                                            ? Smartphone
                                                            : dev.device_platform === 'tablet'
                                                                ? Tablet
                                                                : Laptop
                                                    const target: ConfirmDeviceTarget = {
                                                        id: dev.id,
                                                        label: `${dev.device_label} (${dev.assigned_user_name})`,
                                                        scope: 'staff_device',
                                                        status: dev.status,
                                                        emergency_bypass_until: dev.emergency_bypass_until,
                                                    }

                                                    return (
                                                        <TableRow key={dev.id}>
                                                            <TableCell className="text-sm">
                                                                <p className="font-medium text-foreground">{dev.assigned_user_name}</p>
                                                                <p className="text-xs text-muted-foreground">
                                                                    {ROLE_LABELS[dev.assigned_user_role] || dev.assigned_user_role}
                                                                </p>
                                                            </TableCell>
                                                            <TableCell>
                                                                <div className="flex items-center gap-2.5">
                                                                    <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center text-muted-foreground shrink-0">
                                                                        <PlatformIcon className="w-4 h-4" />
                                                                    </div>
                                                                    <div>
                                                                        <p className="text-sm font-medium text-foreground">{dev.device_label}</p>
                                                                        <p className="text-xs text-muted-foreground">
                                                                            {dev.user_agent_label || 'Aguardando ativação no navegador'}
                                                                        </p>
                                                                    </div>
                                                                </div>
                                                            </TableCell>
                                                            <TableCell>
                                                                <div className="flex flex-col items-start gap-1">
                                                                    {dev.status === 'active' ? (
                                                                        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs font-medium gap-1.5">
                                                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                                                                            Autorizado
                                                                        </Badge>
                                                                    ) : dev.status === 'pending_activation' ? (
                                                                        <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 text-xs font-medium gap-1.5">
                                                                            <Clock className="w-3 h-3" />
                                                                            {dev.activation_expired ? 'Convite expirado' : 'Aguardando ativação'}
                                                                        </Badge>
                                                                    ) : (
                                                                        <Badge variant="outline" className="bg-destructive/5 text-destructive border-destructive/30 text-xs font-medium gap-1.5">
                                                                            <span className="w-1.5 h-1.5 rounded-full bg-destructive" />
                                                                            Revogado
                                                                        </Badge>
                                                                    )}
                                                                    {dev.emergency_bypass_until && (
                                                                        <Badge variant="outline" className="bg-blue-50 text-blue-800 border-blue-200 text-[10px] gap-1">
                                                                            <Timer className="w-2.5 h-2.5" />
                                                                            Contingência até {format(new Date(dev.emergency_bypass_until), 'dd/MM HH:mm', { locale: ptBR })}
                                                                        </Badge>
                                                                    )}
                                                                </div>
                                                            </TableCell>
                                                            <TableCell className="text-xs text-muted-foreground">
                                                                {dev.last_seen_at ? (
                                                                    <span title={format(new Date(dev.last_seen_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}>
                                                                        {formatDistanceToNow(new Date(dev.last_seen_at), { addSuffix: true, locale: ptBR })}
                                                                    </span>
                                                                ) : (
                                                                    <span className="text-muted-foreground/70">Ainda não utilizado</span>
                                                                )}
                                                            </TableCell>
                                                            <TableCell className="text-right">
                                                                <div className="flex items-center justify-end gap-1">
                                                                    <Button
                                                                        type="button"
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        onClick={() => setDeviceToBypass(target)}
                                                                        title={dev.emergency_bypass_until ? 'Encerrar liberação emergencial' : 'Liberação emergencial por 24 horas'}
                                                                        aria-label={`Contingência 24h para ${dev.device_label}`}
                                                                        className={`min-h-[44px] min-w-[44px] p-2 ${dev.emergency_bypass_until ? 'text-blue-700' : 'text-muted-foreground hover:text-blue-700'}`}
                                                                    >
                                                                        <Timer className="w-4 h-4" />
                                                                    </Button>
                                                                    <Button
                                                                        type="button"
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        onClick={() => setDeviceToRegenerate(target)}
                                                                        title="Gerar novo QR Code e link de ativação"
                                                                        aria-label={`Gerar novo link para ${dev.device_label}`}
                                                                        className="min-h-[44px] min-w-[44px] p-2 text-muted-foreground hover:text-amber-700"
                                                                    >
                                                                        <QrCode className="w-4 h-4" />
                                                                    </Button>
                                                                    <Button
                                                                        type="button"
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        onClick={() => {
                                                                            setEditingDevice(target)
                                                                            setEditLabel(dev.device_label)
                                                                        }}
                                                                        title="Renomear aparelho"
                                                                        aria-label={`Renomear ${dev.device_label}`}
                                                                        className="min-h-[44px] min-w-[44px] p-2 text-muted-foreground hover:text-foreground"
                                                                    >
                                                                        <Edit2 className="w-4 h-4" />
                                                                    </Button>
                                                                    {dev.status !== 'pending_activation' && (
                                                                        <Button
                                                                            type="button"
                                                                            variant="ghost"
                                                                            size="sm"
                                                                            onClick={() => setDeviceToRevoke(target)}
                                                                            title={dev.status === 'active' ? 'Revogar acesso deste aparelho' : 'Reativar aparelho'}
                                                                            aria-label={dev.status === 'active' ? `Revogar ${dev.device_label}` : `Reativar ${dev.device_label}`}
                                                                            className={`min-h-[44px] min-w-[44px] p-2 ${dev.status === 'active' ? 'text-muted-foreground hover:text-destructive' : 'text-emerald-700'}`}
                                                                        >
                                                                            {dev.status === 'active' ? <ShieldAlert className="w-4 h-4" /> : <Check className="w-4 h-4" />}
                                                                        </Button>
                                                                    )}
                                                                    <Button
                                                                        type="button"
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        onClick={() => setDeviceToDelete(target)}
                                                                        title="Excluir aparelho"
                                                                        aria-label={`Excluir ${dev.device_label}`}
                                                                        className="min-h-[44px] min-w-[44px] p-2 text-muted-foreground hover:text-destructive"
                                                                    >
                                                                        <Trash2 className="w-4 h-4" />
                                                                    </Button>
                                                                </div>
                                                            </TableCell>
                                                        </TableRow>
                                                    )
                                                })
                                            )}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* ABA 2: TERMINAIS DE SALA (MODO QUIOSQUE /terminal) */}
                <TabsContent value="kiosk" className="space-y-4">
                    <Card className="border-border shadow-sm">
                        <CardHeader className="pb-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 flex-wrap">
                                    <div>
                                        <CardTitle className="text-base font-semibold text-foreground">
                                            Terminais de Sala (Modo Quiosque)
                                        </CardTitle>
                                        <CardDescription className="text-xs text-muted-foreground">
                                            Tablets instalados em salas ou na recepção acessados via <code>/terminal</code> sem login de usuário
                                        </CardDescription>
                                    </div>
                                    <Badge variant="outline" className="text-xs font-mono tabular-nums">
                                        {kioskDevices.length} {kioskDevices.length === 1 ? 'terminal' : 'terminais'}
                                    </Badge>
                                </div>

                                {kioskDevices.length > 0 && (
                                    <div className="relative w-full sm:w-64">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                                        <Input
                                            value={searchKiosk}
                                            onChange={(e) => setSearchKiosk(e.target.value)}
                                            placeholder="Buscar por sala..."
                                            className="pl-9 min-h-[44px]"
                                        />
                                    </div>
                                )}
                            </div>
                        </CardHeader>

                        <CardContent className="p-0 sm:p-4 sm:pt-0">
                            {loading ? (
                                <div className="py-12 flex flex-col items-center justify-center space-y-2">
                                    <Loader2 className="w-6 h-6 animate-spin text-primary" />
                                    <p className="text-xs text-muted-foreground">Carregando terminais...</p>
                                </div>
                            ) : kioskDevices.length === 0 ? (
                                <div className="py-12 text-center space-y-3 max-w-sm mx-auto p-4">
                                    <div className="w-12 h-12 rounded-xl bg-muted text-muted-foreground flex items-center justify-center mx-auto">
                                        <Tablet className="w-6 h-6" />
                                    </div>
                                    <h3 className="text-sm font-semibold text-foreground">
                                        Nenhum terminal de sala pareado
                                    </h3>
                                    <p className="text-xs text-muted-foreground">
                                        Clique em <strong>Novo Terminal de Sala</strong> para registrar um tablet fixo para check-in sem login.
                                    </p>
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <Table>
                                        <TableHeader>
                                            <TableRow className="text-xs">
                                                <TableHead>Sala / Identificação</TableHead>
                                                <TableHead>Status</TableHead>
                                                <TableHead>Código Pareado</TableHead>
                                                <TableHead>Última Conexão</TableHead>
                                                <TableHead className="text-right">Ações</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {filteredKioskDevices.length === 0 ? (
                                                <TableRow>
                                                    <TableCell colSpan={5} className="text-center py-8 text-sm text-muted-foreground">
                                                        Nenhum terminal encontrado para &ldquo;{searchKiosk}&rdquo;.
                                                    </TableCell>
                                                </TableRow>
                                            ) : (
                                                filteredKioskDevices.map((device) => {
                                                    const isActive = device.status === 'active'
                                                    const target: ConfirmDeviceTarget = {
                                                        id: device.id,
                                                        label: device.room_label,
                                                        scope: 'kiosk',
                                                        status: device.status,
                                                    }
                                                    return (
                                                        <TableRow key={device.id}>
                                                            <TableCell className="font-medium text-sm text-foreground">
                                                                <div className="flex items-center gap-2.5">
                                                                    <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center text-muted-foreground shrink-0">
                                                                        <Building2 className="w-4 h-4" />
                                                                    </div>
                                                                    <span>{device.room_label}</span>
                                                                </div>
                                                            </TableCell>

                                                            <TableCell>
                                                                {isActive ? (
                                                                    <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs font-medium gap-1.5">
                                                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                                                                        Ativo
                                                                    </Badge>
                                                                ) : (
                                                                    <Badge variant="outline" className="bg-destructive/5 text-destructive border-destructive/30 text-xs font-medium gap-1.5">
                                                                        <span className="w-1.5 h-1.5 rounded-full bg-destructive" />
                                                                        Revogado
                                                                    </Badge>
                                                                )}
                                                            </TableCell>

                                                            <TableCell className="font-mono text-xs text-muted-foreground">
                                                                {device.token_masked}
                                                            </TableCell>

                                                            <TableCell className="text-xs text-muted-foreground">
                                                                {device.last_seen_at ? (
                                                                    <span title={format(new Date(device.last_seen_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}>
                                                                        {formatDistanceToNow(new Date(device.last_seen_at), { addSuffix: true, locale: ptBR })}
                                                                    </span>
                                                                ) : (
                                                                    <span className="text-muted-foreground/70">Nunca conectado</span>
                                                                )}
                                                            </TableCell>

                                                            <TableCell className="text-right">
                                                                <div className="flex items-center justify-end gap-1">
                                                                    <Button
                                                                        type="button"
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        onClick={() => {
                                                                            setEditingDevice(target)
                                                                            setEditLabel(device.room_label)
                                                                        }}
                                                                        title="Renomear sala"
                                                                        aria-label={`Renomear ${device.room_label}`}
                                                                        className="min-h-[44px] min-w-[44px] p-2 text-muted-foreground hover:text-foreground"
                                                                    >
                                                                        <Edit2 className="w-4 h-4" />
                                                                    </Button>

                                                                    <Button
                                                                        type="button"
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        onClick={() => setDeviceToRegenerate(target)}
                                                                        title="Regenerar código de pareamento"
                                                                        aria-label={`Regenerar código de ${device.room_label}`}
                                                                        className="min-h-[44px] min-w-[44px] p-2 text-muted-foreground hover:text-amber-700"
                                                                    >
                                                                        <RotateCcw className="w-4 h-4" />
                                                                    </Button>

                                                                    <Button
                                                                        type="button"
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        onClick={() => setDeviceToRevoke(target)}
                                                                        title={isActive ? 'Revogar acesso deste terminal' : 'Reativar terminal'}
                                                                        aria-label={isActive ? `Revogar ${device.room_label}` : `Reativar ${device.room_label}`}
                                                                        className={`min-h-[44px] min-w-[44px] p-2 ${isActive ? 'text-muted-foreground hover:text-destructive' : 'text-emerald-700'}`}
                                                                    >
                                                                        {isActive ? <AlertCircle className="w-4 h-4" /> : <Check className="w-4 h-4" />}
                                                                    </Button>

                                                                    <Button
                                                                        type="button"
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        onClick={() => setDeviceToDelete(target)}
                                                                        title="Excluir terminal"
                                                                        aria-label={`Excluir ${device.room_label}`}
                                                                        className="min-h-[44px] min-w-[44px] p-2 text-muted-foreground hover:text-destructive"
                                                                    >
                                                                        <Trash2 className="w-4 h-4" />
                                                                    </Button>
                                                                </div>
                                                            </TableCell>
                                                        </TableRow>
                                                    )
                                                })
                                            )}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Card: Gestão de PIN do Modo Recepção */}
                    <Card className="border-border shadow-sm">
                        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                            <div className="space-y-1">
                                <div className="flex items-center gap-2.5">
                                    <div className="p-2 rounded-lg bg-primary/10 border border-primary/20 text-primary">
                                        <KeyRound className="w-4 h-4" />
                                    </div>
                                    <CardTitle className="text-base font-semibold text-foreground">
                                        PIN de Acesso — Modo Recepção no Terminal
                                    </CardTitle>
                                </div>
                                <CardDescription className="text-xs sm:text-sm text-muted-foreground max-w-2xl">
                                    Código numérico de 4 a 8 dígitos para desbloquear temporariamente (15 minutos) a busca e gestão da fila no tablet <code>/terminal</code> sem exigir login de usuário.
                                </CardDescription>
                            </div>

                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => {
                                    setNewPinValue('')
                                    setOpenPinModal(true)
                                }}
                                className="min-h-[44px] border-primary/40 text-primary hover:bg-primary/5 font-medium gap-2 shrink-0 self-start sm:self-auto"
                            >
                                <KeyRound className="w-4 h-4" />
                                <span>{activePin ? 'Alterar PIN da Recepção' : 'Configurar PIN da Recepção'}</span>
                            </Button>
                        </CardHeader>

                        <CardContent className="pt-3 border-t border-border">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                                <div className="flex items-center gap-2.5 flex-wrap">
                                    <span className="text-muted-foreground">Status do PIN:</span>
                                    {activePin ? (
                                        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 gap-1.5 py-1 px-2.5">
                                            <ShieldCheck className="w-3.5 h-3.5" />
                                            <span>PIN ativo configurado ({activePin.label})</span>
                                        </Badge>
                                    ) : (
                                        <Badge variant="outline" className="bg-amber-50 text-amber-900 border-amber-200 gap-1.5 py-1 px-2.5">
                                            <span>Nenhum PIN configurado — clique em Configurar PIN para habilitar o Modo Recepção no tablet</span>
                                        </Badge>
                                    )}
                                </div>

                                <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                                    <Clock className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                    <span>Desbloqueio efêmero com expiração automática em 15 minutos</span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>

            {/* Rodapé Informativo */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-1 px-1 text-xs text-muted-foreground">
                <div className="flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#155E4B] shrink-0" />
                    <span>Autorização protegida por assinatura HMAC-SHA256 em cookie HttpOnly com revogação instantânea e conformidade LGPD.</span>
                </div>
                <div className="font-mono text-xs bg-muted px-2.5 py-1 rounded-md border border-border">
                    Rota do Quiosque: <strong className="text-foreground">/terminal</strong>
                </div>
            </div>

            {/* Modal: Autorizar Aparelho da Equipe */}
            <Dialog open={openCreateStaffModal} onOpenChange={setOpenCreateStaffModal}>
                <DialogContent className="max-w-md w-[95vw] sm:w-full p-6 border-border">
                    <form onSubmit={handleCreateStaffDevice}>
                        <DialogHeader className="pb-3">
                            <div className="flex items-center gap-2 text-[#155E4B]">
                                <Laptop className="w-5 h-5" />
                                <DialogTitle className="text-base sm:text-lg font-bold text-foreground">
                                    Autorizar Aparelho de Profissional
                                </DialogTitle>
                            </div>
                            <DialogDescription className="text-xs sm:text-sm text-muted-foreground">
                                Vincule o computador, celular ou tablet de um profissional. Geraremos um QR Code e link de uso único válido por 15 minutos.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-4 py-2">
                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold">Profissional *</Label>
                                <Select value={newStaffUserId} onValueChange={setNewStaffUserId}>
                                    <SelectTrigger className="min-h-[44px]">
                                        <SelectValue
                                            placeholder={
                                                staffUsers.length === 0
                                                    ? 'Nenhum profissional ativo encontrado'
                                                    : 'Selecione o profissional...'
                                            }
                                        />
                                    </SelectTrigger>
                                    <SelectContent className="z-[100] max-h-64">
                                        {staffUsers.length === 0 ? (
                                            <div className="px-3 py-2.5 text-xs text-muted-foreground">
                                                Nenhum profissional ativo encontrado nesta clínica.
                                            </div>
                                        ) : (
                                            staffUsers.map((u) => (
                                                <SelectItem key={u.id} value={u.id}>
                                                    {u.full_name} ({ROLE_LABELS[u.role] || u.role})
                                                </SelectItem>
                                            ))
                                        )}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="staff_device_label" className="text-xs font-semibold">
                                    Identificação do Aparelho *
                                </Label>
                                <Input
                                    id="staff_device_label"
                                    type="text"
                                    placeholder="Ex.: Notebook Sala 2, iPhone Dra. Ana"
                                    value={newStaffDeviceLabel}
                                    onChange={(e) => setNewStaffDeviceLabel(e.target.value)}
                                    className="min-h-[44px]"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold">Tipo de Equipamento</Label>
                                <Select
                                    value={newStaffPlatform}
                                    onValueChange={(v) => setNewStaffPlatform(v as 'desktop' | 'mobile' | 'tablet')}
                                >
                                    <SelectTrigger className="min-h-[44px]">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="z-[100]">
                                        <SelectItem value="desktop">Computador / Notebook</SelectItem>
                                        <SelectItem value="mobile">Celular (Smartphone)</SelectItem>
                                        <SelectItem value="tablet">Tablet</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <DialogFooter className="pt-3 border-t border-border mt-3 flex-col sm:flex-row gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setOpenCreateStaffModal(false)}
                                className="min-h-[44px] w-full sm:w-auto"
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={isCreatingStaff}
                                className="bg-[#155E4B] hover:bg-[#114A3B] text-white min-h-[44px] font-medium w-full sm:w-auto"
                            >
                                {isCreatingStaff ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
                                        Gerando Convite...
                                    </>
                                ) : (
                                    'Gerar QR Code e Link'
                                )}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Modal: Exibição de QR Code e Link de Ativação Única */}
            <Dialog open={openActivationModal} onOpenChange={setOpenActivationModal}>
                <DialogContent className="max-w-md w-[95vw] sm:w-full p-6 border-border">
                    <DialogHeader className="pb-2">
                        <div className="flex items-center gap-2 text-[#155E4B]">
                            <QrCode className="w-5 h-5" />
                            <DialogTitle className="text-base sm:text-lg font-bold text-foreground">
                                Convite de Autorização do Aparelho
                            </DialogTitle>
                        </div>
                        <DialogDescription className="text-xs sm:text-sm text-muted-foreground">
                            Profissional: <strong className="text-foreground">{generatedActivation?.assigned_user_name}</strong> · Aparelho:{' '}
                            <strong className="text-foreground">{generatedActivation?.device_label}</strong>
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-2">
                        <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                            <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                            <span>
                                Este link é de <strong>uso único</strong> e expira em <strong>15 minutos</strong>. O profissional deve abri-lo estando conectado na própria conta no aparelho que será autorizado.
                            </span>
                        </div>

                        {generatedActivation?.activation_url && (
                            <div className="flex justify-center p-4 bg-white rounded-xl border border-border">
                                <QRCodeSVG value={generatedActivation.activation_url} size={172} />
                            </div>
                        )}

                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold">Link de Ativação</Label>
                            <div className="flex items-center gap-2">
                                <Input
                                    readOnly
                                    value={generatedActivation?.activation_url || ''}
                                    className="min-h-[44px] font-mono text-xs bg-muted/50 select-all"
                                />
                                <Button
                                    type="button"
                                    onClick={() => generatedActivation?.activation_url && handleCopyText(generatedActivation.activation_url, 'link')}
                                    className="min-h-[44px] px-3.5 bg-[#155E4B] hover:bg-[#114A3B] text-white gap-1.5 shrink-0"
                                >
                                    {hasCopiedLink ? (
                                        <>
                                            <Check className="w-4 h-4" />
                                            Copiado
                                        </>
                                    ) : (
                                        <>
                                            <Copy className="w-4 h-4" />
                                            Copiar
                                        </>
                                    )}
                                </Button>
                            </div>
                        </div>
                    </div>

                    <DialogFooter className="pt-3 border-t border-border">
                        <Button
                            type="button"
                            onClick={() => setOpenActivationModal(false)}
                            className="min-h-[44px] bg-[#155E4B] hover:bg-[#114A3B] text-white font-medium w-full"
                        >
                            Concluir
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal: Definir / Alterar PIN da Recepção */}
            <Dialog open={openPinModal} onOpenChange={setOpenPinModal}>
                <DialogContent className="max-w-md w-[95vw] sm:w-full p-6 border-border">
                    <form onSubmit={handleSaveNewPin}>
                        <DialogHeader className="pb-3">
                            <div className="flex items-center gap-2 text-foreground">
                                <KeyRound className="w-5 h-5 text-primary" />
                                <DialogTitle className="text-base sm:text-lg font-bold">
                                    Configurar PIN do Modo Recepção
                                </DialogTitle>
                            </div>
                            <DialogDescription className="text-xs sm:text-sm text-muted-foreground">
                                Digite um código de 4 a 8 dígitos numéricos. A equipe da recepção utilizará este código para desbloquear o terminal.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-4 py-2">
                            <div className="space-y-1.5">
                                <Label htmlFor="reception_pin_label" className="text-xs font-semibold">
                                    Identificação / Rótulo
                                </Label>
                                <Input
                                    id="reception_pin_label"
                                    type="text"
                                    placeholder="Ex.: Recepção Principal, Totem Sala de Espera"
                                    value={newPinLabel}
                                    onChange={(e) => setNewPinLabel(e.target.value)}
                                    className="min-h-[44px]"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="reception_pin_code" className="text-xs font-semibold">
                                    Novo Código PIN (4 a 8 dígitos numéricos)
                                </Label>
                                <Input
                                    id="reception_pin_code"
                                    type="password"
                                    maxLength={8}
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    placeholder="Ex.: 5820"
                                    value={newPinValue}
                                    onChange={(e) => setNewPinValue(e.target.value.replace(/\D/g, ''))}
                                    className="min-h-[44px] font-mono text-center tracking-widest text-lg"
                                    autoFocus
                                    required
                                />
                                <p className="text-xs text-muted-foreground">
                                    Apenas números. O PIN anterior será inativado e substituído imediatamente.
                                </p>
                            </div>
                        </div>

                        <DialogFooter className="pt-3 border-t border-border mt-3 flex-col sm:flex-row gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setOpenPinModal(false)}
                                className="min-h-[44px] w-full sm:w-auto"
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={isSavingPin || newPinValue.length < 4}
                                className="bg-[#155E4B] hover:bg-[#114A3B] text-white min-h-[44px] font-medium w-full sm:w-auto"
                            >
                                {isSavingPin ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
                                        Salvando PIN...
                                    </>
                                ) : (
                                    'Salvar Novo PIN'
                                )}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Modal: Parear Novo Terminal de Sala */}
            <Dialog open={openCreateKioskModal} onOpenChange={setOpenCreateKioskModal}>
                <DialogContent className="max-w-md w-[95vw] sm:w-full p-6 border-border">
                    <form onSubmit={handleCreateKioskDevice}>
                        <DialogHeader className="pb-3">
                            <div className="flex items-center gap-2 text-primary">
                                <Tablet className="w-5 h-5" />
                                <DialogTitle className="text-base sm:text-lg font-bold text-foreground">
                                    Novo Terminal de Sala (Quiosque)
                                </DialogTitle>
                            </div>
                            <DialogDescription className="text-xs sm:text-sm text-muted-foreground">
                                Identifique a sala onde o tablet ou terminal ficará instalado.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-3 py-2">
                            <div className="space-y-1.5">
                                <Label htmlFor="room_label" className="text-xs font-semibold">
                                    Nome da Sala / Consultório
                                </Label>
                                <Input
                                    id="room_label"
                                    type="text"
                                    placeholder="Ex.: Sala 1, Terapia Ocupacional, Fonoaudiologia"
                                    value={newRoomLabel}
                                    onChange={(e) => setNewRoomLabel(e.target.value)}
                                    className="min-h-[44px]"
                                    autoFocus
                                />
                                <p className="text-xs text-muted-foreground">
                                    Este nome aparecerá no topo do terminal para orientar a equipe.
                                </p>
                            </div>
                        </div>

                        <DialogFooter className="pt-3 border-t border-border mt-3 flex-col sm:flex-row gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setOpenCreateKioskModal(false)}
                                className="min-h-[44px] w-full sm:w-auto"
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={isCreatingKiosk}
                                className="bg-[#155E4B] hover:bg-[#114A3B] text-white min-h-[44px] font-medium w-full sm:w-auto"
                            >
                                {isCreatingKiosk ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
                                        Gerando Código...
                                    </>
                                ) : (
                                    'Gerar Código de Pareamento'
                                )}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Modal: Exibição do Código de Pareamento Quiosque */}
            <Dialog open={openTokenModal} onOpenChange={setOpenTokenModal}>
                <DialogContent className="max-w-md w-[95vw] sm:w-full p-6 border-border">
                    <DialogHeader className="pb-3">
                        <div className="flex items-center gap-2 text-primary">
                            <ShieldCheck className="w-5 h-5" />
                            <DialogTitle className="text-base sm:text-lg font-bold text-foreground">
                                Código de Pareamento do Terminal
                            </DialogTitle>
                        </div>
                        <DialogDescription className="text-xs sm:text-sm text-muted-foreground">
                            Sala: <strong className="text-foreground">{generatedTokenData?.room_label}</strong>
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-2">
                        <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                            <span>
                                Este código é exibido integralmente <strong>uma única vez</strong> por segurança. Copie e insira no tablet.
                            </span>
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold">Código do Terminal</Label>
                            <div className="flex items-center gap-2">
                                <Input
                                    readOnly
                                    value={generatedTokenData?.token || ''}
                                    className="min-h-[44px] font-mono text-xs bg-muted/50 select-all"
                                />
                                <Button
                                    type="button"
                                    onClick={() => generatedTokenData?.token && handleCopyText(generatedTokenData.token, 'token')}
                                    className="min-h-[44px] px-3.5 bg-[#155E4B] hover:bg-[#114A3B] text-white gap-1.5 shrink-0"
                                >
                                    {hasCopiedToken ? (
                                        <>
                                            <Check className="w-4 h-4" />
                                            Copiado
                                        </>
                                    ) : (
                                        <>
                                            <Copy className="w-4 h-4" />
                                            Copiar
                                        </>
                                    )}
                                </Button>
                            </div>
                        </div>

                        <div className="p-3.5 bg-muted/40 rounded-lg border border-border text-xs space-y-1.5 text-muted-foreground">
                            <strong className="text-foreground block font-semibold">Como parear no tablet:</strong>
                            <ol className="list-decimal list-inside space-y-1 pl-1">
                                <li>No tablet da sala, abra o navegador e acesse <code>/terminal</code>.</li>
                                <li>Cole ou digite o código acima no campo exibido.</li>
                                <li>Toque em <strong>Conectar Dispositivo à Sala</strong>.</li>
                            </ol>
                        </div>
                    </div>

                    <DialogFooter className="pt-3 border-t border-border">
                        <Button
                            type="button"
                            onClick={() => setOpenTokenModal(false)}
                            className="min-h-[44px] bg-[#155E4B] hover:bg-[#114A3B] text-white font-medium w-full"
                        >
                            Concluir
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal: Renomear Dispositivo */}
            <Dialog open={Boolean(editingDevice)} onOpenChange={(o) => !o && !isEditing && setEditingDevice(null)}>
                <DialogContent className="max-w-md w-[95vw] sm:w-full p-6 border-border">
                    <DialogHeader className="pb-3">
                        <DialogTitle className="text-base sm:text-lg font-bold">
                            Renomear Identificação
                        </DialogTitle>
                        <DialogDescription className="text-xs sm:text-sm text-muted-foreground">
                            Atualize o rótulo exibido para este dispositivo.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-3 py-2">
                        <div className="space-y-1.5">
                            <Label htmlFor="edit_device_label" className="text-xs font-semibold">
                                Identificação
                            </Label>
                            <Input
                                id="edit_device_label"
                                type="text"
                                value={editLabel}
                                onChange={(e) => setEditLabel(e.target.value)}
                                className="min-h-[44px]"
                            />
                        </div>
                    </div>

                    <DialogFooter className="pt-3 border-t border-border mt-2 flex-col sm:flex-row gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setEditingDevice(null)}
                            className="min-h-[44px] w-full sm:w-auto"
                            disabled={isEditing}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            onClick={handleSaveEdit}
                            disabled={isEditing}
                            className="bg-[#155E4B] hover:bg-[#114A3B] text-white min-h-[44px] font-medium w-full sm:w-auto"
                        >
                            {isEditing && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
                            Salvar Alteração
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Alerta: Contingência Emergencial 24h */}
            <AlertDialog open={Boolean(deviceToBypass)} onOpenChange={(o) => !o && !isProcessingAction && setDeviceToBypass(null)}>
                <AlertDialogContent className="max-w-md w-[95vw] p-6 border-border">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-base sm:text-lg font-bold">
                            {deviceToBypass?.emergency_bypass_until ? 'Encerrar Liberação Emergencial?' : 'Liberar Contingência por 24 Horas?'}
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-xs sm:text-sm text-muted-foreground">
                            {deviceToBypass?.emergency_bypass_until
                                ? `O profissional vinculado a "${deviceToBypass.label}" voltará a precisar de um aparelho autorizado imediatamente.`
                                : `Permite que o profissional vinculado a "${deviceToBypass?.label}" realize check-in e atendimentos de qualquer aparelho nas próximas 24 horas (ideal em caso de troca de aparelho ou limpeza de cookies).`}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-4 gap-2">
                        <AlertDialogCancel disabled={isProcessingAction} className="min-h-[44px]">
                            Cancelar
                        </AlertDialogCancel>
                        <AlertDialogAction
                            disabled={isProcessingAction}
                            onClick={(e) => {
                                e.preventDefault()
                                if (deviceToBypass) handleToggleEmergencyBypass(deviceToBypass)
                            }}
                            className="bg-[#155E4B] hover:bg-[#114A3B] text-white min-h-[44px] font-medium"
                        >
                            {deviceToBypass?.emergency_bypass_until ? 'Encerrar Contingência' : 'Ativar por 24 horas'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Alerta: Confirmar Revogação / Reativação */}
            <AlertDialog open={Boolean(deviceToRevoke)} onOpenChange={(o) => !o && !isProcessingAction && setDeviceToRevoke(null)}>
                <AlertDialogContent className="max-w-md w-[95vw] p-6 border-border">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-base sm:text-lg font-bold">
                            {deviceToRevoke?.status === 'active' ? 'Revogar Acesso do Dispositivo?' : 'Reativar Dispositivo?'}
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-xs sm:text-sm text-muted-foreground">
                            {deviceToRevoke?.status === 'active'
                                ? `O dispositivo "${deviceToRevoke?.label}" perderá a autorização imediatamente.`
                                : `O dispositivo "${deviceToRevoke?.label}" voltará a ficar autorizado.`}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-4 gap-2">
                        <AlertDialogCancel disabled={isProcessingAction} className="min-h-[44px]">
                            Cancelar
                        </AlertDialogCancel>
                        <AlertDialogAction
                            disabled={isProcessingAction}
                            onClick={(e) => {
                                e.preventDefault()
                                if (deviceToRevoke) handleToggleStatus(deviceToRevoke)
                            }}
                            className={`min-h-[44px] font-medium ${deviceToRevoke?.status === 'active'
                                ? 'bg-destructive hover:bg-destructive/90 text-destructive-foreground'
                                : 'bg-[#155E4B] hover:bg-[#114A3B] text-white'
                                }`}
                        >
                            {deviceToRevoke?.status === 'active' ? 'Confirmar Revogação' : 'Confirmar Reativação'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Alerta: Confirmar Regeneração */}
            <AlertDialog open={Boolean(deviceToRegenerate)} onOpenChange={(o) => !o && !isProcessingAction && setDeviceToRegenerate(null)}>
                <AlertDialogContent className="max-w-md w-[95vw] p-6 border-border">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-base sm:text-lg font-bold">
                            {deviceToRegenerate?.scope === 'staff_device'
                                ? 'Gerar Novo Link de Autorização?'
                                : 'Regenerar Código de Pareamento?'}
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-xs sm:text-sm text-muted-foreground">
                            Ao confirmar, a credencial anterior de &ldquo;{deviceToRegenerate?.label}&rdquo; deixará de funcionar imediatamente e será necessário refazer o pareamento.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-4 gap-2">
                        <AlertDialogCancel disabled={isProcessingAction} className="min-h-[44px]">
                            Cancelar
                        </AlertDialogCancel>
                        <AlertDialogAction
                            disabled={isProcessingAction}
                            onClick={(e) => {
                                e.preventDefault()
                                if (deviceToRegenerate) handleRegenerate(deviceToRegenerate)
                            }}
                            className="bg-amber-600 hover:bg-amber-700 text-white min-h-[44px] font-medium"
                        >
                            Gerar Novo Pareamento
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Alerta: Confirmar Exclusão */}
            <AlertDialog open={Boolean(deviceToDelete)} onOpenChange={(o) => !o && !isProcessingAction && setDeviceToDelete(null)}>
                <AlertDialogContent className="max-w-md w-[95vw] p-6 border-border">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-base sm:text-lg font-bold text-destructive">
                            Excluir Registro do Dispositivo?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-xs sm:text-sm text-muted-foreground">
                            Tem certeza que deseja excluir &ldquo;{deviceToDelete?.label}&rdquo;? Esta ação não pode ser desfeita.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-4 gap-2">
                        <AlertDialogCancel disabled={isProcessingAction} className="min-h-[44px]">
                            Cancelar
                        </AlertDialogCancel>
                        <AlertDialogAction
                            disabled={isProcessingAction}
                            onClick={(e) => {
                                e.preventDefault()
                                if (deviceToDelete) handleDeleteDevice(deviceToDelete)
                            }}
                            className="bg-destructive hover:bg-destructive/90 text-destructive-foreground min-h-[44px] font-medium"
                        >
                            Excluir Permanentemente
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
