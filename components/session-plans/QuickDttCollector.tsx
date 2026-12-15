'use client'

import React, { useEffect, useState } from 'react'
import {
    Activity,
    AlertTriangle,
    ArrowUpRight,
    Check,
    CheckCircle2,
    ClipboardList,
    HandHelping,
    Layers,
    Minus,
    Pause,
    Play,
    Plus,
    RefreshCw,
    RotateCcw,
    Target,
    Timer,
    Trash2,
    Undo2,
    WifiOff,
    X,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { TargetDurationTimer } from '@/components/session-plans/TargetDurationTimer'
import {
    ABC_ANTECEDENT_OPTIONS,
    ABC_BEHAVIOR_OPTIONS,
    ABC_CONSEQUENCE_OPTIONS,
    ABC_HYPOTHESIS_OPTIONS,
    ABC_INTENSITY_OPTIONS,
    INTERFERING_BEHAVIOR_PRESETS,
    INTERVENTION_PHASE_OPTIONS,
    PROMPT_LEVEL_OPTIONS,
    computeDttMetrics,
    computeDurationSummary,
    formatDurationMmSs,
    getAbcHypothesisLabel,
    normalizeInterventionPhase,
    type AbcEpisodeEntry,
    type AbcFunctionHypothesis,
    type AbcIntensity,
    type DttRecord,
    type DttTrialEvent,
    type InterferingBehaviorEntry,
    type InterventionPhase,
    type PromptLevel,
    type TargetTimerState,
} from '@/lib/session-plans/learning-curve'
import type { OfflineSyncStatus } from '@/lib/session-plans/offline-tatame-store'

export interface PhasePromotionHint {
    targetPhase: InterventionPhase
    targetLabel: string
    message: string
}

interface QuickDttCollectorProps {
    registroDesempenho: any[]
    onUpdateRegistro: (next: any[]) => void
    sessionInterfering: InterferingBehaviorEntry[]
    onUpdateSessionInterfering: (next: InterferingBehaviorEntry[]) => void
    abcEpisodes?: AbcEpisodeEntry[]
    onUpdateAbcEpisodes?: (next: AbcEpisodeEntry[]) => void
    promotionHintsByCode?: Record<string, PhasePromotionHint>
    syncStatus?: OfflineSyncStatus
    pendingOfflineCount?: number
    isOnline?: boolean
    onSyncNow?: () => void
    disabled?: boolean
}

function normalizeDtt(raw?: Partial<DttRecord> | null): DttRecord {
    return {
        independent: Math.max(0, Number(raw?.independent) || 0),
        prompted: Math.max(0, Number(raw?.prompted) || 0),
        error: Math.max(0, Number(raw?.error) || 0),
        promptLevel: (raw?.promptLevel as PromptLevel) || 'independente',
        history: Array.isArray(raw?.history) ? [...raw!.history] : [],
        interfering: Array.isArray(raw?.interfering) ? [...raw!.interfering] : [],
    }
}

export function QuickDttCollector({
    registroDesempenho,
    onUpdateRegistro,
    sessionInterfering,
    onUpdateSessionInterfering,
    abcEpisodes = [],
    onUpdateAbcEpisodes,
    promotionHintsByCode = {},
    syncStatus = 'synced',
    pendingOfflineCount = 0,
    isOnline = true,
    onSyncNow,
    disabled = false,
}: QuickDttCollectorProps) {
    const [selectedInterferingType, setSelectedInterferingType] = useState<string>(
        INTERFERING_BEHAVIOR_PRESETS[0]
    )

    // Estado da gaveta de Registro Comportamental ABC (15s no tatame)
    const [showAbcDrawer, setShowAbcDrawer] = useState(false)
    const [abcAntecedent, setAbcAntecedent] = useState<string>(ABC_ANTECEDENT_OPTIONS[0])
    const [abcBehavior, setAbcBehavior] = useState<string>(ABC_BEHAVIOR_OPTIONS[0])
    const [abcIntensity, setAbcIntensity] = useState<AbcIntensity>('moderada')
    const [abcConsequence, setAbcConsequence] = useState<string>(ABC_CONSEQUENCE_OPTIONS[0])
    const [abcHypothesis, setAbcHypothesis] = useState<AbcFunctionHypothesis | null>(null)
    const [abcNotes, setAbcNotes] = useState('')
    const [abcTimerAccMs, setAbcTimerAccMs] = useState(0)
    const [abcTimerRunningSince, setAbcTimerRunningSince] = useState<number | null>(null)
    const [abcNowMs, setAbcNowMs] = useState(() => Date.now())

    useEffect(() => {
        if (abcTimerRunningSince === null) return
        setAbcNowMs(Date.now())
        const id = setInterval(() => setAbcNowMs(Date.now()), 250)
        return () => clearInterval(id)
    }, [abcTimerRunningSince])

    const abcElapsedSec = Math.floor(
        (abcTimerAccMs + (abcTimerRunningSince !== null ? Math.max(0, abcNowMs - abcTimerRunningSince) : 0)) /
            1000
    )

    const applyTrial = (code: string, event: DttTrialEvent) => {
        if (disabled) return
        const next = registroDesempenho.map((reg) => {
            if (reg.code !== code) return reg
            const current = normalizeDtt(reg.dtt)
            const updated: DttRecord = {
                ...current,
                independent: current.independent + (event === 'independent' ? 1 : 0),
                prompted: current.prompted + (event === 'prompted' ? 1 : 0),
                error: current.error + (event === 'error' ? 1 : 0),
                promptLevel:
                    event === 'prompted' && current.promptLevel === 'independente'
                        ? 'gestual'
                        : current.promptLevel,
                history: [...(current.history || []).slice(-99), event],
            }
            const metrics = computeDttMetrics(updated)
            return {
                ...reg,
                dtt: updated,
                resultado: metrics.formattedResult,
                assistencia: metrics.promptMeta.label,
                atingida: metrics.suggestedAchieved,
            }
        })
        onUpdateRegistro(next)
    }

    const undoLastTrial = (code: string) => {
        if (disabled) return
        const next = registroDesempenho.map((reg) => {
            if (reg.code !== code) return reg
            const current = normalizeDtt(reg.dtt)
            const history = [...(current.history || [])]
            const last = history.pop()
            if (!last) return reg

            const updated: DttRecord = {
                ...current,
                independent: Math.max(0, current.independent - (last === 'independent' ? 1 : 0)),
                prompted: Math.max(0, current.prompted - (last === 'prompted' ? 1 : 0)),
                error: Math.max(0, current.error - (last === 'error' ? 1 : 0)),
                history,
            }
            const metrics = computeDttMetrics(updated)
            return {
                ...reg,
                dtt: updated,
                resultado: metrics.formattedResult,
                assistencia: metrics.promptMeta.label,
                atingida: metrics.totalTrials > 0 ? metrics.suggestedAchieved : reg.atingida,
            }
        })
        onUpdateRegistro(next)
    }

    const resetObjectiveTrials = (code: string) => {
        if (disabled) return
        const next = registroDesempenho.map((reg) => {
            if (reg.code !== code) return reg
            const updated: DttRecord = {
                independent: 0,
                prompted: 0,
                error: 0,
                promptLevel: 'independente',
                history: [],
                interfering: [],
            }
            return {
                ...reg,
                dtt: updated,
                resultado: '',
                assistencia: 'Independente',
            }
        })
        onUpdateRegistro(next)
    }

    const changePromptLevel = (code: string, promptLevel: PromptLevel) => {
        if (disabled) return
        const next = registroDesempenho.map((reg) => {
            if (reg.code !== code) return reg
            const current = normalizeDtt(reg.dtt)
            const updated: DttRecord = { ...current, promptLevel }
            const metrics = computeDttMetrics(updated)
            return {
                ...reg,
                dtt: updated,
                assistencia: metrics.promptMeta.label,
            }
        })
        onUpdateRegistro(next)
    }

    const changeObjectivePhase = (code: string, phase: InterventionPhase) => {
        if (disabled) return
        const next = registroDesempenho.map((reg) => {
            if (reg.code !== code) return reg
            return {
                ...reg,
                phase,
            }
        })
        onUpdateRegistro(next)
    }

    const updateObjectiveTimer = (code: string, nextTimer: TargetTimerState) => {
        if (disabled) return
        const durSummary = computeDurationSummary(nextTimer)
        const next = registroDesempenho.map((reg) => {
            if (reg.code !== code) return reg
            const dttMetrics = computeDttMetrics(reg.dtt)
            const nextResult =
                dttMetrics.totalTrials > 0
                    ? dttMetrics.formattedResult
                    : durSummary.formattedSummary || reg.resultado || ''
            const nextAtingida =
                dttMetrics.totalTrials > 0
                    ? dttMetrics.suggestedAchieved
                    : durSummary.reachedTarget
                      ? 'sim'
                      : reg.atingida
            return {
                ...reg,
                durationTimer: nextTimer,
                resultado: nextResult,
                atingida: nextAtingida,
            }
        })
        onUpdateRegistro(next)
    }

    const adjustInterfering = (type: string, delta: number) => {
        if (disabled) return
        const existing = sessionInterfering.find((e) => e.type === type)
        if (!existing && delta > 0) {
            onUpdateSessionInterfering([...sessionInterfering, { type, count: delta }])
            return
        }
        const next = sessionInterfering
            .map((e) => (e.type === type ? { ...e, count: Math.max(0, e.count + delta) } : e))
            .filter((e) => e.count > 0)
        onUpdateSessionInterfering(next)
    }

    const handleSaveAbcEpisode = () => {
        if (disabled || !onUpdateAbcEpisodes) return
        const durationSec = abcElapsedSec > 0 ? abcElapsedSec : null
        const entry: AbcEpisodeEntry = {
            id: `abc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            recordedAtIso: new Date().toISOString(),
            antecedent: abcAntecedent,
            behavior: abcBehavior,
            intensity: abcIntensity,
            durationSec,
            consequence: abcConsequence,
            hypothesis: abcHypothesis,
            notes: abcNotes.trim().slice(0, 280) || undefined,
        }
        onUpdateAbcEpisodes([entry, ...abcEpisodes])
        setAbcNotes('')
        setAbcHypothesis(null)
        setAbcTimerAccMs(0)
        setAbcTimerRunningSince(null)
        setShowAbcDrawer(false)
    }

    const handleDeleteAbcEpisode = (episodeId: string) => {
        if (disabled || !onUpdateAbcEpisodes) return
        onUpdateAbcEpisodes(abcEpisodes.filter((e) => e.id !== episodeId))
    }

    const totalInterfering = sessionInterfering.reduce((acc, e) => acc + e.count, 0)
    const showOfflineWarning = !isOnline || (syncStatus === 'pending' && pendingOfflineCount > 0)

    return (
        <Card className="border-2 border-[#155E4B]/30 bg-[#FAFAF8] shadow-xs">
            <CardHeader className="pb-3 border-b border-border/60 bg-white rounded-t-xl space-y-2.5">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
                    <div>
                        <CardTitle className="text-sm font-semibold flex items-center gap-2 text-[#0F1F1B]">
                            <Target className="w-4 h-4 text-[#155E4B]" />
                            Modo Tatame · Coleta Rápida DTT / NET, Duração, Fases e ABC
                        </CardTitle>
                        <CardDescription className="text-xs mt-0.5">
                            Cada toque grava localmente no aparelho antes da rede. Independência, cronômetro monotônico, fases clínicas e episódios ABC sincronizam automaticamente.
                        </CardDescription>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {/* Badge Editorial de Sincronização Offline-First */}
                        {syncStatus === 'syncing' ? (
                            <Badge
                                variant="outline"
                                className="bg-slate-50 text-slate-700 border-slate-300 text-xs py-1 px-2.5 gap-1.5"
                            >
                                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#155E4B]" />
                                Sincronizando...
                            </Badge>
                        ) : showOfflineWarning ? (
                            <Badge
                                variant="outline"
                                className="bg-amber-50 text-amber-950 border-amber-300 text-xs py-1 px-2.5 gap-1.5"
                            >
                                <WifiOff className="w-3.5 h-3.5 text-amber-700" />
                                Modo Offline — Salvo neste aparelho ({Math.max(1, pendingOfflineCount)}{' '}
                                {Math.max(1, pendingOfflineCount) === 1 ? 'pendência' : 'pendências'})
                            </Badge>
                        ) : (
                            <Badge
                                variant="outline"
                                className="bg-[#E6F2EE] text-[#114D3E] border-[#C4E1D7] text-xs py-1 px-2.5 gap-1.5"
                            >
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#155E4B]" />
                                Sincronizado
                            </Badge>
                        )}

                        {onSyncNow && !disabled && (showOfflineWarning || syncStatus === 'pending') && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={onSyncNow}
                                disabled={syncStatus === 'syncing'}
                                className="min-h-[44px] px-3 text-xs font-medium border-[#155E4B]/40 text-[#114D3E] bg-white hover:bg-[#E6F2EE]/60 gap-1.5"
                            >
                                <RefreshCw
                                    className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                                />
                                Sincronizar agora
                            </Button>
                        )}

                        <Badge
                            variant="outline"
                            className="bg-[#E6F2EE] text-[#114D3E] border-[#C4E1D7] font-mono text-[11px]"
                        >
                            {registroDesempenho.length} objetivo(s) na sessão
                        </Badge>
                    </div>
                </div>
            </CardHeader>

            <CardContent className="pt-4 space-y-4">
                {registroDesempenho.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border bg-white p-6 text-center text-xs text-muted-foreground">
                        Selecione os objetivos da sessão na <strong>Seção 2</strong> para liberar os botões de coleta rápida 1-toque, o cronômetro monotônico e o seletor de fases clínicas.
                    </div>
                ) : (
                    <div className="space-y-4">
                        {registroDesempenho.map((reg) => {
                            const dtt = normalizeDtt(reg.dtt)
                            const metrics = computeDttMetrics(dtt)
                            const currentPhase = normalizeInterventionPhase(reg.phase)
                            const promotionHint = promotionHintsByCode[reg.code]

                            return (
                                <div
                                    key={reg.code}
                                    className="rounded-xl border border-border bg-white p-4 space-y-3.5 shadow-2xs"
                                >
                                    {/* Cabeçalho do objetivo */}
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <div className="min-w-0">
                                            <span className="font-mono text-xs font-semibold text-[#155E4B]">
                                                {reg.code}
                                            </span>
                                            <h4 className="text-sm font-semibold text-[#0F1F1B] leading-snug">
                                                {reg.title}
                                            </h4>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                                            <Badge
                                                variant="outline"
                                                className={`font-mono text-xs px-2.5 py-1 ${
                                                    metrics.totalTrials === 0
                                                        ? 'bg-slate-50 text-slate-600'
                                                        : metrics.pctIndependent >= 80
                                                          ? 'bg-[#E6F2EE] text-[#114D3E] border-[#C4E1D7]'
                                                          : metrics.pctIndependent >= 50
                                                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                                                            : 'bg-rose-50 text-rose-800 border-rose-200'
                                                }`}
                                            >
                                                {metrics.totalTrials > 0
                                                    ? `${metrics.independent}/${metrics.totalTrials} · ${metrics.pctIndependent}% indep.`
                                                    : '0 tentativas'}
                                            </Badge>

                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                disabled={disabled || !dtt.history || dtt.history.length === 0}
                                                onClick={() => undoLastTrial(reg.code)}
                                                className="min-h-[44px] sm:min-h-[36px] px-2.5 text-xs gap-1"
                                                title="Desfazer último toque"
                                            >
                                                <Undo2 className="w-3.5 h-3.5" />
                                                Desfazer
                                            </Button>

                                            <AlertDialog>
                                                <AlertDialogTrigger asChild>
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="sm"
                                                        disabled={disabled || metrics.totalTrials === 0}
                                                        className="min-h-[44px] sm:min-h-[36px] px-2.5 text-xs gap-1 text-muted-foreground hover:text-destructive"
                                                        title="Zerar tentativas deste objetivo"
                                                    >
                                                        <RotateCcw className="w-3.5 h-3.5" />
                                                        Zerar
                                                    </Button>
                                                </AlertDialogTrigger>
                                                <AlertDialogContent>
                                                    <AlertDialogHeader>
                                                        <AlertDialogTitle>
                                                            Zerar tentativas de {reg.code}?
                                                        </AlertDialogTitle>
                                                        <AlertDialogDescription>
                                                            Todas as {metrics.totalTrials} tentativa(s) registradas para este objetivo nesta sessão serão limpas. Esta ação não pode ser desfeita.
                                                        </AlertDialogDescription>
                                                    </AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                                        <AlertDialogAction
                                                            onClick={() => resetObjectiveTrials(reg.code)}
                                                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                                        >
                                                            Confirmar e zerar
                                                        </AlertDialogAction>
                                                    </AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                        </div>
                                    </div>

                                    {/* Seletor de Fase Clínica da Intervenção */}
                                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                        <span className="text-[11px] font-medium text-muted-foreground mr-1 inline-flex items-center gap-1">
                                            <Layers className="w-3.5 h-3.5 text-[#155E4B]" />
                                            Fase clínica:
                                        </span>
                                        {INTERVENTION_PHASE_OPTIONS.map((opt) => {
                                            const active = currentPhase === opt.value
                                            return (
                                                <button
                                                    key={opt.value}
                                                    type="button"
                                                    disabled={disabled}
                                                    onClick={() => changeObjectivePhase(reg.code, opt.value)}
                                                    className={`min-h-[44px] sm:min-h-[34px] px-3 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                                                        active
                                                            ? 'bg-[#155E4B] border-[#155E4B] text-white'
                                                            : 'bg-[#FAFAF8] border-border text-muted-foreground hover:text-foreground'
                                                    }`}
                                                >
                                                    {opt.label} ({opt.shortCode})
                                                </button>
                                            )
                                        })}
                                    </div>

                                    {/* Sugestão não-bloqueante de promoção de fase */}
                                    {promotionHint && currentPhase !== promotionHint.targetPhase && (
                                        <div className="rounded-lg border border-[#C4E1D7] bg-[#E6F2EE]/55 px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                                            <span className="text-[#114D3E] leading-snug">
                                                {promotionHint.message}
                                            </span>
                                            {!disabled && (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() =>
                                                        changeObjectivePhase(reg.code, promotionHint.targetPhase)
                                                    }
                                                    className="min-h-[44px] sm:min-h-[32px] bg-white border-[#155E4B]/40 text-[#114D3E] text-xs gap-1 shrink-0"
                                                >
                                                    <ArrowUpRight className="w-3.5 h-3.5" />
                                                    Promover para {promotionHint.targetLabel}
                                                </Button>
                                            )}
                                        </div>
                                    )}

                                    {/* 3 Botões Táteis Grandes (min 54px para uso no tatame/tablet/celular) */}
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                        <button
                                            type="button"
                                            disabled={disabled}
                                            onClick={() => applyTrial(reg.code, 'independent')}
                                            className="min-h-[54px] px-4 rounded-lg bg-[#155E4B] hover:bg-[#0F493A] active:scale-[0.985] text-white font-semibold text-sm flex items-center justify-between transition-all cursor-pointer disabled:opacity-60"
                                        >
                                            <span className="inline-flex items-center gap-2">
                                                <Check className="w-4 h-4" strokeWidth={2.4} />
                                                + Independente
                                            </span>
                                            <span className="font-mono text-base bg-white/15 px-2.5 py-0.5 rounded tabular-nums">
                                                {dtt.independent}
                                            </span>
                                        </button>

                                        <button
                                            type="button"
                                            disabled={disabled}
                                            onClick={() => applyTrial(reg.code, 'prompted')}
                                            className="min-h-[54px] px-4 rounded-lg border-2 border-amber-300 bg-amber-50 hover:bg-amber-100/80 active:scale-[0.985] text-amber-950 font-semibold text-sm flex items-center justify-between transition-all cursor-pointer disabled:opacity-60"
                                        >
                                            <span className="inline-flex items-center gap-2">
                                                <HandHelping className="w-4 h-4 text-amber-700" strokeWidth={2} />
                                                A · Com Ajuda
                                            </span>
                                            <span className="font-mono text-base bg-amber-200/70 text-amber-950 px-2.5 py-0.5 rounded tabular-nums">
                                                {dtt.prompted}
                                            </span>
                                        </button>

                                        <button
                                            type="button"
                                            disabled={disabled}
                                            onClick={() => applyTrial(reg.code, 'error')}
                                            className="min-h-[54px] px-4 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 active:scale-[0.985] text-slate-800 font-semibold text-sm flex items-center justify-between transition-all cursor-pointer disabled:opacity-60"
                                        >
                                            <span className="inline-flex items-center gap-2">
                                                <X className="w-4 h-4 text-rose-600" strokeWidth={2.2} />
                                                − Erro / Sem Resp.
                                            </span>
                                            <span className="font-mono text-base bg-slate-200/80 text-slate-900 px-2.5 py-0.5 rounded tabular-nums">
                                                {dtt.error}
                                            </span>
                                        </button>
                                    </div>

                                    {/* Seletor rápido de nível de dica (Prompt Fading) */}
                                    <div className="pt-2 border-t border-border/50 flex flex-wrap items-center gap-1.5">
                                        <span className="text-[11px] font-medium text-muted-foreground mr-1">
                                            Nível de dica predominante:
                                        </span>
                                        {PROMPT_LEVEL_OPTIONS.map((opt) => {
                                            const active = dtt.promptLevel === opt.value
                                            return (
                                                <button
                                                    key={opt.value}
                                                    type="button"
                                                    disabled={disabled}
                                                    onClick={() => changePromptLevel(reg.code, opt.value)}
                                                    className={`min-h-[44px] sm:min-h-[32px] px-2.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                                                        active
                                                            ? 'bg-[#0F1F1B] border-[#0F1F1B] text-white'
                                                            : 'bg-[#FAFAF8] border-border text-muted-foreground hover:text-foreground'
                                                    }`}
                                                >
                                                    {opt.shortLabel}
                                                </button>
                                            )
                                        })}
                                    </div>

                                    {/* Cronômetro Monotônico de Duração por Alvo */}
                                    <TargetDurationTimer
                                        objectiveCode={reg.code}
                                        timer={reg.durationTimer}
                                        disabled={disabled}
                                        onChange={(nextTimer) => updateObjectiveTimer(reg.code, nextTimer)}
                                    />

                                    {/* Trilha visual das últimas 15 tentativas */}
                                    {dtt.history && dtt.history.length > 0 && (
                                        <div className="flex flex-wrap items-center gap-1 pt-1">
                                            <span className="text-[10px] text-muted-foreground mr-1">
                                                Sequência:
                                            </span>
                                            {dtt.history.slice(-15).map((ev, i) => (
                                                <span
                                                    key={`${reg.code}-h-${i}`}
                                                    className={`w-5 h-5 rounded text-[10px] font-mono font-semibold inline-flex items-center justify-center ${
                                                        ev === 'independent'
                                                            ? 'bg-[#155E4B] text-white'
                                                            : ev === 'prompted'
                                                              ? 'bg-amber-200 text-amber-950'
                                                              : 'bg-slate-200 text-slate-700'
                                                    }`}
                                                >
                                                    {ev === 'independent' ? '+' : ev === 'prompted' ? 'A' : '−'}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                )}

                {/* Contador Rápido de Comportamentos Interferentes + Registro Comportamental ABC */}
                <div className="rounded-xl border border-amber-200/80 bg-white p-4 space-y-3.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                            <div>
                                <p className="text-xs font-semibold text-[#0F1F1B]">
                                    Comportamentos Interferentes (1 Toque) e Registro Funcional ABC
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                    Registre frequência rápida ou abra a ficha tátil ABC (Antecedente, Comportamento e Consequência) em 15 segundos.
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline" className="font-mono text-xs">
                                Frequência: {totalInterfering}
                            </Badge>
                            <Badge
                                variant="outline"
                                className="font-mono text-xs bg-[#FAFAF8] text-[#0F1F1B]"
                            >
                                Episódios ABC: {abcEpisodes.length}
                            </Badge>
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                        {INTERFERING_BEHAVIOR_PRESETS.map((preset) => {
                            const count =
                                sessionInterfering.find((e) => e.type === preset)?.count || 0
                            const selected = selectedInterferingType === preset
                            return (
                                <button
                                    key={preset}
                                    type="button"
                                    disabled={disabled}
                                    onClick={() => setSelectedInterferingType(preset)}
                                    className={`min-h-[44px] sm:min-h-[36px] px-3 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                                        selected
                                            ? 'bg-amber-600 border-amber-600 text-white'
                                            : 'bg-[#FAFAF8] border-border text-foreground hover:bg-amber-50'
                                    }`}
                                >
                                    <span>{preset}</span>
                                    {count > 0 && (
                                        <span
                                            className={`font-mono text-[11px] px-1.5 rounded ${
                                                selected ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-900'
                                            }`}
                                        >
                                            {count}
                                        </span>
                                    )}
                                </button>
                            )
                        })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Button
                            type="button"
                            size="sm"
                            disabled={disabled}
                            onClick={() => adjustInterfering(selectedInterferingType, 1)}
                            className="min-h-[44px] px-4 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold gap-1.5"
                        >
                            <Plus className="w-4 h-4" />
                            Registrar +1 ({selectedInterferingType})
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={
                                disabled ||
                                (sessionInterfering.find((e) => e.type === selectedInterferingType)
                                    ?.count || 0) === 0
                            }
                            onClick={() => adjustInterfering(selectedInterferingType, -1)}
                            className="min-h-[44px] px-3 text-xs gap-1"
                        >
                            <Minus className="w-3.5 h-3.5" />
                            Remover 1
                        </Button>

                        {onUpdateAbcEpisodes && (
                            <Button
                                type="button"
                                size="sm"
                                variant={showAbcDrawer ? 'default' : 'outline'}
                                disabled={disabled}
                                onClick={() => setShowAbcDrawer((prev) => !prev)}
                                className={`min-h-[44px] px-4 text-xs font-semibold gap-1.5 ${
                                    showAbcDrawer
                                        ? 'bg-[#0F1F1B] hover:bg-[#0F1F1B]/90 text-white'
                                        : 'border-[#155E4B] text-[#114D3E] bg-[#E6F2EE]/50 hover:bg-[#E6F2EE]'
                                }`}
                            >
                                <ClipboardList className="w-4 h-4" />
                                {showAbcDrawer ? 'Fechar Ficha ABC' : 'Registrar Episódio ABC'}
                            </Button>
                        )}
                    </div>

                    {/* Gaveta Tátil de Registro Comportamental ABC */}
                    {showAbcDrawer && onUpdateAbcEpisodes && (
                        <div className="rounded-xl border border-[#155E4B]/30 bg-[#FAFAF8] p-4 space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/70 pb-2.5">
                                <div className="flex items-center gap-2">
                                    <Activity className="w-4 h-4 text-[#155E4B]" />
                                    <h5 className="text-xs font-semibold text-[#0F1F1B]">
                                        Ficha Rápida ABC (Antecedente, Comportamento e Consequência)
                                    </h5>
                                </div>
                                {/* Cronômetro opcional do episódio ABC */}
                                <div className="flex items-center gap-1.5">
                                    <Timer className="w-3.5 h-3.5 text-muted-foreground" />
                                    <span className="font-mono text-xs font-semibold tabular-nums px-2 py-0.5 rounded bg-white border border-border">
                                        {formatDurationMmSs(abcElapsedSec)}
                                    </span>
                                    {abcTimerRunningSince === null ? (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() => setAbcTimerRunningSince(Date.now())}
                                            className="min-h-[44px] sm:min-h-[32px] px-2.5 text-xs gap-1"
                                        >
                                            <Play className="w-3 h-3" />
                                            Cronometrar
                                        </Button>
                                    ) : (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() => {
                                                setAbcTimerAccMs(
                                                    (acc) =>
                                                        acc +
                                                        Math.max(0, Date.now() - abcTimerRunningSince)
                                                )
                                                setAbcTimerRunningSince(null)
                                            }}
                                            className="min-h-[44px] sm:min-h-[32px] px-2.5 text-xs gap-1 border-amber-300 bg-amber-50 text-amber-950"
                                        >
                                            <Pause className="w-3 h-3" />
                                            Pausar
                                        </Button>
                                    )}
                                </div>
                            </div>

                            {/* A — Antecedente */}
                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold text-[#0F1F1B]">
                                    A — Antecedente
                                </Label>
                                <div className="flex flex-wrap gap-1.5">
                                    {ABC_ANTECEDENT_OPTIONS.map((opt) => (
                                        <button
                                            key={opt}
                                            type="button"
                                            onClick={() => setAbcAntecedent(opt)}
                                            className={`min-h-[44px] px-3 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                                                abcAntecedent === opt
                                                    ? 'bg-[#155E4B] border-[#155E4B] text-white'
                                                    : 'bg-white border-border text-foreground hover:bg-[#E6F2EE]/40'
                                            }`}
                                        >
                                            {opt}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* B — Comportamento e Intensidade */}
                            <div className="space-y-2.5">
                                <Label className="text-xs font-semibold text-[#0F1F1B]">
                                    B — Comportamento Observado
                                </Label>
                                <div className="flex flex-wrap gap-1.5">
                                    {ABC_BEHAVIOR_OPTIONS.map((opt) => (
                                        <button
                                            key={opt}
                                            type="button"
                                            onClick={() => setAbcBehavior(opt)}
                                            className={`min-h-[44px] px-3 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                                                abcBehavior === opt
                                                    ? 'bg-[#155E4B] border-[#155E4B] text-white'
                                                    : 'bg-white border-border text-foreground hover:bg-[#E6F2EE]/40'
                                            }`}
                                        >
                                            {opt}
                                        </button>
                                    ))}
                                </div>

                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                    <span className="text-xs font-medium text-muted-foreground">
                                        Intensidade:
                                    </span>
                                    {ABC_INTENSITY_OPTIONS.map((opt) => (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => setAbcIntensity(opt.value)}
                                            className={`min-h-[44px] px-3.5 rounded-md border text-xs font-semibold cursor-pointer transition-colors ${
                                                abcIntensity === opt.value
                                                    ? opt.value === 'alta'
                                                        ? 'bg-rose-700 border-rose-700 text-white'
                                                        : opt.value === 'moderada'
                                                          ? 'bg-amber-600 border-amber-600 text-white'
                                                          : 'bg-[#0F1F1B] border-[#0F1F1B] text-white'
                                                    : 'bg-white border-border text-foreground hover:bg-muted/50'
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* C — Consequência / Manejo */}
                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold text-[#0F1F1B]">
                                    C — Consequência / Manejo Aplicado
                                </Label>
                                <div className="flex flex-wrap gap-1.5">
                                    {ABC_CONSEQUENCE_OPTIONS.map((opt) => (
                                        <button
                                            key={opt}
                                            type="button"
                                            onClick={() => setAbcConsequence(opt)}
                                            className={`min-h-[44px] px-3 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                                                abcConsequence === opt
                                                    ? 'bg-[#155E4B] border-[#155E4B] text-white'
                                                    : 'bg-white border-border text-foreground hover:bg-[#E6F2EE]/40'
                                            }`}
                                        >
                                            {opt}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Hipótese Funcional (opcional) */}
                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold text-[#0F1F1B]">
                                    Hipótese Funcional (opcional)
                                </Label>
                                <div className="flex flex-wrap gap-1.5">
                                    {ABC_HYPOTHESIS_OPTIONS.map((opt) => {
                                        const active = abcHypothesis === opt.value
                                        return (
                                            <button
                                                key={opt.value}
                                                type="button"
                                                onClick={() =>
                                                    setAbcHypothesis(active ? null : opt.value)
                                                }
                                                className={`min-h-[44px] px-3 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                                                    active
                                                        ? 'bg-[#0F1F1B] border-[#0F1F1B] text-white'
                                                        : 'bg-white border-border text-muted-foreground hover:text-foreground'
                                                }`}
                                            >
                                                {opt.label}
                                            </button>
                                        )
                                    })}
                                </div>
                            </div>

                            {/* Observação curta (máx 280 chars) */}
                            <div className="space-y-1">
                                <div className="flex items-center justify-between">
                                    <Label htmlFor="abc-notes-input" className="text-xs font-medium text-muted-foreground">
                                        Observação breve (opcional)
                                    </Label>
                                    <span className="text-[11px] text-muted-foreground tabular-nums">
                                        {abcNotes.length}/280
                                    </span>
                                </div>
                                <Textarea
                                    id="abc-notes-input"
                                    rows={2}
                                    maxLength={280}
                                    value={abcNotes}
                                    onChange={(e) => setAbcNotes(e.target.value.slice(0, 280))}
                                    placeholder="Contexto objetivo observável (sem dados pessoais identificáveis)..."
                                    className="bg-white text-base sm:text-xs"
                                />
                            </div>

                            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setShowAbcDrawer(false)}
                                    className="min-h-[44px] px-4 text-xs"
                                >
                                    Cancelar
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={handleSaveAbcEpisode}
                                    className="min-h-[44px] px-4 bg-[#155E4B] hover:bg-[#0F493A] text-white text-xs font-semibold gap-1.5"
                                >
                                    <Check className="w-4 h-4" />
                                    Salvar Episódio ABC
                                </Button>
                            </div>
                        </div>
                    )}

                    {/* Lista rápida de episódios ABC registrados na sessão */}
                    {abcEpisodes.length > 0 && (
                        <div className="pt-2 border-t border-border/60 space-y-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                Episódios ABC registrados nesta sessão ({abcEpisodes.length})
                            </p>
                            <div className="space-y-1.5">
                                {abcEpisodes.map((ep) => {
                                    const intensityMeta =
                                        ABC_INTENSITY_OPTIONS.find((i) => i.value === ep.intensity) ||
                                        ABC_INTENSITY_OPTIONS[1]
                                    return (
                                        <div
                                            key={ep.id}
                                            className="rounded-lg border border-border bg-[#FAFAF8] p-2.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs"
                                        >
                                            <div className="space-y-1 min-w-0">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <Badge
                                                        variant="outline"
                                                        className={`text-[10px] font-semibold ${intensityMeta.badgeClass}`}
                                                    >
                                                        Intensidade {intensityMeta.label}
                                                    </Badge>
                                                    {ep.hypothesis && (
                                                        <Badge variant="outline" className="text-[10px] bg-white">
                                                            Hipótese: {getAbcHypothesisLabel(ep.hypothesis)}
                                                        </Badge>
                                                    )}
                                                    {ep.durationSec && ep.durationSec > 0 && (
                                                        <Badge variant="outline" className="font-mono text-[10px] bg-white tabular-nums">
                                                            Duração: {formatDurationMmSs(ep.durationSec)}
                                                        </Badge>
                                                    )}
                                                </div>
                                                <p className="text-foreground leading-snug">
                                                    <strong>A:</strong> {ep.antecedent} · <strong>B:</strong>{' '}
                                                    {ep.behavior} · <strong>C:</strong> {ep.consequence}
                                                </p>
                                                {ep.notes && (
                                                    <p className="text-[11px] text-muted-foreground">
                                                        {ep.notes}
                                                    </p>
                                                )}
                                            </div>
                                            {!disabled && onUpdateAbcEpisodes && (
                                                <AlertDialog>
                                                    <AlertDialogTrigger asChild>
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="sm"
                                                            className="min-h-[44px] sm:min-h-[32px] text-xs text-muted-foreground hover:text-destructive shrink-0"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </Button>
                                                    </AlertDialogTrigger>
                                                    <AlertDialogContent>
                                                        <AlertDialogHeader>
                                                            <AlertDialogTitle>
                                                                Excluir episódio ABC?
                                                            </AlertDialogTitle>
                                                            <AlertDialogDescription>
                                                                Este registro comportamental ABC será removido da sessão atual.
                                                            </AlertDialogDescription>
                                                        </AlertDialogHeader>
                                                        <AlertDialogFooter>
                                                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                                            <AlertDialogAction
                                                                onClick={() => handleDeleteAbcEpisode(ep.id)}
                                                                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                                            >
                                                                Excluir
                                                            </AlertDialogAction>
                                                        </AlertDialogFooter>
                                                    </AlertDialogContent>
                                                </AlertDialog>
                                            )}
                                        </div>
                                    )
                                })}
                            </div>
                        </div>
                    )}
                </div>
            </CardContent>
        </Card>
    )
}
