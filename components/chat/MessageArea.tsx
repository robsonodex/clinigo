'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { MessageBubble } from './MessageBubble'
import { MessageInput } from './MessageInput'
import type { ChatConversation, ChatMessage } from './ChatLayout'
import { UserPlus, Search, MessageSquare, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { toast } from 'sonner'

interface MessageAreaProps {
    conversationId: string
    conversation: ChatConversation
    currentUserId: string
    onMessagesUpdated: () => void
    onlineUsers?: Set<string>
}

const ROLE_LABELS: Record<string, string> = {
    CLINIC_ADMIN: 'Administrador',
    DOCTOR: 'Profissional',
    RECEPTIONIST: 'Recepção',
    STAFF: 'Equipe',
    SUPER_ADMIN: 'Suporte',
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

export function MessageArea({
    conversationId,
    conversation,
    currentUserId,
    onMessagesUpdated,
    onlineUsers = new Set(),
}: MessageAreaProps) {
    const [messages, setMessages] = useState<ChatMessage[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [editingMessageId, setEditingMessageId] = useState<string | null>(null)
    const [editingContent, setEditingContent] = useState('')
    const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)
    const [isDeletingMessage, setIsDeletingMessage] = useState(false)

    // Add participants state
    const [showAddParticipants, setShowAddParticipants] = useState(false)
    const [availableUsers, setAvailableUsers] = useState<Array<{ id: string; full_name: string; role: string }>>([])
    const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set())
    const [searchAvailableUsers, setSearchAvailableUsers] = useState('')
    const [isAdding, setIsAdding] = useState(false)

    const scrollRef = useRef<HTMLDivElement>(null)
    const isFirstLoad = useRef(true)

    const scrollToBottom = useCallback((smooth = true) => {
        if (scrollRef.current) {
            scrollRef.current.scrollTo({
                top: scrollRef.current.scrollHeight,
                behavior: smooth ? 'smooth' : 'auto',
            })
        }
    }, [])

    const fetchMessages = useCallback(async () => {
        try {
            const res = await fetch(`/api/chat/conversations/${conversationId}/messages?limit=200`)
            if (res.ok) {
                const result = await res.json()
                setMessages(result.data || [])
                if (isFirstLoad.current) {
                    isFirstLoad.current = false
                    setTimeout(() => scrollToBottom(false), 50)
                }
            }
        } catch (error) {
            console.error('[Chat] Error loading messages:', error)
        } finally {
            setIsLoading(false)
        }
    }, [conversationId, scrollToBottom])

    useEffect(() => {
        isFirstLoad.current = true
        setIsLoading(true)
        setMessages([])
        fetchMessages()
    }, [conversationId, fetchMessages])

    useEffect(() => {
        const supabase = createClient()

        const channel = supabase
            .channel(`chat-messages-${conversationId}`)
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'chat_messages',
                    filter: `conversation_id=eq.${conversationId}`,
                },
                async (payload) => {
                    if (payload.eventType === 'INSERT') {
                        const { data: fullMessage } = await supabase
                            .from('chat_messages')
                            .select(`*, sender:sender_id(id, full_name, avatar_url, role)`)
                            .eq('id', (payload.new as ChatMessage).id)
                            .single()

                        if (fullMessage) {
                            setMessages(prev => {
                                if (prev.find(m => m.id === fullMessage.id)) return prev
                                return [...prev, fullMessage as ChatMessage]
                            })
                            setTimeout(() => scrollToBottom(true), 50)
                        }

                        if ((payload.new as ChatMessage).sender_id !== currentUserId) {
                            fetch(`/api/chat/conversations/${conversationId}/read`, { method: 'POST' }).catch(() => {})
                        }
                    } else if (payload.eventType === 'UPDATE') {
                        setMessages(prev =>
                            prev.map(m => m.id === (payload.new as ChatMessage).id
                                ? { ...m, ...(payload.new as Partial<ChatMessage>) }
                                : m
                            )
                        )
                    } else if (payload.eventType === 'DELETE') {
                        setMessages(prev =>
                            prev.filter(m => m.id !== (payload.old as { id: string }).id)
                        )
                    }
                }
            )
            .subscribe()

        return () => {
            supabase.removeChannel(channel)
        }
    }, [conversationId, currentUserId, scrollToBottom])

    const handleSendMessage = async (content: string, messageType: string, attachmentData?: {
        url: string; name: string; size: number
    }) => {
        try {
            const body: Record<string, unknown> = { content, message_type: messageType }
            if (attachmentData) {
                body.attachment_url = attachmentData.url
                body.attachment_name = attachmentData.name
                body.attachment_size = attachmentData.size
            }

            const res = await fetch(`/api/chat/conversations/${conversationId}/messages`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            })

            if (res.ok) {
                onMessagesUpdated()
                setTimeout(() => scrollToBottom(true), 100)
            }
        } catch (error) {
            console.error('[Chat] Error sending message:', error)
            toast.error('Erro ao enviar mensagem.')
        }
    }

    const handleEditMessage = async (messageId: string, newContent: string) => {
        try {
            const res = await fetch(`/api/chat/messages/${messageId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ content: newContent }),
            })
            if (res.ok) {
                setEditingMessageId(null)
                setEditingContent('')
                fetchMessages()
            }
        } catch (error) {
            console.error('[Chat] Error editing message:', error)
            toast.error('Erro ao editar mensagem.')
        }
    }

    const confirmDeleteMessage = async () => {
        if (!pendingDeleteId) return
        setIsDeletingMessage(true)
        try {
            const res = await fetch(`/api/chat/messages/${pendingDeleteId}`, { method: 'DELETE' })
            if (res.ok) {
                setMessages(prev =>
                    prev.map(m => m.id === pendingDeleteId ? { ...m, is_deleted: true, content: null } : m)
                )
                onMessagesUpdated()
                setPendingDeleteId(null)
            } else {
                toast.error('Não foi possível excluir a mensagem.')
            }
        } catch (error) {
            console.error('[Chat] Error deleting message:', error)
            toast.error('Erro ao excluir mensagem.')
        } finally {
            setIsDeletingMessage(false)
        }
    }

    const startEditing = (message: ChatMessage) => {
        setEditingMessageId(message.id)
        setEditingContent(message.content || '')
    }

    const cancelEditing = () => {
        setEditingMessageId(null)
        setEditingContent('')
    }

    const loadAvailableUsers = async () => {
        try {
            const supabase = createClient()
            const { data: profile } = await supabase
                .from('users')
                .select('clinic_id')
                .eq('id', currentUserId)
                .single()

            if (profile?.clinic_id) {
                const currentParticipantIds = conversation.participants.map(p => p.user_id)
                const { data: users } = await supabase
                    .from('users')
                    .select('id, full_name, role')
                    .eq('clinic_id', profile.clinic_id)
                    .eq('is_active', true)

                if (users) {
                    setAvailableUsers(users.filter(u => !currentParticipantIds.includes(u.id)))
                }
            }
        } catch (error) {
            console.error('[Chat] Error loading users:', error)
        }
    }

    const handleAddParticipants = async () => {
        if (selectedUsers.size === 0) return
        setIsAdding(true)
        try {
            const res = await fetch(`/api/chat/conversations/${conversationId}/participants`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ participant_ids: Array.from(selectedUsers) })
            })
            if (res.ok) {
                setShowAddParticipants(false)
                setSelectedUsers(new Set())
                onMessagesUpdated()
                toast.success('Participantes adicionados.')
            } else {
                toast.error('Erro ao adicionar participantes.')
            }
        } catch (error) {
            console.error('[Chat] Error adding participants:', error)
            toast.error('Erro ao adicionar participantes.')
        } finally {
            setIsAdding(false)
        }
    }

    const otherNames = conversation.participants
        .filter(p => p.user_id !== currentUserId)
        .map(p => p.users?.full_name || 'Usuário')

    const isOtherOnline = conversation.participants.some(
        p => p.user_id !== currentUserId && onlineUsers.has(p.user_id)
    )

    const rawTitle = conversation.title || otherNames.join(', ') || 'Conversa'
    const title = rawTitle.replace(/^Chat com\s+/i, '').trim() || 'Conversa'
    const headerSubtitle = otherNames.length > 0
        ? `${isOtherOnline ? 'Online · ' : ''}Você e ${otherNames.join(', ')}`
        : 'Conversa'

    const filteredAvailableUsers = availableUsers.filter(user =>
        user.full_name.toLowerCase().includes(searchAvailableUsers.toLowerCase())
    )

    return (
        <div className="flex-1 flex flex-col min-h-0">
            {/* Cabeçalho da conversa */}
            <div className="hidden md:flex items-center justify-between gap-3 px-5 py-3 border-b border-border bg-card shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="relative shrink-0">
                        <div className="w-8 h-8 rounded-md bg-muted border border-border text-foreground/80 flex items-center justify-center text-xs font-medium">
                            {getInitials(title)}
                        </div>
                        {isOtherOnline && (
                            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-card" />
                        )}
                    </div>
                    <div className="min-w-0">
                        <h3 className="font-semibold text-foreground text-sm truncate">{title}</h3>
                        <p className="text-xs text-muted-foreground truncate">
                            {headerSubtitle}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    {conversation.type === 'internal' && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                                setShowAddParticipants(true)
                                loadAvailableUsers()
                            }}
                            className="h-8 px-2.5 text-xs font-medium rounded-md gap-1.5 shadow-none"
                            title="Adicionar Participantes"
                        >
                            <UserPlus className="w-3.5 h-3.5 text-muted-foreground" />
                            <span>Participantes</span>
                        </Button>
                    )}
                    {conversation.type === 'support' && (
                        <Badge variant="outline" className="text-[11px] font-medium bg-amber-50 text-amber-800 border-amber-200">
                            Suporte
                        </Badge>
                    )}
                    {conversation.type === 'admin_to_clinic' && (
                        <Badge variant="outline" className="text-[11px] font-medium bg-accent text-primary border-primary/20">
                            Administração
                        </Badge>
                    )}
                </div>
            </div>

            {/* Lista de mensagens */}
            <div
                ref={scrollRef}
                className="flex-1 overflow-y-auto px-5 py-4 space-y-1.5"
            >
                {isLoading ? (
                    <div className="flex items-center justify-center h-full">
                        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                    </div>
                ) : messages.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-center p-6">
                        <div className="w-10 h-10 rounded-lg bg-muted border border-border flex items-center justify-center mb-2.5 text-muted-foreground">
                            <MessageSquare className="w-4 h-4" />
                        </div>
                        <p className="text-sm font-medium text-foreground">Nenhuma mensagem ainda</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Escreva abaixo para iniciar a conversa com a equipe.
                        </p>
                    </div>
                ) : (
                    messages.map((msg, idx) => {
                        const prevMsg = idx > 0 ? messages[idx - 1] : null
                        const showAvatar = !prevMsg || prevMsg.sender_id !== msg.sender_id ||
                            (new Date(msg.created_at).getTime() - new Date(prevMsg.created_at).getTime()) > 300000

                        return (
                            <MessageBubble
                                key={msg.id}
                                message={msg}
                                isOwn={msg.sender_id === currentUserId}
                                showAvatar={showAvatar}
                                isEditing={editingMessageId === msg.id}
                                editContent={editingContent}
                                onEditContentChange={setEditingContent}
                                onStartEdit={() => startEditing(msg)}
                                onSaveEdit={() => handleEditMessage(msg.id, editingContent)}
                                onCancelEdit={cancelEditing}
                                onDelete={() => setPendingDeleteId(msg.id)}
                            />
                        )
                    })
                )}
            </div>

            {/* Composer */}
            <MessageInput
                conversationId={conversationId}
                onSend={handleSendMessage}
            />

            {/* Modal de confirmação de exclusão de mensagem */}
            <Dialog open={Boolean(pendingDeleteId)} onOpenChange={(open) => !open && setPendingDeleteId(null)}>
                <DialogContent className="max-w-sm w-[95vw] sm:w-full">
                    <DialogHeader>
                        <DialogTitle className="text-base font-semibold">Excluir mensagem?</DialogTitle>
                        <DialogDescription className="text-xs">
                            A mensagem será marcada como apagada para os participantes da conversa.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setPendingDeleteId(null)}
                            disabled={isDeletingMessage}
                            className="h-9 rounded-md text-xs"
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            onClick={confirmDeleteMessage}
                            disabled={isDeletingMessage}
                            className="h-9 rounded-md text-xs"
                        >
                            {isDeletingMessage ? 'Excluindo...' : 'Excluir'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal de adicionar participantes */}
            <Dialog open={showAddParticipants} onOpenChange={setShowAddParticipants}>
                <DialogContent className="max-w-md w-[95vw] sm:w-full">
                    <DialogHeader>
                        <DialogTitle className="text-base font-semibold">Adicionar Participantes</DialogTitle>
                        <DialogDescription className="text-xs">
                            Selecione os membros da clínica para incluir nesta conversa.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-3 py-2">
                        <div className="relative">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                            <Input
                                type="text"
                                value={searchAvailableUsers}
                                onChange={(e) => setSearchAvailableUsers(e.target.value)}
                                placeholder="Buscar por nome..."
                                className="h-9 pl-8 rounded-md text-xs"
                            />
                        </div>

                        <div className="max-h-56 overflow-y-auto divide-y divide-border/60 border border-border rounded-md bg-card">
                            {filteredAvailableUsers.length === 0 ? (
                                <p className="text-xs text-muted-foreground text-center py-6">
                                    Nenhum usuário disponível para adicionar.
                                </p>
                            ) : (
                                filteredAvailableUsers.map(user => (
                                    <label
                                        key={user.id}
                                        className="flex items-center gap-2.5 px-3 py-2.5 hover:bg-muted/40 cursor-pointer transition-colors"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={selectedUsers.has(user.id)}
                                            onChange={(e) => {
                                                const next = new Set(selectedUsers)
                                                if (e.target.checked) next.add(user.id)
                                                else next.delete(user.id)
                                                setSelectedUsers(next)
                                            }}
                                            className="h-4 w-4 rounded border-input accent-primary"
                                        />
                                        <div className="min-w-0">
                                            <p className="text-xs font-medium text-foreground truncate">{user.full_name}</p>
                                            <p className="text-[11px] text-muted-foreground">
                                                {ROLE_LABELS[(user.role || '').toUpperCase()] || (user.role || '').replace(/_/g, ' ').toLowerCase()}
                                            </p>
                                        </div>
                                    </label>
                                ))
                            )}
                        </div>
                    </div>

                    <DialogFooter className="gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setShowAddParticipants(false)}
                            className="h-9 rounded-md text-xs"
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            onClick={handleAddParticipants}
                            disabled={selectedUsers.size === 0 || isAdding}
                            className="h-9 rounded-md text-xs bg-primary hover:bg-primary/90 text-primary-foreground"
                        >
                            {isAdding ? 'Adicionando...' : 'Adicionar Selecionados'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
