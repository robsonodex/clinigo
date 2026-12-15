'use client'

import React, { useMemo, useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import {
    ArrowUpRight,
    Calendar,
    CalendarClock,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    ClipboardCheck,
    Clock,
    FileSignature,
    Layers,
    Moon,
    RefreshCw,
    ScanFace,
    Search,
    Stethoscope,
    Sun,
    User,
    Video,
    X,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

export interface MyDaySession {
    appointmentId: string
    patientId: string
    patientName: string
    patientBirthDate: string | null
    patientPhone: string | null
    doctorId?: string | null
    doctorName?: string | null
    doctorSpecialty?: string | null
    therapyModality?: string | null
    time: string
    status: string
    appointmentType: string
    evolutionSigned: boolean
    evolutionDraft: boolean
    hasBiometrics: boolean
}

export interface MyDayResponse {
    date: string
    todayIso?: string
    isClinicWideView?: boolean
    doctorName: string
    specialty: string | null
    summary: {
        total: number
        completed: number
        signed: number
        pendingSignature: number
    }
    sessions: MyDaySession[]
}

type FilterMode = 'all' | 'pending' | 'signed'
type ShiftKey = 'morning' | 'afternoon' | 'evening'

function getLocalSaoPauloIso(): string {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(new Date())
    const year = parts.find((p) => p.type === 'year')?.value || '2026'
    const month = parts.find((p) => p.type === 'month')?.value || '01'
    const day = parts.find((p) => p.type === 'day')?.value || '01'
    return `${year}-${month}-${day}`
}

function shiftIsoDate(isoDate: string, deltaDays: number): string {
    const [y, m, d] = isoDate.split('-').map(Number)
    if (!y || !m || !d) return isoDate
    const dt = new Date(Date.UTC(y, m - 1, d + deltaDays))
    const yr = dt.getUTCFullYear()
    const mo = String(dt.getUTCMonth() + 1).padStart(2, '0')
    const dy = String(dt.getUTCDate()).padStart(2, '0')
    return `${yr}-${mo}-${dy}`
}

function formatLongPtBrDate(isoDate: string): string {
    const [y, m, d] = isoDate.split('-').map(Number)
    if (!y || !m || !d) return isoDate
    const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0))
    const formatted = new Intl.DateTimeFormat('pt-BR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
    }).format(dt)
    return formatted.charAt(0).toUpperCase() + formatted.slice(1)
}

function formatShortBrDate(isoDate: string): string {
    const parts = isoDate.split('-')
    if (parts.length !== 3) return isoDate
    return `${parts[2]}/${parts[1]}`
}

function calculatePatientAgeLabel(birthDateIso: string | null, referenceIso: string): string | null {
    if (!birthDateIso || !/^\d{4}-\d{2}-\d{2}$/.test(birthDateIso)) return null
    const [by, bm, bd] = birthDateIso.split('-').map(Number)
    const [ry, rm, rd] = referenceIso.split('-').map(Number)
    if (!by || !bm || !bd || !ry || !rm || !rd) return null

    let years = ry - by
    let months = rm - bm
    if (rd < bd) months -= 1
    if (months < 0) {
        years -= 1
        months += 12
    }
    if (years < 0) return null
    if (years === 0) return `${Math.max(1, months)}m`
    if (years < 6 && months > 0) return `${years}a ${months}m`
    return `${years} ${years === 1 ? 'ano' : 'anos'}`
}

function resolveShift(time: string): ShiftKey {
    const hour = parseInt(String(time || '00').slice(0, 2), 10)
    if (Number.isNaN(hour) || hour < 12) return 'morning'
    if (hour < 18) return 'afternoon'
    return 'evening'
}

const SHIFT_META: Record<ShiftKey, { label: string; range: string; Icon: typeof Sun }> = {
    morning: { label: 'Manhã', range: 'Até 11:59', Icon: Sun },
    afternoon: { label: 'Tarde', range: '12:00 às 17:59', Icon: Clock },
    evening: { label: 'Noite', range: 'A partir de 18:00', Icon: Moon },
}

