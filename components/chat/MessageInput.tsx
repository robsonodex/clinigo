'use client'

import { useState, useRef, useEffect } from 'react'
import { Send, Paperclip, Mic, X, Image as ImageIcon, FileText, Square, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'

interface MessageInputProps {
    conversationId: string
    onSend: (content: string, messageType: string, attachmentData?: {
        url: string; name: string; size: number
    }) => void
}

export function MessageInput({ conversationId, onSend }: MessageInputProps) {
    const [text, setText] = useState('')
    const [isUploading, setIsUploading] = useState(false)
    const [isRecording, setIsRecording] = useState(false)
    const [recordingTime, setRecordingTime] = useState(0)
    const [showAttachMenu, setShowAttachMenu] = useState(false)
    const fileInputRef = useRef<HTMLInputElement>(null)
    const imageInputRef = useRef<HTMLInputElement>(null)
    const mediaRecorderRef = useRef<MediaRecorder | null>(null)
    const mediaStreamRef = useRef<MediaStream | null>(null)
    const chunksRef = useRef<Blob[]>([])
    const timerRef = useRef<NodeJS.Timeout | null>(null)
    const textareaRef = useRef<HTMLTextAreaElement>(null)

    useEffect(() => {
        return () => {
            if (timerRef.current) clearInterval(timerRef.current)
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
                mediaRecorderRef.current.onstop = null
                try { mediaRecorderRef.current.stop() } catch { /* noop */ }
            }
            if (mediaStreamRef.current) {
                mediaStreamRef.current.getTracks().forEach(track => track.stop())
                mediaStreamRef.current = null
            }
        }
    }, [])

    const handleSend = () => {
        if (!text.trim()) return
        onSend(text.trim(), 'text')
        setText('')
        if (textareaRef.current) {
            textareaRef.current.style.height = 'auto'
            textareaRef.current.focus()
        }
    }

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            handleSend()
        }
    }

    const uploadFile = async (file: File): Promise<{ url: string; name: string; size: number; type: string } | null> => {
        setIsUploading(true)
        try {
            const formData = new FormData()
            formData.append('file', file)
            formData.append('conversation_id', conversationId)

            const res = await fetch('/api/chat/upload', {
                method: 'POST',
                body: formData,
            })

            if (res.ok) {
                const result = await res.json()
                return result.data
            }
            toast.error('Não foi possível enviar o anexo.')
            return null
        } catch (error) {
            console.error('[Chat] Upload error:', error)
            toast.error('Erro ao enviar anexo.')
            return null
        } finally {
            setIsUploading(false)
        }
    }

    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>, type: 'image' | 'document') => {
        const file = e.target.files?.[0]
        if (!file) return
        setShowAttachMenu(false)

        const result = await uploadFile(file)
        if (result) {
            const msgType = type === 'image' ? 'image' : 'document'
            const label = type === 'image' ? 'Imagem enviada' : file.name
            onSend(label, msgType, {
                url: result.url,
                name: result.name,
                size: result.size,
            })
        }

        e.target.value = ''
    }

    const startRecording = async () => {
        try {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                toast.error('Seu navegador não suporta gravação de áudio.')
                return
            }

            const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
            mediaStreamRef.current = stream

            const types = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/aac']
            let mimeType = ''
            for (const t of types) {
                if (MediaRecorder.isTypeSupported(t)) {
                    mimeType = t
                    break
                }
            }

            const options = mimeType ? { mimeType } : undefined
            const mediaRecorder = new MediaRecorder(stream, options)

            chunksRef.current = []
            mediaRecorderRef.current = mediaRecorder

            mediaRecorder.ondataavailable = (e) => {
                if (e.data.size > 0) {
                    chunksRef.current.push(e.data)
                }
            }

            mediaRecorder.onstop = async () => {
                const blob = new Blob(chunksRef.current, { type: mediaRecorder.mimeType || 'audio/webm' })
                let ext = 'webm'
                if (mediaRecorder.mimeType.includes('ogg')) ext = 'ogg'
                else if (mediaRecorder.mimeType.includes('mp4')) ext = 'm4a'
                else if (mediaRecorder.mimeType.includes('aac')) ext = 'aac'

                const file = new File([blob], `audio_${Date.now()}.${ext}`, { type: blob.type })
                stream.getTracks().forEach(track => track.stop())

                const result = await uploadFile(file)
                if (result) {
                    onSend('Mensagem de áudio', 'audio', {
                        url: result.url,
                        name: result.name,
                        size: result.size,
                    })
                }
            }

            mediaRecorder.start(200)
            setIsRecording(true)
            setRecordingTime(0)

            timerRef.current = setInterval(() => {
                setRecordingTime(prev => prev + 1)
            }, 1000)
        } catch (error) {
            console.error('[Chat] Microphone error:', error)
            toast.error('Não foi possível acessar o microfone. Verifique as permissões do navegador.')
        }
    }

    const stopRecording = () => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop()
        }
        setIsRecording(false)
        if (timerRef.current) {
            clearInterval(timerRef.current)
            timerRef.current = null
        }
    }

    const cancelRecording = () => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.ondataavailable = null
            mediaRecorderRef.current.onstop = null
            mediaRecorderRef.current.stop()
            mediaRecorderRef.current.stream?.getTracks().forEach(track => track.stop())
        }
        chunksRef.current = []
        setIsRecording(false)
        if (timerRef.current) {
            clearInterval(timerRef.current)
            timerRef.current = null
        }
    }

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60)
        const secs = seconds % 60
        return `${mins}:${secs.toString().padStart(2, '0')}`
    }

    return (
        <div className="border-t border-border bg-card px-4 py-3 relative shrink-0">
            <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFileSelect(e, 'image')}
            />
            <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.csv"
                className="hidden"
                onChange={(e) => handleFileSelect(e, 'document')}
            />

            {isRecording ? (
                <div className="flex items-center gap-2.5">
                    <button
                        type="button"
                        onClick={cancelRecording}
                        className="w-9 h-9 flex items-center justify-center rounded-md border border-border text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors shrink-0"
                        title="Cancelar gravação"
                    >
                        <X className="w-4 h-4" />
                    </button>
                    <div className="flex-1 flex items-center gap-2.5 h-9 px-3 bg-destructive/5 border border-destructive/20 rounded-md">
                        <span className="w-2 h-2 rounded-full bg-destructive shrink-0" />
                        <span className="text-xs font-medium text-destructive tabular-nums">
                            Gravando áudio · {formatTime(recordingTime)}
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={stopRecording}
                        className="h-9 px-3 flex items-center justify-center gap-1.5 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-medium transition-colors shrink-0"
                        title="Enviar áudio"
                    >
                        <Square className="w-3.5 h-3.5" />
                        Enviar
                    </button>
                </div>
            ) : (
                <div className="flex items-end gap-2">
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => setShowAttachMenu(!showAttachMenu)}
                            className={cn(
                                'w-9 h-9 flex items-center justify-center rounded-md border transition-colors shrink-0',
                                showAttachMenu
                                    ? 'bg-accent border-primary/30 text-primary'
                                    : 'border-border text-muted-foreground hover:text-foreground hover:bg-muted'
                            )}
                            disabled={isUploading}
                            title="Anexar arquivo"
                        >
                            <Paperclip className="w-4 h-4" />
                        </button>

                        {showAttachMenu && (
                            <div className="absolute bottom-11 left-0 bg-card rounded-lg shadow-md border border-border py-1 w-40 z-20">
                                <button
                                    type="button"
                                    onClick={() => imageInputRef.current?.click()}
                                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors"
                                >
                                    <ImageIcon className="w-3.5 h-3.5 text-muted-foreground" />
                                    Foto
                                </button>
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors"
                                >
                                    <FileText className="w-3.5 h-3.5 text-muted-foreground" />
                                    Documento
                                </button>
                            </div>
                        )}
                    </div>

                    <div className="flex-1 min-w-0">
                        <textarea
                            ref={textareaRef}
                            value={text}
                            onChange={e => setText(e.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder="Escreva uma mensagem..."
                            className="block w-full min-h-[36px] resize-none border border-border rounded-md px-3 py-[7px] text-sm bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary max-h-32 leading-5"
                            rows={1}
                            onInput={(e) => {
                                const target = e.target as HTMLTextAreaElement
                                target.style.height = 'auto'
                                target.style.height = Math.max(36, Math.min(target.scrollHeight, 128)) + 'px'
                            }}
                        />
                    </div>

                    {isUploading ? (
                        <div className="w-9 h-9 flex items-center justify-center shrink-0">
                            <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                        </div>
                    ) : text.trim() ? (
                        <button
                            type="button"
                            onClick={handleSend}
                            className="w-9 h-9 flex items-center justify-center rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shrink-0"
                            title="Enviar mensagem"
                        >
                            <Send className="w-4 h-4" />
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={startRecording}
                            className="w-9 h-9 flex items-center justify-center rounded-md border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0"
                            title="Gravar áudio"
                        >
                            <Mic className="w-4 h-4" />
                        </button>
                    )}
                </div>
            )}
        </div>
    )
}
