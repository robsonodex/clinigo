'use client'

import { useState, useEffect } from 'react'
import { MessageSquare, Plus, Search, Users, Headphones, Building2, X, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { format, isToday, isYesterday } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import type { ChatConversation } from './ChatLayout'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'

interface ConversationListProps {
    conversations: ChatConversation[]
    selectedId: string | null
    onSelect: (id: string) => void
    onNewConversation: (type: string, participantIds: string[], title?: string, clinicId?: string) => void
    isLoading: boolean
    isSuperAdmin?: boolean
    currentUserId: string
    onlineUsers?: Set<string>
    externalOpenNewChatSignal?: number
}

const ROLE_LABELS: Record<string, string> = {
    CLINIC_ADMIN: 'Administrador',
    DOCTOR: 'Profissional',
    RECEPTIONIST: 'Recepção',
    STAFF: 'Equipe',
    SUPER_ADMIN: 'Suporte',
}

function formatRoleLabel(role?: string | null): string {
    if (!role) return 'Equipe'
    return ROLE_LABELS[role.toUpperCase()] || role.replace(/_/g, ' ').toLowerCase()
}

function getInitials(name: string): string {
    const cleaned = name
        .replace(/^Chat com\s+/i, '')
        .replace(/^(Dra?\.?|Prof\.?)\s+/i, '')
        .trim()
    const parts = cleaned.split(/\s+/).filter(Boolean)
    if (parts.length === 0) return 'CH'
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function formatMessageTime(dateStr: string): string {
    if (!dateStr) return ''
    const date = new Date(dateStr)
    if (Number.isNaN(date.getTime())) return ''
    if (isToday(date)) return format(date, 'HH:mm')
    if (isYesterday(date)) return 'Ontem'
    return format(date, 'dd/MM', { locale: ptBR })
}

function getConversationTitle(conv: ChatConversation, currentUserId: string): string {
    if (conv.title) return conv.title.replace(/^Chat com\s+/i, '').trim() || conv.title
    if (conv.type === 'support') return 'Suporte CliniGo'
    const others = conv.participants
        .filter(p => p.user_id !== currentUserId)
        .map(p => p.users?.full_name || 'Usuário')
    return others.join(', ') || 'Conversa'
}

export function ConversationList({
    conversations,
    selectedId,
    onSelect,
    onNewConversation,
    isLoading,
    isSuperAdmin = false,
    currentUserId,
    onlineUsers = new Set(),
    externalOpenNewChatSignal = 0,
}: ConversationListProps) {
    const [search, setSearch] = useState('')
    const [showNewChat, setShowNewChat] = useState(false)
    const [clinicUsers, setClinicUsers] = useState<Array<{ id: string; full_name: string; role: string }>>([])
    const [clinics, setClinics] = useState<Array<{ id: string; name: string }>>([])
    const [loadingUsers, setLoadingUsers] = useState(false)

    // Group creation state
    const [showNewGroupModal, setShowNewGroupModal] = useState(false)
    const [groupName, setGroupName] = useState('')
    const [groupSearch, setGroupSearch] = useState('')
    const [selectedGroupUsers, setSelectedGroupUsers] = useState<Set<string>>(new Set())

    const filtered = conversations.filter(c => {
        if (!search.trim()) return true
        const title = getConversationTitle(c, currentUserId).toLowerCase()
        const preview = (c.last_message_preview || '').toLowerCase()
        const q = search.trim().toLowerCase()
        return title.includes(q) || preview.includes(q)
    })

    const loadClinicUsers = async () => {
        setLoadingUsers(true)
        try {
            const supabase = createClient()
            const { data: profile } = await supabase
                .from('users')
                .select('clinic_id')
                .eq('id', currentUserId)
                .single()

            if (profile?.clinic_id) {
                const { data: users } = await supabase
                    .from('users')
                    .select('id, full_name, role')
                    .eq('clinic_id', profile.clinic_id)
                    .neq('id', currentUserId)
                    .eq('is_active', true)

                setClinicUsers(users || [])
            }

            if (isSuperAdmin) {
                const { data: allClinics } = await supabase
                    .from('clinics')
                    .select('id, name')
                    .eq('is_active', true)
                    .order('name')

                setClinics(allClinics || [])
            }
        } catch (error) {
            console.error('[Chat] Error loading users:', error)
        } finally {
            setLoadingUsers(false)
        }
    }

    useEffect(() => {
        if (externalOpenNewChatSignal > 0) {
            setShowNewChat(true)
            loadClinicUsers()
        }
    }, [externalOpenNewChatSignal])

    const handleToggleNewChat = () => {
        const next = !showNewChat
        setShowNewChat(next)
        if (next) loadClinicUsers()
    }

    const handleNewInternal = (userId: string, userName: string) => {
        const existing = conversations.find(c =>
            c.type === 'internal' &&
            c.participants.length <= 2 &&
            c.participants.some(p => p.user_id === userId)
        )
        if (existing) {
            onSelect(existing.id)
        } else {
            onNewConversation('internal', [userId], userName)
        }
        setShowNewChat(false)
    }

    const handleNewSupport = () => {
        const existing = conversations.find(c => c.type === 'support')
        if (existing) {
            onSelect(existing.id)
        } else {
            onNewConversation('support', [], 'Suporte CliniGo')
        }
        setShowNewChat(false)
    }

    const handleCreateGroup = () => {
        if (selectedGroupUsers.size === 0) return
        onNewConversation('internal', Array.from(selectedGroupUsers), groupName.trim() || 'Novo Grupo')
        setShowNewGroupModal(false)
        setShowNewChat(false)
        setSelectedGroupUsers(new Set())
        setGroupName('')
        setGroupSearch('')
    }

    const handleAdminToClinic = async (clinicId: string, clinicName: string) => {
        const supabase = createClient()
        const { data: clinicAdmins } = await supabase
            .from('users')
            .select('id')
            .eq('clinic_id', clinicId)
            .eq('role', 'CLINIC_ADMIN')
            .eq('is_active', true)

        const participantIds = clinicAdmins?.map(u => u.id) || []

        const existing = conversations.find(c =>
            c.type === 'admin_to_clinic' && c.clinic_id === clinicId
        )
        if (existing) {
            onSelect(existing.id)
        } else {
            onNewConversation('admin_to_clinic', participantIds, clinicName, clinicId)
        }
        setShowNewChat(false)
    }

    const filteredGroupUsers = clinicUsers.filter(user =>
        user.full_name.toLowerCase().includes(groupSearch.toLowerCase())
    )

    return (
        <>
            {/* Barra superior da lista (sem título duplicado) */}
            <div className="p-3 border-b border-border bg-card space-y-2.5 shrink-0">
                <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                        Conversas
                    </span>
                    <Button
                        type="button"
                        size="sm"
                        variant={showNewChat ? 'outline' : 'default'}
                        onClick={handleToggleNewChat}
                        className={cn(
                            'h-8 px-2.5 text-xs font-medium rounded-md gap-1 shadow-none',
                            !showNewChat && 'bg-primary hover:bg-primary/90 text-primary-foreground'
                        )}
                    >
                        {showNewChat ? (
                            <>
                                <X className="w-3.5 h-3.5" />
                                Fechar
                            </>
                        ) : (
                            <>
                                <Plus className="w-3.5 h-3.5" />
                                Nova
                            </>
                        )}
                    </Button>
                </div>

                {/* Busca */}
                <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                    <Input
                        type="text"
                        placeholder="Buscar conversa..."
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        className="h-9 pl-8 pr-3 text-xs rounded-md bg-background border-border"
                    />
                </div>
            </div>

            {/* Painel de Nova Conversa */}
            {showNewChat && (
                <div className="border-b border-border bg-muted/30 p-3 space-y-2 max-h-72 overflow-y-auto shrink-0">
                    <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider px-1">
                        Iniciar conversa
                    </p>

                    {!isSuperAdmin && (
                        <button
                            type="button"
                            onClick={handleNewSupport}
                            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md bg-card border border-border hover:bg-muted/50 transition-colors text-left"
                        >
                            <div className="w-8 h-8 rounded-md bg-muted border border-border text-foreground/80 flex items-center justify-center shrink-0">
                                <Headphones className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs font-medium text-foreground truncate">Suporte CliniGo</p>
                                <p className="text-[11px] text-muted-foreground truncate">Atendimento técnico</p>
                            </div>
                        </button>
                    )}

                    {!isSuperAdmin && clinicUsers.length > 0 && (
                        <button
                            type="button"
                            onClick={() => setShowNewGroupModal(true)}
                            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md bg-card border border-border hover:bg-muted/50 transition-colors text-left"
                        >
                            <div className="w-8 h-8 rounded-md bg-muted border border-border text-foreground/80 flex items-center justify-center shrink-0">
                                <Users className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs font-medium text-foreground truncate">Criar grupo</p>
                                <p className="text-[11px] text-muted-foreground truncate">Conversa com vários membros</p>
                            </div>
                        </button>
                    )}

                    {clinicUsers.length > 0 && (
                        <div className="pt-1 space-y-1">
                            <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider px-1">
                                Equipe da clínica
                            </p>
                            {clinicUsers.map(u => (
                                <button
                                    key={u.id}
                                    type="button"
                                    onClick={() => handleNewInternal(u.id, u.full_name)}
                                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md bg-card border border-border/70 hover:bg-muted/50 transition-colors text-left"
                                >
                                    <div className="w-8 h-8 rounded-md bg-muted border border-border text-foreground/80 flex items-center justify-center text-xs font-medium shrink-0">
                                        {getInitials(u.full_name)}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="text-xs font-medium text-foreground truncate">{u.full_name}</p>
                                        <p className="text-[11px] text-muted-foreground truncate">
                                            {formatRoleLabel(u.role)}
                                        </p>
                                    </div>
                                </button>
                            ))}
                        </div>
                    )}

                    {isSuperAdmin && clinics.length > 0 && (
                        <div className="pt-1 space-y-1">
                            <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider px-1">
                                Clínicas
                            </p>
                            {clinics.map(c => (
                                <button
                                    key={c.id}
                                    type="button"
                                    onClick={() => handleAdminToClinic(c.id, c.name)}
                                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md bg-card border border-border/70 hover:bg-muted/50 transition-colors text-left"
                                >
                                    <div className="w-8 h-8 rounded-md bg-muted border border-border text-foreground/80 flex items-center justify-center shrink-0">
                                        <Building2 className="w-4 h-4" />
                                    </div>
                                    <p className="text-xs font-medium text-foreground truncate">{c.name}</p>
                                </button>
                            ))}
                        </div>
                    )}

                    {loadingUsers && (
                        <div className="flex items-center justify-center py-3">
                            <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                        </div>
                    )}
                </div>
            )}

            {/* Lista de conversas */}
            <div className="flex-1 overflow-y-auto divide-y divide-border/60">
                {isLoading ? (
                    <div className="p-3 space-y-2">
                        {[1, 2, 3].map(i => (
                            <div key={i} className="animate-pulse flex items-center gap-2.5 p-2 rounded-md">
                                <div className="w-9 h-9 rounded-md bg-muted shrink-0" />
                                <div className="flex-1 space-y-1.5 min-w-0">
                                    <div className="h-3.5 bg-muted rounded w-2/3" />
                                    <div className="h-3 bg-muted/70 rounded w-full" />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-center p-6">
                        <div className="w-10 h-10 rounded-lg bg-muted border border-border flex items-center justify-center mb-2.5 text-muted-foreground">
                            <MessageSquare className="w-4 h-4" />
                        </div>
                        <p className="text-xs font-medium text-foreground">Nenhuma conversa encontrada</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                            Clique em Nova para iniciar um atendimento interno.
                        </p>
                    </div>
                ) : (
                    filtered.map(conv => {
                        const title = getConversationTitle(conv, currentUserId)
                        const isSelected = conv.id === selectedId
                        const isOtherOnline = conv.participants.some(
                            p => p.user_id !== currentUserId && onlineUsers.has(p.user_id)
                        )
                        const isGroup = conv.participants.length > 2

                        return (
                            <button
                                key={conv.id}
                                type="button"
                                onClick={() => onSelect(conv.id)}
                                className={cn(
                                    'w-full flex items-center gap-3 px-3.5 py-3 text-left transition-colors relative',
                                    isSelected
                                        ? 'bg-accent/60 border-l-2 border-l-primary'
                                        : 'hover:bg-muted/40 border-l-2 border-l-transparent'
                                )}
                            >
                                <div className="relative shrink-0">
                                    <div className="w-9 h-9 rounded-md bg-muted border border-border text-foreground/80 flex items-center justify-center text-xs font-medium">
                                        {conv.type === 'support' ? (
                                            <Headphones className="w-4 h-4 text-muted-foreground" />
                                        ) : conv.type === 'admin_to_clinic' ? (
                                            <Building2 className="w-4 h-4 text-muted-foreground" />
                                        ) : isGroup ? (
                                            <Users className="w-4 h-4 text-muted-foreground" />
                                        ) : (
                                            getInitials(title)
                                        )}
                                    </div>
                                    {isOtherOnline && (
                                        <span
                                            className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 rounded-full ring-2 ring-card"
                                            title="Online"
                                        />
                                    )}
                                </div>

                                <div className="flex-1 min-w-0">
                                    <div className="flex items-baseline justify-between gap-2">
                                        <p className={cn(
                                            'text-sm truncate',
                                            conv.unread_count > 0
                                                ? 'font-semibold text-foreground'
                                                : 'font-medium text-foreground/90'
                                        )}>
                                            {title}
                                        </p>
                                        <span className="text-[11px] text-muted-foreground tabular-nums shrink-0">
                                            {formatMessageTime(conv.last_message_at)}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2 mt-0.5">
                                        <p className={cn(
                                            'text-xs truncate',
                                            conv.unread_count > 0
                                                ? 'text-foreground font-medium'
                                                : 'text-muted-foreground'
                                        )}>
                                            {conv.last_message_preview || 'Nova conversa'}
                                        </p>
                                        {conv.unread_count > 0 && (
                                            <span className="shrink-0 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-semibold bg-primary text-primary-foreground rounded-full tabular-nums">
                                                {conv.unread_count > 9 ? '9+' : conv.unread_count}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </button>
                        )
                    })
                )}
            </div>

            {/* Modal de Novo Grupo */}
            <Dialog open={showNewGroupModal} onOpenChange={setShowNewGroupModal}>
                <DialogContent className="max-w-md w-[95vw] sm:w-full">
                    <DialogHeader>
                        <DialogTitle className="text-base font-semibold">Novo Grupo</DialogTitle>
                        <DialogDescription className="text-xs">
                            Crie um canal interno com vários membros da clínica.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-2">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-medium text-muted-foreground">Nome do grupo</Label>
                            <Input
                                type="text"
                                value={groupName}
                                onChange={(e) => setGroupName(e.target.value)}
                                placeholder="Ex: Equipe Recepção"
                                className="h-9 rounded-md text-sm"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-medium text-muted-foreground">Participantes</Label>
                            <div className="relative">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                                <Input
                                    type="text"
                                    value={groupSearch}
                                    onChange={(e) => setGroupSearch(e.target.value)}
                                    placeholder="Buscar por nome..."
                                    className="h-9 pl-8 rounded-md text-xs"
                                />
                            </div>
                            <div className="max-h-48 overflow-y-auto divide-y divide-border/60 border border-border rounded-md bg-card mt-2">
                                {filteredGroupUsers.length === 0 ? (
                                    <p className="text-xs text-muted-foreground text-center py-6">
                                        Nenhum usuário encontrado.
                                    </p>
                                ) : (
                                    filteredGroupUsers.map(user => (
                                        <label
                                            key={user.id}
                                            className="flex items-center gap-2.5 px-3 py-2.5 hover:bg-muted/40 cursor-pointer transition-colors"
                                        >
                                            <input
                                                type="checkbox"
                                                checked={selectedGroupUsers.has(user.id)}
                                                onChange={(e) => {
                                                    const next = new Set(selectedGroupUsers)
                                                    if (e.target.checked) next.add(user.id)
                                                    else next.delete(user.id)
                                                    setSelectedGroupUsers(next)
                                                }}
                                                className="h-4 w-4 rounded border-input accent-primary"
                                            />
                                            <div className="min-w-0">
                                                <p className="text-xs font-medium text-foreground truncate">{user.full_name}</p>
                                                <p className="text-[11px] text-muted-foreground">{formatRoleLabel(user.role)}</p>
                                            </div>
                                        </label>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>

                    <DialogFooter className="gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setShowNewGroupModal(false)}
                            className="h-9 rounded-md text-xs"
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            onClick={handleCreateGroup}
                            disabled={selectedGroupUsers.size === 0}
                            className="h-9 rounded-md text-xs bg-primary hover:bg-primary/90 text-primary-foreground"
                        >
                            Criar Grupo
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}