function formatStatusLabel(status: string): { label: string; className: string } {
    switch (status) {
        case 'COMPLETED':
            return { label: 'Concluída', className: 'bg-[#E6F2EE] text-[#114D3E] border-[#C4E1D7]' }
        case 'IN_PROGRESS':
            return { label: 'Em atendimento', className: 'bg-sky-50 text-sky-800 border-sky-200' }
        case 'CHECKED_IN':
        case 'WAITING':
            return { label: 'Na recepção', className: 'bg-amber-50 text-amber-800 border-amber-200' }
        case 'CONFIRMED':
            return { label: 'Confirmada', className: 'bg-[#F2F5F3] text-[#284038] border-[#DCE5E0]' }
        default:
            return { label: 'Agendada', className: 'bg-[#FAFAF8] text-muted-foreground border-border' }
    }
}

export function TherapistClinicalDayPanel({ compact = false }: { compact?: boolean }) {
    const [selectedDate, setSelectedDate] = useState<string>(() => getLocalSaoPauloIso())
    const [filter, setFilter] = useState<FilterMode>('all')
    const [searchQuery, setSearchQuery] = useState('')
    const [selectedDoctorId, setSelectedDoctorId] = useState<string>('all')

    const { data, isLoading, isFetching, refetch } = useQuery<MyDayResponse | null>({
        queryKey: ['doctor-my-day-clinical', compact ? 'today' : selectedDate],
        queryFn: async () => {
            const url = compact
                ? '/api/doctor/my-day'
                : `/api/doctor/my-day?date=${encodeURIComponent(selectedDate)}`
            const res = await fetch(url)
            if (!res.ok) return null
            const json = await res.json()
            return json.success ? json.data : null
        },
        placeholderData: (previousData) => previousData,
        staleTime: 60_000,
    })

    const todayIso = data?.todayIso || getLocalSaoPauloIso()
    const activeDateIso = data?.date || selectedDate
    const isToday = activeDateIso === todayIso

    const uniqueDoctors = useMemo(() => {
        const list = data?.sessions || []
        const map = new Map<string, { id: string; name: string; specialty: string | null; count: number }>()
        for (const s of list) {
            if (!s.doctorId || !s.doctorName) continue
            const prev = map.get(s.doctorId)
            if (prev) {
                prev.count += 1
            } else {
                map.set(s.doctorId, {
                    id: s.doctorId,
                    name: s.doctorName,
                    specialty: s.doctorSpecialty || null,
                    count: 1,
                })
            }
        }
        return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    }, [data?.sessions])

    const effectiveDoctorId = useMemo(
        () => (uniqueDoctors.some((d) => d.id === selectedDoctorId) ? selectedDoctorId : 'all'),
        [uniqueDoctors, selectedDoctorId]
    )

    const scopedByDoctorAndSearch = useMemo(() => {
        const list = data?.sessions || []
        const q = searchQuery.trim().toLowerCase()
        return list.filter((session) => {
            if (effectiveDoctorId !== 'all' && session.doctorId !== effectiveDoctorId) {
                return false
            }
            if (!q) return true
            const haystack = [
                session.patientName,
                session.doctorName || '',
                session.doctorSpecialty || '',
                session.therapyModality || '',
                session.time || '',
            ]
                .join(' ')
                .toLowerCase()
            return haystack.includes(q)
        })
    }, [data?.sessions, searchQuery, effectiveDoctorId])

    const filteredSessions = useMemo(() => {
        if (filter === 'pending') return scopedByDoctorAndSearch.filter((s) => !s.evolutionSigned)
        if (filter === 'signed') return scopedByDoctorAndSearch.filter((s) => s.evolutionSigned)
        return scopedByDoctorAndSearch
    }, [scopedByDoctorAndSearch, filter])

    const tabCounts = useMemo(() => {
        const total = scopedByDoctorAndSearch.length
        const signed = scopedByDoctorAndSearch.filter((s) => s.evolutionSigned).length
        const pending = total - signed
        return { all: total, pending, signed }
    }, [scopedByDoctorAndSearch])

    const primaryFocusAppointmentId = useMemo(() => {
        const urgent = filteredSessions.find(
            (s) =>
                !s.evolutionSigned &&
                (s.status === 'IN_PROGRESS' || s.status === 'CHECKED_IN' || s.status === 'WAITING')
        )
        if (urgent) return urgent.appointmentId
        const firstPending = filteredSessions.find((s) => !s.evolutionSigned)
        return firstPending?.appointmentId || null
    }, [filteredSessions])

    const shiftGroups = useMemo(() => {
        const buckets: Record<ShiftKey, MyDaySession[]> = {
            morning: [],
            afternoon: [],
            evening: [],
        }
        for (const s of filteredSessions) {
            buckets[resolveShift(s.time)].push(s)
        }
        return (['morning', 'afternoon', 'evening'] as const)
            .filter((key) => buckets[key].length > 0)
            .map((key) => ({
                key,
                meta: SHIFT_META[key],
                sessions: buckets[key],
                signedCount: buckets[key].filter((s) => s.evolutionSigned).length,
            }))
    }, [filteredSessions])

    const hasActiveFilters = filter !== 'all' || searchQuery.trim().length > 0 || effectiveDoctorId !== 'all'

    const handleResetFilters = () => {
        setFilter('all')
        setSearchQuery('')
        setSelectedDoctorId('all')
    }

    const renderSessionRow = (session: MyDaySession) => {
        const st = formatStatusLabel(session.status)
        const ageLabel = calculatePatientAgeLabel(session.patientBirthDate, activeDateIso)
        const isPrimaryFocus =
            !session.evolutionSigned &&
            (session.appointmentId === primaryFocusAppointmentId ||
                session.status === 'IN_PROGRESS' ||
                session.status === 'COMPLETED')
        const isOnline = session.appointmentType === 'online'

        const leftRailClass = session.evolutionSigned
            ? 'bg-[#155E4B]'
            : session.evolutionDraft ||
                session.status === 'COMPLETED' ||
                session.status === 'IN_PROGRESS' ||
                session.status === 'CHECKED_IN'
              ? 'bg-amber-500'
              : 'bg-[#CBD8D2]'

        return (
            <div
                key={session.appointmentId}
                className="relative rounded-xl border border-border bg-white hover:border-[#155E4B]/40 hover:shadow-sm transition-all overflow-hidden"
            >
                <span aria-hidden="true" className={`absolute left-0 top-0 bottom-0 w-1 ${leftRailClass}`} />

                <div className="pl-4 pr-3.5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
                    {/* Coluna de horário + modalidade */}
                    <div className="flex lg:flex-col items-center lg:items-start justify-between lg:justify-center gap-1 lg:w-[92px] shrink-0 lg:border-r lg:border-border/70 lg:pr-3.5">
                        <span className="text-base font-bold text-[#0F1F1B] tabular-nums tracking-tight leading-none">
                            {session.time || '--:--'}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                            {isOnline ? (
                                <>
                                    <Video className="w-3 h-3 text-[#155E4B]" />
                                    Online
                                </>
                            ) : (
                                'Presencial'
                            )}
                        </span>
                    </div>

                    {/* Coluna central: Paciente + metadados clínicos */}
                    <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <p className="text-[15px] font-semibold text-[#0F1F1B] leading-snug truncate max-w-full">
                                {session.patientName}
                            </p>

                            {ageLabel && (
                                <span className="inline-flex items-center rounded-md bg-[#F2F5F3] px-2 py-0.5 text-[11px] font-medium text-[#355248] tabular-nums">
                                    {ageLabel}
                                </span>
                            )}

                            <Badge variant="outline" className={`text-[11px] font-medium ${st.className}`}>
                                {st.label}
                            </Badge>

                            {session.evolutionSigned ? (
                                <Badge
                                    variant="outline"
                                    className="bg-[#E6F2EE] text-[#114D3E] border-[#C4E1D7] text-[11px] font-medium gap-1"
                                >
                                    <CheckCircle2 className="w-3 h-3" />
                                    Assinada
                                </Badge>
                            ) : session.evolutionDraft ? (
                                <Badge
                                    variant="outline"
                                    className="bg-amber-50 text-amber-800 border-amber-200 text-[11px] font-medium"
                                >
                                    Rascunho
                                </Badge>
                            ) : (
                                <Badge
                                    variant="outline"
                                    className="bg-[#FAFAF8] text-amber-800 border-amber-200/80 text-[11px] font-medium"
                                >
                                    Pendente
                                </Badge>
                            )}

                            {session.hasBiometrics && (
                                <span
                                    className="inline-flex items-center gap-1 rounded-md bg-[#E6F2EE]/70 px-1.5 py-0.5 text-[11px] font-medium text-[#155E4B]"
                                    title="Biometria facial ativa"
                                >
                                    <ScanFace className="w-3.5 h-3.5" />
                                    <span className="sr-only">Biometria facial ativa</span>
                                </span>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                            {session.doctorName && (
                                <span className="inline-flex items-center gap-1 text-[#284038] font-medium">
                                    <Stethoscope className="w-3.5 h-3.5 text-[#155E4B]/80 shrink-0" />
                                    <span>{session.doctorName}</span>
                                    {session.doctorSpecialty && (
                                        <span className="text-muted-foreground font-normal">
                                            · {session.doctorSpecialty}
                                        </span>
                                    )}
                                </span>
                            )}
                            {session.therapyModality && (
                                <span className="text-muted-foreground">{session.therapyModality}</span>
                            )}
                            {session.patientBirthDate && (
                                <span className="tabular-nums">
                                    Nasc. {session.patientBirthDate.split('-').reverse().join('/')}
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Ações diretas equilibradas (sem poluição visual) */}
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                        {session.evolutionSigned ? (
                            <Button
                                asChild
                                variant="outline"
                                size="sm"
                                className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 rounded-lg text-xs font-semibold border-[#C4E1D7] bg-[#F5FAF8] text-[#114D3E] hover:bg-[#E6F2EE] gap-1.5"
                            >
                                <Link prefetch={false} href={`/dashboard/prontuarios/${session.appointmentId}`}>
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Ver Evolução
                                </Link>
                            </Button>
                        ) : (
                            <Button
                                asChild
                                size="sm"
                                variant={isPrimaryFocus ? 'default' : 'outline'}
                                className={
                                    isPrimaryFocus
                                        ? 'min-h-[44px] sm:min-h-0 sm:h-9 px-3.5 rounded-lg text-xs font-semibold bg-[#155E4B] hover:bg-[#0F4C3A] text-white gap-1.5 shadow-sm'
                                        : 'min-h-[44px] sm:min-h-0 sm:h-9 px-3.5 rounded-lg text-xs font-semibold border-[#BBDCD1] bg-[#E6F2EE] text-[#114D3E] hover:bg-[#155E4B] hover:text-white hover:border-[#155E4B] transition-colors gap-1.5'
                                }
                            >
                                <Link prefetch={false} href={`/dashboard/prontuarios/${session.appointmentId}`}>
                                    <FileSignature className="w-3.5 h-3.5" />
                                    Evoluir / Assinar
                                </Link>
                            </Button>
                        )}

                        <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 rounded-lg text-xs font-medium border-border bg-white text-foreground hover:bg-[#F2F5F3] gap-1.5"
                        >
                            <Link prefetch={false} href={`/dashboard/pacientes/${session.patientId}?tab=plans`}>
                                <Layers className="w-3.5 h-3.5 text-[#155E4B]" />
                                Planos / Tatame
                            </Link>
                        </Button>

                        <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 rounded-lg text-xs font-medium border-border bg-white text-foreground hover:bg-[#F2F5F3] gap-1.5"
                        >
                            <Link prefetch={false} href={`/dashboard/pacientes/${session.patientId}`}>
                                <User className="w-3.5 h-3.5 text-muted-foreground" />
                                Ficha
                            </Link>
                        </Button>
                    </div>
                </div>
            </div>
        )
    }

    if (isLoading && !data) {
        return (
            <div className="space-y-4">
                <div className="h-16 rounded-xl border border-border bg-white animate-pulse" />
                {!compact && (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        {[0, 1, 2, 3].map((i) => (
                            <div key={i} className="h-24 rounded-xl border border-border bg-white animate-pulse" />
                        ))}
                    </div>
                )}
                <div className="space-y-2.5">
                    {[0, 1, 2].map((i) => (
                        <div key={i} className="h-20 rounded-xl border border-border bg-white animate-pulse" />
                    ))}
                </div>
            </div>
        )
    }

    if (!data) {
        return null
    }

    const closurePercent =
        data.summary.total > 0 ? Math.round((data.summary.signed / data.summary.total) * 100) : 100
    const agendaHref = data.isClinicWideView ? '/dashboard/agenda' : '/dashboard/minha-agenda'

    // Modo compacto embarcado no /dashboard (para DOCTOR)
    if (compact) {
        const visibleSessions = filteredSessions.slice(0, 6)
        return (
            <Card className="border-border bg-card shadow-sm">
                <CardHeader className="pb-3 border-b border-border/70">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                            <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0 mt-0.5">
                                <CalendarClock className="w-4 h-4" />
                            </div>
                            <div>
                                <CardTitle className="text-base font-semibold text-foreground flex flex-wrap items-center gap-2">
                                    <span>Meu Dia Clínico</span>
                                    <span className="text-xs font-medium text-muted-foreground tabular-nums">
                                        · {activeDateIso.split('-').reverse().join('/')}
                                    </span>
                                </CardTitle>
                                <CardDescription className="text-xs mt-0.5">
                                    Acesse evoluções, planos de sessão e ficha completa em 1 clique.
                                </CardDescription>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                asChild
                                variant="outline"
                                size="sm"
                                className="min-h-[44px] sm:min-h-0 sm:h-8 px-3 text-xs gap-1.5"
                            >
                                <Link prefetch={false} href="/dashboard/meu-dia">
                                    <span>Abrir tela cheia</span>
                                    <ArrowUpRight className="w-3.5 h-3.5" />
                                </Link>
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => refetch()}
                                disabled={isFetching}
                                className="min-h-[44px] sm:min-h-0 sm:h-8 px-2.5 text-xs gap-1.5"
                            >
                                <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
                                Atualizar
                            </Button>
                        </div>
                    </div>

                    <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="inline-flex items-center rounded-md bg-[#F2F5F3] px-2.5 py-1 font-medium text-[#0F1F1B] tabular-nums">
                                {data.summary.total} sessões
                            </span>
                            <span className="inline-flex items-center rounded-md bg-[#E6F2EE] px-2.5 py-1 font-medium text-[#114D3E] tabular-nums">
                                {data.summary.signed} assinadas ({closurePercent}%)
                            </span>
                            {data.summary.pendingSignature > 0 && (
                                <span className="inline-flex items-center rounded-md bg-amber-50 border border-amber-200 px-2.5 py-1 font-medium text-amber-800 tabular-nums">
                                    {data.summary.pendingSignature} pendente(s)
                                </span>
                            )}
                        </div>

                        <div className="inline-flex items-center rounded-lg bg-[#F2F5F3] p-0.5 border border-border/80 self-start sm:self-auto">
                            {(
                                [
                                    { id: 'all', label: 'Todas', count: tabCounts.all },
                                    { id: 'pending', label: 'Pendentes', count: tabCounts.pending },
                                    { id: 'signed', label: 'Assinadas', count: tabCounts.signed },
                                ] as const
                            ).map((tab) => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setFilter(tab.id)}
                                    className={`min-h-[44px] sm:min-h-0 sm:h-7 px-2.5 rounded-md text-xs transition-colors tabular-nums ${
                                        filter === tab.id
                                            ? 'bg-white text-[#0F1F1B] shadow-sm font-semibold'
                                            : 'text-muted-foreground hover:text-foreground font-medium'
                                    }`}
                                >
                                    {tab.label} ({tab.count})
                                </button>
                            ))}
                        </div>
                    </div>
                </CardHeader>

                <CardContent className="pt-4">
                    {visibleSessions.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-border bg-[#FAFAF8] py-8 px-4 text-center space-y-2">
                            <p className="text-sm font-medium text-foreground">
                                {data.sessions.length === 0
                                    ? 'Nenhum atendimento agendado para hoje.'
                                    : 'Nenhuma sessão corresponde ao filtro selecionado.'}
                            </p>
                            <Button asChild variant="outline" size="sm" className="mt-1 h-9 text-xs">
                                <Link prefetch={false} href={agendaHref}>
                                    Abrir Agenda
                                </Link>
                            </Button>
                        </div>
                    ) : (
                        <div className="space-y-2.5">{visibleSessions.map(renderSessionRow)}</div>
                    )}
                </CardContent>
            </Card>
        )
    }

    // Modo tela cheia (/dashboard/meu-dia) — Padrão Editorial CliniGo
    return (
        <div className="space-y-5">
            {/* Cabeçalho Editorial CliniGo */}
            <header className="space-y-3 pb-4 border-b border-border">
                <nav
                    aria-label="Navegação estrutural"
                    className="flex items-center gap-1.5 text-xs text-muted-foreground"
                >
                    <Link
                        prefetch={false}
                        href="/dashboard"
                        className="hover:text-[#155E4B] transition-colors font-medium"
                    >
                        Painel
                    </Link>
                    <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/60" />
                    <span className="text-foreground font-medium">Meu Dia Clínico</span>
                </nav>

                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                            <CalendarClock className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-[#0F1F1B] leading-tight">
                                    Meu Dia Clínico
                                </h1>
                                <Badge
                                    variant="outline"
                                    className="bg-[#F2F5F3] text-[#284038] border-[#DCE5E0] text-[11px] font-medium"
                                >
                                    {data.isClinicWideView
                                        ? 'Visão da clínica'
                                        : data.specialty
                                          ? `${data.doctorName} · ${data.specialty}`
                                          : data.doctorName}
                                </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                {formatLongPtBrDate(activeDateIso)} · Fluxo cronológico de evoluções, planos de sessão e prontuário.
                            </p>
                        </div>
                    </div>

                    {/* Navegador de data + Ações de cabeçalho */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <div
                            role="group"
                            aria-label="Navegação por data"
                            className="inline-flex items-center rounded-lg border border-border bg-white p-0.5 shadow-sm"
                        >
                            <button
                                type="button"
                                aria-label="Dia anterior"
                                onClick={() => setSelectedDate((prev) => shiftIsoDate(prev, -1))}
                                className="min-h-[44px] sm:min-h-0 sm:h-8 w-11 sm:w-8 rounded-md inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-[#F2F5F3] transition-colors"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>

                            <button
                                type="button"
                                onClick={() => setSelectedDate(todayIso)}
                                title={isToday ? 'Exibindo hoje' : 'Clique para voltar para hoje'}
                                className={`min-h-[44px] sm:min-h-0 sm:h-8 px-3 rounded-md text-xs font-semibold transition-colors tabular-nums ${
                                    isToday
                                        ? 'bg-[#E6F2EE] text-[#114D3E]'
                                        : 'text-foreground hover:bg-[#F2F5F3]'
                                }`}
                            >
                                {isToday ? 'Hoje' : formatShortBrDate(activeDateIso)}
                            </button>

                            <button
                                type="button"
                                aria-label="Próximo dia"
                                onClick={() => setSelectedDate((prev) => shiftIsoDate(prev, 1))}
                                className="min-h-[44px] sm:min-h-0 sm:h-8 w-11 sm:w-8 rounded-md inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-[#F2F5F3] transition-colors"
                            >
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>

                        {!isToday && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setSelectedDate(todayIso)}
                                className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 rounded-lg bg-[#E6F2EE] border-[#C4E1D7] text-[#114D3E] hover:bg-[#D5EAE2] text-xs font-semibold"
                            >
                                Hoje
                            </Button>
                        )}

                        <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 rounded-lg bg-white border-border text-xs font-medium gap-1.5"
                        >
                            <Link prefetch={false} href={agendaHref}>
                                <Calendar className="w-3.5 h-3.5 text-[#155E4B]" />
                                Agenda
                            </Link>
                        </Button>

                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => refetch()}
                            disabled={isFetching}
                            className="min-h-[44px] sm:min-h-0 sm:h-9 px-3 rounded-lg bg-white border-border text-xs font-medium gap-1.5"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
                            Atualizar
                        </Button>
                    </div>
                </div>
            </header>

            {/* Painel de Pulso Clínico — 4 Cards Arquitetônicos Interativos */}
            <section aria-label="Resumo clínico do dia" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                    type="button"
                    onClick={() => setFilter('all')}
                    className={`text-left rounded-xl border p-4 transition-all bg-white ${
                        filter === 'all'
                            ? 'border-[#155E4B] ring-1 ring-[#155E4B]/20'
                            : 'border-border hover:border-[#155E4B]/40'
                    }`}
                >
                    <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                        <span>Sessões do dia</span>
                        <Calendar className="w-4 h-4 text-[#155E4B]" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold text-[#0F1F1B] tabular-nums leading-none">
                        {data.summary.total}
                    </p>
                    <p className="mt-1.5 text-[11px] text-muted-foreground tabular-nums">
                        {data.summary.completed} concluída(s) ·{' '}
                        {Math.max(0, data.summary.total - data.summary.completed)} em aberto
                    </p>
                </button>

                <button
                    type="button"
                    onClick={() => setFilter('signed')}
                    className={`text-left rounded-xl border p-4 transition-all bg-white ${
                        filter === 'signed'
                            ? 'border-[#155E4B] ring-1 ring-[#155E4B]/20'
                            : 'border-border hover:border-[#155E4B]/40'
                    }`}
                >
                    <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                        <span>Evoluções assinadas</span>
                        <CheckCircle2 className="w-4 h-4 text-[#155E4B]" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold text-[#155E4B] tabular-nums leading-none">
                        {data.summary.signed}
                    </p>
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                        Prontuários finalizados no dia
                    </p>
                </button>

                <button
                    type="button"
                    onClick={() => setFilter('pending')}
                    className={`text-left rounded-xl border p-4 transition-all bg-white ${
                        filter === 'pending'
                            ? 'border-amber-500 ring-1 ring-amber-500/20'
                            : 'border-border hover:border-amber-400/60'
                    }`}
                >
                    <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                        <span>Pendentes de assinatura</span>
                        <FileSignature
                            className={`w-4 h-4 ${
                                data.summary.pendingSignature > 0 ? 'text-amber-600' : 'text-[#155E4B]'
                            }`}
                        />
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                        <p
                            className={`text-2xl font-bold tabular-nums leading-none ${
                                data.summary.pendingSignature > 0 ? 'text-amber-700' : 'text-[#0F1F1B]'
                            }`}
                        >
                            {data.summary.pendingSignature}
                        </p>
                        {data.summary.pendingSignature === 0 ? (
                            <Badge
                                variant="outline"
                                className="bg-[#E6F2EE] text-[#114D3E] border-[#C4E1D7] text-[10px] font-medium"
                            >
                                Tudo em dia
                            </Badge>
                        ) : (
                            <Badge
                                variant="outline"
                                className="bg-amber-50 text-amber-800 border-amber-200 text-[10px] font-medium"
                            >
                                Filtrar pendências
                            </Badge>
                        )}
                    </div>
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                        {data.summary.pendingSignature > 0
                            ? 'Clique para priorizar assinaturas'
                            : 'Todas as evoluções assinadas'}
                    </p>
                </button>

                <div className="rounded-xl border border-border bg-white p-4">
                    <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                        <span>Fechamento clínico</span>
                        <ClipboardCheck className="w-4 h-4 text-[#155E4B]" />
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between gap-2">
                        <p className="text-2xl font-bold text-[#0F1F1B] tabular-nums leading-none">
                            {closurePercent}%
                        </p>
                        <span className="text-[11px] text-muted-foreground tabular-nums">
                            {data.summary.signed}/{data.summary.total}
                        </span>
                    </div>
                    <div
                        role="progressbar"
                        aria-valuenow={closurePercent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label="Percentual de fechamento clínico do dia"
                        className="mt-2.5 h-1.5 w-full rounded-full bg-[#E6F2EE] overflow-hidden"
                    >
                        <div
                            className="h-full rounded-full bg-[#155E4B] transition-all duration-300"
                            style={{ width: `${closurePercent}%` }}
                        />
                    </div>
                </div>
            </section>

            {/* Barra de Comando Unificada: Busca + Profissional + Segmentos */}
            <section
                aria-label="Filtros do dia clínico"
                className="rounded-xl border border-border bg-white p-2.5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-2.5"
            >
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 min-w-0">
                    <div className="relative flex-1 min-w-0 sm:max-w-sm">
                        <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Buscar paciente ou profissional..."
                            aria-label="Buscar paciente ou profissional"
                            className="w-full min-h-[44px] sm:min-h-0 sm:h-9 pl-9 pr-8 rounded-lg border border-border bg-[#FAFAF8] text-base sm:text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:bg-white focus:border-[#155E4B] transition-colors"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                aria-label="Limpar busca"
                                onClick={() => setSearchQuery('')}
                                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-muted-foreground hover:text-foreground"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>

                    {uniqueDoctors.length > 1 && (
                        <div className="relative sm:min-w-[240px]">
                            <Stethoscope className="w-3.5 h-3.5 text-[#155E4B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <select
                                aria-label="Filtrar por profissional"
                                value={effectiveDoctorId}
                                onChange={(e) => setSelectedDoctorId(e.target.value)}
                                className="w-full min-h-[44px] sm:min-h-0 sm:h-9 pl-8 pr-8 rounded-lg border border-border bg-[#FAFAF8] text-base sm:text-xs font-medium text-foreground focus:outline-none focus:bg-white focus:border-[#155E4B] transition-colors"
                            >
                                <option value="all">
                                    Todos os profissionais ({uniqueDoctors.length})
                                </option>
                                {uniqueDoctors.map((doc) => (
                                    <option key={doc.id} value={doc.id}>
                                        {doc.name} ({doc.count})
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}
                </div>

                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
                    {hasActiveFilters && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={handleResetFilters}
                            className="min-h-[44px] sm:min-h-0 sm:h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                        >
                            Limpar filtros
                        </Button>
                    )}

                    <div
                        role="tablist"
                        aria-label="Filtrar por status de evolução"
                        className="inline-flex items-center rounded-lg bg-[#F2F5F3] p-0.5 border border-border/80 w-full sm:w-auto"
                    >
                        {(
                            [
                                { id: 'all', label: 'Todas', count: tabCounts.all },
                                { id: 'pending', label: 'Pendentes', count: tabCounts.pending },
                                { id: 'signed', label: 'Assinadas', count: tabCounts.signed },
                            ] as const
                        ).map((tab) => (
                            <button
                                key={tab.id}
                                role="tab"
                                aria-selected={filter === tab.id}
                                type="button"
                                onClick={() => setFilter(tab.id)}
                                className={`flex-1 sm:flex-initial min-h-[44px] sm:min-h-0 sm:h-8 px-3 rounded-md text-xs transition-all tabular-nums ${
                                    filter === tab.id
                                        ? 'bg-white text-[#0F1F1B] shadow-sm font-semibold'
                                        : 'text-muted-foreground hover:text-foreground font-medium'
                                }`}
                            >
                                {tab.label} ({tab.count})
                            </button>
                        ))}
                    </div>
                </div>
            </section>

            {/* Linha do Tempo Agrupada por Turnos (Manhã · Tarde · Noite) */}
            {shiftGroups.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-white py-12 px-6 text-center space-y-3">
                    <div className="w-10 h-10 rounded-lg bg-[#F2F5F3] text-[#155E4B] mx-auto flex items-center justify-center">
                        <CalendarClock className="w-5 h-5" />
                    </div>
                    <div className="space-y-1">
                        <p className="text-sm font-semibold text-[#0F1F1B]">
                            {data.sessions.length === 0
                                ? `Nenhum atendimento agendado para ${activeDateIso.split('-').reverse().join('/')}.`
                                : 'Nenhuma sessão corresponde aos filtros aplicados.'}
                        </p>
                        <p className="text-xs text-muted-foreground max-w-md mx-auto">
                            {data.sessions.length === 0
                                ? 'Use os controles de data acima para revisar dias anteriores ou consultar a agenda completa.'
                                : 'Ajuste a busca, selecione outro profissional ou limpe os filtros para ver todos os horários.'}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        {hasActiveFilters && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleResetFilters}
                                className="min-h-[44px] sm:min-h-0 sm:h-9 px-3.5 text-xs"
                            >
                                Limpar filtros
                            </Button>
                        )}
                        {!isToday && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setSelectedDate(todayIso)}
                                className="min-h-[44px] sm:min-h-0 sm:h-9 px-3.5 text-xs"
                            >
                                Voltar para Hoje
                            </Button>
                        )}
                        <Button
                            asChild
                            size="sm"
                            className="min-h-[44px] sm:min-h-0 sm:h-9 px-3.5 text-xs bg-[#155E4B] hover:bg-[#0F4C3A] text-white"
                        >
                            <Link prefetch={false} href={agendaHref}>
                                Abrir Agenda
                            </Link>
                        </Button>
                    </div>
                </div>
            ) : (
                <div className="space-y-6">
                    {shiftGroups.map((group) => {
                        const ShiftIcon = group.meta.Icon
                        const allShiftSigned =
                            group.sessions.length > 0 && group.signedCount === group.sessions.length
                        return (
                            <section
                                key={group.key}
                                aria-label={`Turno da ${group.meta.label}`}
                                className="space-y-2.5"
                            >
                                <div className="flex items-center justify-between gap-2 px-1">
                                    <div className="flex items-center gap-2">
                                        <span className="w-6 h-6 rounded-md bg-[#F2F5F3] border border-border/70 flex items-center justify-center text-[#155E4B]">
                                            <ShiftIcon className="w-3.5 h-3.5" />
                                        </span>
                                        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#284038]">
                                            {group.meta.label}
                                        </h2>
                                        <span className="text-xs text-muted-foreground tabular-nums">
                                            · {group.sessions.length}{' '}
                                            {group.sessions.length === 1 ? 'sessão' : 'sessões'}
                                        </span>
                                    </div>

                                    <span
                                        className={`inline-flex items-center gap-1.5 text-[11px] font-medium tabular-nums ${
                                            allShiftSigned ? 'text-[#155E4B]' : 'text-muted-foreground'
                                        }`}
                                    >
                                        {allShiftSigned && <CheckCircle2 className="w-3.5 h-3.5" />}
                                        {group.signedCount}/{group.sessions.length} assinada(s)
                                    </span>
                                </div>

                                <div className="space-y-2.5">{group.sessions.map(renderSessionRow)}</div>
                            </section>
                        )
                    })}
                </div>
            )}
        </div>
    )
}

