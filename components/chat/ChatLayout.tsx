'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/lib/hooks/use-auth'
import { ConversationList } from './ConversationList'
import { MessageArea } from './MessageArea'
import { Button } from '@/components/ui/button'
import { MessageSquare, ArrowLeft, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface ChatConversation {
    id: string
    clinic_id: string | null
    type: 'internal' | 'admin_to_clinic' | 'support'
    title: string | null
    created_by: string
    last_message_at: string
    last_message_preview: string | null
    created_at: string
    unread_count: number
    participants: Array<{
        user_id: string
        role: string
        users: { full_name: string; avatar_url: string | null; role: string } | null
    }>
}

export interface ChatMessage {
    id: string
    conversation_id: string
    sender_id: string
    content: string | null
    message_type: 'text' | 'image' | 'document' | 'audio'
    attachment_url: string | null
    attachment_name: string | null
    attachment_size: number | null
    is_edited: boolean
    is_deleted: boolean
    edited_at: string | null
    created_at: string
    sender: {
        id: string
        full_name: string
        avatar_url: string | null
        role: string
    } | null
}

interface ChatLayoutProps {
    isSuperAdmin?: boolean
    clinicFilter?: string | null
}

export function ChatLayout({ isSuperAdmin = false, clinicFilter }: ChatLayoutProps) {
    const { profile } = useAuth()
    const [conversations, setConversations] = useState<ChatConversation[]>([])
    const [selectedConversation, setSelectedConversation] = useState<string | null>(null)
    const [isLoading, setIsLoading] = useState(true)
    const [showMobileMessages, setShowMobileMessages] = useState(false)
    const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set())
    const [newChatTrigger, setNewChatTrigger] = useState(0)
    const notificationSoundRef = useRef<HTMLAudioElement | null>(null)

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const audio = new Audio('data:audio/wav;base64,UklGRl4FAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YToFAACAgICAgICAgICAgICAgICAgICBgYOEhoiKjI2Oj5CRkZGRkZCPjo2MioiGhIKBgH9+fXx7e3t7fH1+f4GCg4WGiImLjI2Oj5CQkZGRkJCPjo2MioiGhIKBgH9+fXx7e3t7fH1+gIGDhIaIiouMjY6PkJCRkZGQkI+OjYuKiIaEgoGAf359fHt7e3t8fX5/gYKDhYaIiYuMjY6Pj5CQkJGQkI+OjYyKiIaEgoGAf359fHt7e3t8fX6AgYOEhoiJi4yNjo+QkJCRkZCQj46NjIqIhoSCgYB/fn18e3t7e3x9fn+BgoSFhoiJi4yNjo+PkJCQkZCQj46NjIqIhoSCgYB/fn18e3t7')
            audio.volume = 0.3
            notificationSoundRef.current = audio
        }
    }, [])

    const fetchConversations = useCallback(async () => {
        try {
            let url = '/api/chat/conversations'
            if (clinicFilter) {
                url += `?clinic_id=${clinicFilter}`
            }
            const res = await fetch(url)
            if (res.ok) {
                const result = await res.json()
                setConversations(result.data || [])
            }
        } catch (error) {
            console.error('[Chat] Error loading conversations:', error)
        } finally {
            setIsLoading(false)
        }
    }, [clinicFilter])

    useEffect(() => {
        fetchConversations()
    }, [fetchConversations])

    // Selecionar conversa automaticamente quando vindo via ?conversation=<id> (ex.: notificação)
    useEffect(() => {
        if (typeof window === 'undefined' || selectedConversation || conversations.length === 0) return
        const convParam = new URLSearchParams(window.location.search).get('conversation')
        if (convParam && conversations.some(c => c.id === convParam)) {
            setSelectedConversation(convParam)
            setShowMobileMessages(true)
        }
    }, [conversations, selectedConversation])

    useEffect(() => {
        const supabase = createClient()

        const channel = supabase
            .channel('chat-realtime')
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'chat_messages',
                },
                (payload) => {
                    const newMessage = payload.new as ChatMessage
                    if (newMessage.sender_id !== profile?.id) {
                        notificationSoundRef.current?.play().catch(() => {})
                    }
                    fetchConversations()
                }
            )
            .subscribe()

        return () => {
            supabase.removeChannel(channel)
        }
    }, [profile?.id, fetchConversations])

    useEffect(() => {
        if (!profile?.id || !profile?.clinic_id) return

        const supabase = createClient()
        const presenceChannel = supabase.channel(`presence:clinic:${profile.clinic_id}`, {
            config: { presence: { key: profile.id } },
        })

        presenceChannel
            .on('presence', { event: 'sync' }, () => {
                const state = presenceChannel.presenceState()
                const ids = new Set<string>(Object.keys(state))
                setOnlineUsers(ids)
            })
            .on('presence', { event: 'join' }, ({ key }) => {
                setOnlineUsers(prev => new Set([...prev, key]))
            })
            .on('presence', { event: 'leave' }, ({ key }) => {
                setOnlineUsers(prev => {
                    const next = new Set(prev)
                    next.delete(key)
                    return next
                })
            })
            .subscribe(async (status) => {
                if (status === 'SUBSCRIBED') {
                    await presenceChannel.track({
                        user_id: profile.id,
                        online_at: new Date().toISOString(),
                    })
                }
            })

        return () => {
            supabase.removeChannel(presenceChannel)
        }
    }, [profile?.id, profile?.clinic_id])

    const handleSelectConversation = (id: string) => {
        setSelectedConversation(id)
        setShowMobileMessages(true)

        fetch(`/api/chat/conversations/${id}/read`, { method: 'POST' }).catch(() => {})

        setConversations(prev =>
            prev.map(c => c.id === id ? { ...c, unread_count: 0 } : c)
        )
    }

    const handleBackToList = () => {
        setShowMobileMessages(false)
        setSelectedConversation(null)
    }

    const handleNewConversation = async (type: string, participantIds: string[], title?: string, clinicId?: string) => {
        try {
            const res = await fetch('/api/chat/conversations', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type,
                    participant_ids: participantIds,
                    title,
                    clinic_id: clinicId,
                }),
            })
            if (res.ok) {
                const result = await res.json()
                await fetchConversations()
                setSelectedConversation(result.data.id)
                setShowMobileMessages(true)
            }
        } catch (error) {
            console.error('[Chat] Error creating conversation:', error)
        }
    }

    const selectedConvData = conversations.find(c => c.id === selectedConversation)

    return (
        <div className="flex w-full h-[calc(100vh-11.5rem)] min-h-[500px] bg-card rounded-xl border border-border overflow-hidden">
            {/* Lista de conversas */}
            <div className={cn(
                'w-full md:w-80 md:max-w-80 md:shrink-0 border-r border-border flex flex-col bg-card',
                showMobileMessages ? 'hidden md:flex' : 'flex'
            )}>
                <ConversationList
                    conversations={conversations}
                    selectedId={selectedConversation}
                    onSelect={handleSelectConversation}
                    onNewConversation={handleNewConversation}
                    isLoading={isLoading}
                    isSuperAdmin={isSuperAdmin}
                    currentUserId={profile?.id || ''}
                    onlineUsers={onlineUsers}
                    externalOpenNewChatSignal={newChatTrigger}
                />
            </div>

            {/* Área de mensagens */}
            <div className={cn(
                'flex-1 flex flex-col min-w-0 bg-muted/20',
                !showMobileMessages ? 'hidden md:flex' : 'flex'
            )}>
                {selectedConversation && selectedConvData ? (
                    <>
                        {/* Cabeçalho mobile */}
                        <div className="md:hidden flex items-center gap-2.5 px-3 py-2.5 border-b border-border bg-card sticky top-0 z-20">
                            <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                onClick={handleBackToList}
                                className="h-9 w-9 rounded-md shrink-0"
                                title="Voltar"
                            >
                                <ArrowLeft className="w-4 h-4" />
                            </Button>
                            <span className="font-medium text-sm text-foreground truncate">
                                {selectedConvData.title ||
                                    selectedConvData.participants
                                        .filter(p => p.user_id !== profile?.id)
                                        .map(p => p.users?.full_name || 'Usuário')
                                        .join(', ') ||
                                    'Conversa'}
                            </span>
                        </div>
                        <MessageArea
                            conversationId={selectedConversation}
                            conversation={selectedConvData}
                            currentUserId={profile?.id || ''}
                            onMessagesUpdated={fetchConversations}
                            onlineUsers={onlineUsers}
                        />
                    </>
                ) : (
                    <div className="flex-1 flex items-center justify-center p-8">
                        <div className="text-center max-w-xs space-y-3">
                            <div className="w-11 h-11 mx-auto rounded-lg bg-muted border border-border flex items-center justify-center text-muted-foreground">
                                <MessageSquare className="w-5 h-5" />
                            </div>
                            <div className="space-y-1">
                                <p className="text-sm font-semibold text-foreground">
                                    Nenhuma conversa selecionada
                                </p>
                                <p className="text-xs text-muted-foreground leading-relaxed">
                                    Selecione um contato na lista ao lado ou inicie uma nova conversa com sua equipe.
                                </p>
                            </div>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setNewChatTrigger((n) => n + 1)}
                                className="h-8 px-3 text-xs font-medium rounded-md gap-1.5"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                Nova conversa
                            </Button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}
