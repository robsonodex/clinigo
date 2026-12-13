'use client'

/**
 * PatientArrivalPopup
 * Alerta visual e sonoro em tempo real (não bloqueante) para o profissional
 * assim que a recepção ou o terminal realiza o check-in de um paciente.
 * Segue o padrão editorial do CliniGo (semelhante ao SessionGuardProvider),
 * sem capturar foco de teclado nem interromper a digitação em prontuários.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/lib/hooks/use-auth'
import {
    ArrowRight,
    Check,
    ChevronLeft,
    ChevronRight,
    Clock,
    DoorOpen,
    FileText,
    Minus,
    ScanFace,
    UserCheck,
    Volume2,
    VolumeX,
} from 'lucide-react'
import type { PatientArrivalPayload, PatientArrivalSource } from '@/lib/realtime/patient-arrival'

const SOUND_MUTED_STORAGE_KEY = 'clinigo_arrival_sound_muted'

function formatSourceLabel(source: PatientArrivalSource): string {
    switch (source) {
        case 'reception':
            return 'Check-in na recepção'
        case 'qr':
            return 'Leitura de QR Code'
        case 'facial_reception':
            return 'Biometria facial na recepção'
        case 'kiosk':
            return 'Terminal de sala'
        case 'walk_in':
            return 'Encaixe na recepção'
        default:
            return 'Recepção'
    }
}

function formatWaitDuration(arrivedAt: string, nowMs: number): string {
    const arrivedMs = new Date(arrivedAt).getTime()
    if (Number.isNaN(arrivedMs)) return 'Agora mesmo'
    const diffMinutes = Math.max(0, Math.floor((nowMs - arrivedMs) / 60000))
    if (diffMinutes < 1) return 'Agora mesmo'
    if (diffMinutes === 1) return 'Há 1 min'
    if (diffMinutes < 60) return `Há ${diffMinutes} min`
    const hours = Math.floor(diffMinutes / 60)
    const mins = diffMinutes % 60
    return mins > 0 ? `Há ${hours}h ${mins}min` : `Há ${hours}h`
}

function playSoftArrivalChime(): void {
    try {
        if (typeof window === 'undefined') return
        const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!AudioCtx) return

        const ctx = new AudioCtx()
        const now = ctx.currentTime

        // Dois tons suaves (D5 -> A5) com volume moderado para ambientes sensíveis
        const notes = [
            { freq: 587.33, start: now, duration: 0.22 },
            { freq: 880.0, start: now + 0.14, duration: 0.3 },
        ]

        for (const note of notes) {
            const osc = ctx.createOscillator()
            const gain = ctx.createGain()
            osc.type = 'sine'
            osc.frequency.setValueAtTime(note.freq, note.start)

            gain.gain.setValueAtTime(0.0001, note.start)
            gain.gain.exponentialRampToValueAtTime(0.065, note.start + 0.03)
            gain.gain.exponentialRampToValueAtTime(0.0001, note.start + note.duration)

            osc.connect(gain)
            gain.connect(ctx.destination)
            osc.start(note.start)
            osc.stop(note.start + note.duration + 0.02)
        }

        setTimeout(() => {
            ctx.close().catch(() => {})
        }, 700)
    } catch {
        // Autoplay ou Web Audio indisponível no navegador atual
    }
}

export function PatientArrivalPopup() {
    const { profile } = useAuth()
    const router = useRouter()

    const [arrivals, setArrivals] = useState<PatientArrivalPayload[]>([])
    const [activeIndex, setActiveIndex] = useState(0)
    const [minimized, setMinimized] = useState(false)
    const [soundMuted, setSoundMuted] = useState(false)
    const [nowMs, setNowMs] = useState<number>(() => Date.now())

    const soundMutedRef = useRef(false)

    // Carregar preferência de som do navegador
    useEffect(() => {
        try {
            const saved = window.localStorage.getItem(SOUND_MUTED_STORAGE_KEY)
            const muted = saved === '1'
            setSoundMuted(muted)
            soundMutedRef.current = muted
        } catch {
            /* ignore */
        }
    }, [])

    const toggleSoundMuted = useCallback(() => {
        setSoundMuted((prev) => {
            const next = !prev
            soundMutedRef.current = next
            try {
                window.localStorage.setItem(SOUND_MUTED_STORAGE_KEY, next ? '1' : '0')
            } catch {
                /* ignore */
            }
            return next
        })
    }, [])

    // Atualizar relógio de espera somente quando houver chegadas pendentes
    useEffect(() => {
        if (arrivals.length === 0) return
        setNowMs(Date.now())
        const interval = setInterval(() => {
            setNowMs(Date.now())
        }, 30000)
        return () => clearInterval(interval)
    }, [arrivals.length])

    // Assinatura Realtime exclusiva do profissional dentro da sua clínica
    useEffect(() => {
        if (!profile?.id || !profile?.clinic_id) return
        const eligibleRoles = ['DOCTOR', 'CLINIC_ADMIN']
        if (!eligibleRoles.includes(profile.role)) return

        const supabase = createClient()
        const channelName = `therapist-arrivals:${profile.clinic_id}:${profile.id}`

        const channel = supabase
            .channel(channelName)
            .on('broadcast', { event: 'patient_arrived' }, (message) => {
                const payload = message?.payload as PatientArrivalPayload | undefined
                if (!payload || !payload.id || !payload.patient_name) return

                setArrivals((prev) => {
                    const filtered = prev.filter((item) => item.id !== payload.id)
                    return [payload, ...filtered].slice(0, 10)
                })
                setActiveIndex(0)
                setMinimized(false)
                setNowMs(Date.now())

                if (!soundMutedRef.current) {
                    playSoftArrivalChime()
                }

                // Notificação nativa do sistema operacional quando a aba está em segundo plano
                try {
                    if (
                        typeof document !== 'undefined' &&
                        document.hidden &&
                        typeof Notification !== 'undefined' &&
                        Notification.permission === 'granted'
                    ) {
                        const timeSuffix = payload.scheduled_time
                            ? ` (${payload.scheduled_time})`
                            : ''
                        const browserNotif = new Notification('Paciente aguardando na recepção', {
                            body: `${payload.patient_name}${timeSuffix}`,
                            tag: payload.id,
                        })
                        browserNotif.onclick = () => {
                            window.focus()
                            browserNotif.close()
                        }
                    }
                } catch {
                    /* ignore */
                }
            })
            .subscribe()

        return () => {
            supabase.removeChannel(channel)
        }
    }, [profile?.id, profile?.clinic_id, profile?.role])

    const dismissItem = useCallback((id: string) => {
        setArrivals((prev) => {
            const next = prev.filter((item) => item.id !== id)
            setActiveIndex((idx) => Math.min(idx, Math.max(0, next.length - 1)))
            return next
        })
    }, [])

    const dismissAll = useCallback(() => {
        setArrivals([])
        setActiveIndex(0)
        setMinimized(false)
    }, [])

    if (arrivals.length === 0) return null

    const safeIndex = Math.min(activeIndex, arrivals.length - 1)
    const current = arrivals[safeIndex]

    const handleStartCare = () => {
        const targetRoute = current.appointment_id
            ? `/dashboard/prontuarios/${current.appointment_id}`
            : '/dashboard/meu-dia'
        dismissItem(current.id)
        router.push(targetRoute)
    }

    // Modo minimizado: pílula discreta no topo direito sem cobrir o conteúdo
    if (minimized) {
        return (
            <div
                role="status"
                aria-live="polite"
                className="fixed top-16 right-4 sm:right-6 z-50"
            >
                <button
                    type="button"
                    onClick={() => setMinimized(false)}
                    className="min-h-[44px] inline-flex items-center gap-2.5 rounded-full border border-[#114B3C]/30 bg-[#155E4B] hover:bg-[#114B3C] text-white px-4 py-2 text-xs font-medium shadow-[0_12px_32px_-8px_rgba(21,94,75,0.45)] transition-colors cursor-pointer"
                >
                    <span className="relative flex h-2.5 w-2.5 shrink-0">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-200" />
                    </span>
                    <span className="tabular-nums">
                        {arrivals.length === 1
                            ? `Paciente aguardando: ${current.patient_name}`
                            : `${arrivals.length} pacientes aguardando`}
                    </span>
                </button>
            </div>
        )
    }

    return (
        <div
            role="status"
            aria-live="polite"
            aria-label="Aviso de chegada de paciente na recepção"
            className="fixed top-16 right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] sm:w-[400px] max-w-[400px] pointer-events-auto"
        >
            <div className="w-full rounded-2xl border border-zinc-200/95 bg-white shadow-[0_24px_60px_-16px_rgba(15,23,42,0.24)] overflow-hidden animate-in fade-in slide-in-from-top-3 duration-200">
                {/* Cabeçalho Editorial */}
                <div className="flex items-center justify-between gap-2 px-4 py-3 bg-zinc-50/90 border-b border-zinc-100">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E6F2EE] border border-[#C4E1D7] text-[#155E4B]">
                            <UserCheck className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                            <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-600 truncate">
                                Chegada na Recepção
                            </span>
                        </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C4E1D7] bg-[#E6F2EE]/70 px-2.5 py-0.5 text-[10px] font-medium text-[#114D3E] mr-1">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#155E4B] animate-pulse" />
                            Aguardando
                        </span>

                        <button
                            type="button"
                            onClick={toggleSoundMuted}
                            title={soundMuted ? 'Ativar aviso sonoro' : 'Silenciar aviso sonoro'}
                            aria-label={soundMuted ? 'Ativar aviso sonoro' : 'Silenciar aviso sonoro'}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800 transition-colors cursor-pointer"
                        >
                            {soundMuted ? (
                                <VolumeX className="h-4 w-4" />
                            ) : (
                                <Volume2 className="h-4 w-4" />
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={() => setMinimized(true)}
                            title="Minimizar alerta"
                            aria-label="Minimizar alerta"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800 transition-colors cursor-pointer"
                        >
                            <Minus className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                {/* Corpo */}
                <div className="px-4 py-4 space-y-3.5">
                    <div className="space-y-1">
                        <h3 className="text-[16px] font-semibold tracking-tight text-zinc-900 leading-snug truncate" title={current.patient_name}>
                            {current.patient_name}
                        </h3>
                        <p className="text-xs text-zinc-500 leading-relaxed">
                            {current.is_walk_in
                                ? 'Encaixe registrado na recepção e direcionado para sua fila.'
                                : 'Check-in confirmado. O paciente está pronto para iniciar o atendimento.'}
                        </p>
                    </div>

                    {/* Metadados Tabulares */}
                    <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 divide-y divide-zinc-200/70 text-xs">
                        <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                            <span className="flex items-center gap-1.5 text-zinc-500 font-medium shrink-0">
                                <Clock className="h-3.5 w-3.5 text-zinc-400" />
                                {current.is_walk_in ? 'Modalidade' : 'Horário'}
                            </span>
                            <span className="font-medium tabular-nums text-zinc-900 text-right">
                                {current.is_walk_in
                                    ? 'Encaixe'
                                    : current.scheduled_time || 'Agendado hoje'}
                            </span>
                        </div>

                        <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                            <span className="flex items-center gap-1.5 text-zinc-500 font-medium shrink-0">
                                <ScanFace className="h-3.5 w-3.5 text-zinc-400" />
                                Origem
                            </span>
                            <span className="font-medium text-zinc-900 text-right">
                                {formatSourceLabel(current.checkin_source)}
                            </span>
                        </div>

                        {current.room_label && (
                            <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                                <span className="flex items-center gap-1.5 text-zinc-500 font-medium shrink-0">
                                    <DoorOpen className="h-3.5 w-3.5 text-zinc-400" />
                                    Sala
                                </span>
                                <span className="font-medium text-zinc-900 text-right truncate max-w-[200px]">
                                    {current.room_label}
                                </span>
                            </div>
                        )}

                        <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                            <span className="flex items-center gap-1.5 text-zinc-500 font-medium shrink-0">
                                <Clock className="h-3.5 w-3.5 text-zinc-400" />
                                Espera
                            </span>
                            <span className="font-medium tabular-nums text-[#155E4B] text-right">
                                {formatWaitDuration(current.arrived_at, nowMs)}
                            </span>
                        </div>

                        {current.notes && (
                            <div className="flex items-start justify-between gap-3 px-3.5 py-2">
                                <span className="flex items-center gap-1.5 text-zinc-500 font-medium shrink-0 pt-0.5">
                                    <FileText className="h-3.5 w-3.5 text-zinc-400" />
                                    Observação
                                </span>
                                <span
                                    className="font-normal text-zinc-700 text-right line-clamp-2 max-w-[230px]"
                                    title={current.notes}
                                >
                                    {current.notes}
                                </span>
                            </div>
                        )}
                    </div>

                    {/* Navegação quando há múltiplos pacientes aguardando */}
                    {arrivals.length > 1 && (
                        <div className="flex items-center justify-between gap-2 pt-0.5 text-xs text-zinc-500">
                            <div className="flex items-center gap-1">
                                <button
                                    type="button"
                                    onClick={() =>
                                        setActiveIndex((idx) => (idx > 0 ? idx - 1 : arrivals.length - 1))
                                    }
                                    aria-label="Chegada anterior"
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 cursor-pointer"
                                >
                                    <ChevronLeft className="h-3.5 w-3.5" />
                                </button>
                                <span className="px-1.5 tabular-nums font-medium text-zinc-700">
                                    {safeIndex + 1} de {arrivals.length}
                                </span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        setActiveIndex((idx) => (idx + 1 < arrivals.length ? idx + 1 : 0))
                                    }
                                    aria-label="Próxima chegada"
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 cursor-pointer"
                                >
                                    <ChevronRight className="h-3.5 w-3.5" />
                                </button>
                            </div>

                            <button
                                type="button"
                                onClick={dismissAll}
                                className="text-[11px] font-medium text-zinc-500 hover:text-zinc-800 underline underline-offset-2 cursor-pointer"
                            >
                                Ciente de todos
                            </button>
                        </div>
                    )}

                    {/* Botões de Ação */}
                    <div className="flex items-center gap-2 pt-0.5">
                        <button
                            type="button"
                            onClick={() => dismissItem(current.id)}
                            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-sm font-medium px-3.5 py-2 transition-colors cursor-pointer shrink-0"
                        >
                            <Check className="h-4 w-4 shrink-0" />
                            <span>Ciente</span>
                        </button>

                        <button
                            type="button"
                            onClick={handleStartCare}
                            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#155E4B] hover:bg-[#114B3C] active:bg-[#0D3C30] text-white text-sm font-medium px-4 py-2 shadow-xs transition-colors cursor-pointer"
                        >
                            <span>Iniciar Atendimento</span>
                            <ArrowRight className="h-4 w-4 shrink-0" />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )
}
