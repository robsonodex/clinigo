'use client'

import { useState } from 'react'
import { Check, Pencil, Trash2, Copy, Download, X } from 'lucide-react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { cn } from '@/lib/utils'
import type { ChatMessage } from './ChatLayout'

interface MessageBubbleProps {
    message: ChatMessage
    isOwn: boolean
    showAvatar: boolean
    isEditing: boolean
    editContent: string
    onEditContentChange: (content: string) => void
    onStartEdit: () => void
    onSaveEdit: () => void
    onCancelEdit: () => void
    onDelete: () => void
}

function getInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean)
    if (parts.length === 0) return 'US'
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function MessageBubble({
    message,
    isOwn,
    showAvatar,
    isEditing,
    editContent,
    onEditContentChange,
    onStartEdit,
    onSaveEdit,
    onCancelEdit,
    onDelete,
}: MessageBubbleProps) {
    const [showActions, setShowActions] = useState(false)

    if (message.is_deleted) {
        return (
            <div className={cn('flex', isOwn ? 'justify-end' : 'justify-start', !showAvatar && !isOwn && 'ml-10')}>
                <div className="px-3 py-1.5 rounded-md bg-muted/60 border border-border/60 text-muted-foreground text-xs italic max-w-xs">
                    Mensagem apagada
                </div>
            </div>
        )
    }

    const time = format(new Date(message.created_at), 'HH:mm', { locale: ptBR })
    const senderName = message.sender?.full_name || 'Usuário'
    const initials = getInitials(senderName)

    const renderContent = () => {
        if (isEditing) {
            return (
                <div className="space-y-2 min-w-[200px]">
                    <textarea
                        value={editContent}
                        onChange={e => onEditContentChange(e.target.value)}
                        className="w-full text-xs resize-none border border-border bg-background text-foreground rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-primary"
                        rows={2}
                        autoFocus
                        onKeyDown={e => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault()
                                onSaveEdit()
                            }
                            if (e.key === 'Escape') onCancelEdit()
                        }}
                    />
                    <div className="flex items-center gap-1 justify-end">
                        <button
                            type="button"
                            onClick={onCancelEdit}
                            className="p-1 rounded text-primary-foreground/80 hover:bg-white/10"
                            title="Cancelar"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={onSaveEdit}
                            className="p-1 rounded text-primary-foreground hover:bg-white/15"
                            title="Salvar"
                        >
                            <Check className="w-3.5 h-3.5" />
                        </button>
                    </div>
                </div>
            )
        }

        switch (message.message_type) {
            case 'image':
                return (
                    <div className="py-0.5">
                        {message.attachment_url && (
                            <a
                                href={message.attachment_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block overflow-hidden rounded-md border border-border/40"
                            >
                                <img
                                    src={message.attachment_url}
                                    alt={message.attachment_name || 'Imagem'}
                                    className="max-w-[280px] w-full rounded-md cursor-pointer object-cover"
                                    loading="lazy"
                                />
                            </a>
                        )}
                    </div>
                )

            case 'document':
                return (
                    <a
                        href={message.attachment_url || '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(
                            'flex items-center gap-2.5 p-2.5 rounded-md border transition-colors max-w-xs',
                            isOwn
                                ? 'bg-white/10 border-white/20 hover:bg-white/15 text-primary-foreground'
                                : 'bg-muted/40 border-border hover:bg-muted text-foreground'
                        )}
                    >
                        <div className={cn(
                            'w-8 h-8 rounded-md flex items-center justify-center shrink-0',
                            isOwn ? 'bg-white/15 text-primary-foreground' : 'bg-background border border-border text-muted-foreground'
                        )}>
                            <Download className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium truncate">
                                {message.attachment_name || 'Documento'}
                            </p>
                            {message.attachment_size && (
                                <p className="text-[11px] opacity-75 tabular-nums">
                                    {(message.attachment_size / 1024).toFixed(0)} KB
                                </p>
                            )}
                        </div>
                    </a>
                )

            case 'audio':
                return (
                    <div className={cn(
                        'min-w-[230px] p-2 rounded-md border flex items-center gap-2',
                        isOwn
                            ? 'bg-white/10 border-white/15 text-primary-foreground'
                            : 'bg-muted/40 border-border text-foreground'
                    )}>
                        {message.attachment_url && (
                            <audio controls className="w-full h-8" preload="metadata">
                                <source src={message.attachment_url} />
                                Seu navegador não suporta áudio.
                            </audio>
                        )}
                    </div>
                )

            default:
                return (
                    <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                        {message.content}
                    </p>
                )
        }
    }

    return (
        <div
            className={cn(
                'flex gap-2.5 group relative',
                isOwn ? 'justify-end' : 'justify-start',
                showAvatar ? 'mt-3' : 'mt-1'
            )}
            onMouseEnter={() => setShowActions(true)}
            onMouseLeave={() => setShowActions(false)}
        >
            {!isOwn && showAvatar && (
                <div className="w-8 h-8 rounded-md bg-muted border border-border flex items-center justify-center text-foreground/80 text-xs font-medium shrink-0 mt-0.5">
                    {initials}
                </div>
            )}
            {!isOwn && !showAvatar && <div className="w-8 shrink-0" />}

            <div className={cn('max-w-[72%] min-w-[96px]', isOwn && 'order-first')}>
                {!isOwn && showAvatar && (
                    <p className="text-[11px] font-medium text-muted-foreground mb-1 ml-0.5">
                        {senderName}
                    </p>
                )}

                <div className="relative">
                    <div
                        className={cn(
                            'rounded-lg px-3.5 py-2 relative',
                            isOwn
                                ? 'bg-primary text-primary-foreground rounded-tr-none'
                                : 'bg-card border border-border text-foreground rounded-tl-none'
                        )}
                    >
                        {renderContent()}

                        <div className={cn(
                            'flex items-center gap-1 mt-1 justify-end select-none tabular-nums',
                            isOwn ? 'text-primary-foreground/75' : 'text-muted-foreground'
                        )}>
                            {message.is_edited && (
                                <span className="text-[10px] italic">editado</span>
                            )}
                            <span className="text-[10px]">{time}</span>
                        </div>
                    </div>

                    {showActions && isOwn && !isEditing && !message.is_deleted && (
                        <div className="absolute top-1/2 -translate-y-1/2 right-full mr-2 flex items-center gap-0.5 bg-card border border-border rounded-md shadow-sm p-0.5 z-10">
                            {message.message_type === 'text' && (
                                <button
                                    type="button"
                                    onClick={onStartEdit}
                                    className="w-7 h-7 flex items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                    title="Editar"
                                >
                                    <Pencil className="w-3.5 h-3.5" />
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => {
                                    if (message.content) {
                                        navigator.clipboard.writeText(message.content)
                                    }
                                }}
                                className="w-7 h-7 flex items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                title="Copiar"
                            >
                                <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                                type="button"
                                onClick={onDelete}
                                className="w-7 h-7 flex items-center justify-center rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                                title="Excluir"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
