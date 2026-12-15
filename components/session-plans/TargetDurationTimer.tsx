'use client'

import React, { useEffect, useState } from 'react'
import {
    CheckCircle2,
    Flag,
    Pause,
    Play,
    RotateCcw,
    Timer,
    Trash2,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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
import {
    computeDurationSummary,
    computeMonotonicElapsedMs,
    formatDurationMmSs,
    normalizeTargetTimer,
    type DurationTrialEntry,
    type TargetTimerState,
} from '@/lib/session-plans/learning-curve'

interface TargetDurationTimerProps {
    objectiveCode: string
    timer?: Partial<TargetTimerState> | null
    disabled?: boolean
    onChange: (nextTimer: TargetTimerState) => void
}

export function TargetDurationTimer({
    objectiveCode,
    timer,
    disabled = false,
    onChange,
}: TargetDurationTimerProps) {
    const normalized = normalizeTargetTimer(timer)
    const isRunning = normalized.runningSinceMs !== null
    const [nowMs, setNowMs] = useState<number>(() => Date.now())

    useEffect(() => {
        if (!isRunning) return
        setNowMs(Date.now())
        const interval = setInterval(() => {
            setNowMs(Date.now())
        }, 250)

        const handleVisibility = () => {
            if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
                setNowMs(Date.now())
            }
        }
        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', handleVisibility)
        }

        return () => {
            clearInterval(interval)
            if (typeof document !== 'undefined') {
                document.removeEventListener('visibilitychange', handleVisibility)
            }
        }
    }, [isRunning])

    const elapsedMs = computeMonotonicElapsedMs(normalized, nowMs)
    const elapsedSec = Math.floor(elapsedMs / 1000)
    const summary = computeDurationSummary(normalized)
    const liveReachedTarget =
        Boolean(normalized.targetDurationSec && normalized.targetDurationSec > 0) &&
        elapsedSec >= (normalized.targetDurationSec || 0)

    const handleStart = () => {
        if (disabled || isRunning) return
        const ts = Date.now()
        setNowMs(ts)
        onChange({
            ...normalized,
            runningSinceMs: ts,
        })
    }

    const handlePause = () => {
        if (disabled || !isRunning) return
        const ts = Date.now()
        const acc = computeMonotonicElapsedMs(normalized, ts)
        setNowMs(ts)
        onChange({
            ...normalized,
            accumulatedMs: acc,
            runningSinceMs: null,
        })
    }

    const handleRecordTrial = () => {
        if (disabled) return
        const ts = Date.now()
        const totalMs = computeMonotonicElapsedMs(normalized, ts)
        const sec = Math.max(1, Math.round(totalMs / 1000))
        const target = normalized.targetDurationSec ?? null
        const newEntry: DurationTrialEntry = {
            id: `${objectiveCode}-${ts}`,
            durationSec: sec,
            recordedAtIso: new Date(ts).toISOString(),
            metTarget: Boolean(target && target > 0 && sec >= target),
        }
        setNowMs(ts)
        onChange({
            ...normalized,
            accumulatedMs: 0,
            runningSinceMs: null,
            trials: [...normalized.trials, newEntry],
        })
    }

    const handleResetTimer = () => {
        if (disabled) return
        onChange({
            ...normalized,
            accumulatedMs: 0,
            runningSinceMs: null,
        })
    }

    const handleRemoveTrial = (trialId: string) => {
        if (disabled) return
        onChange({
            ...normalized,
            trials: normalized.trials.filter((t) => t.id !== trialId),
        })
    }

    const handleTargetChange = (rawValue: string) => {
        if (disabled) return
        const trimmed = rawValue.trim()
        if (!trimmed) {
            onChange({ ...normalized, targetDurationSec: null })
            return
        }
        const parsed = Math.max(1, Math.min(7200, Math.round(Number(trimmed) || 0)))
        onChange({ ...normalized, targetDurationSec: parsed })
    }

    return (
        <div className="rounded-lg border border-border/70 bg-[#FAFAF8] p-3 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                    <Timer className="w-4 h-4 text-[#155E4B] shrink-0" />
                    <span className="text-xs font-semibold text-[#0F1F1B]">
                        Cronômetro de Duração
                    </span>
                    <span
                        className={`font-mono text-base font-bold tabular-nums px-2.5 py-0.5 rounded-md border ${
                            isRunning
                                ? 'bg-[#E6F2EE] text-[#114D3E] border-[#155E4B]/40'
                                : 'bg-white text-[#0F1F1B] border-border'
                        }`}
                    >
                        {formatDurationMmSs(elapsedSec)}
                    </span>
                    {(summary.reachedTarget || liveReachedTarget) && (
                        <Badge
                            variant="outline"
                            className="bg-[#E6F2EE] text-[#114D3E] border-[#C4E1D7] text-[11px] gap-1"
                        >
                            <CheckCircle2 className="w-3 h-3" />
                            Meta de duração atingida
                        </Badge>
                    )}
                </div>

                <div className="flex items-center gap-2">
                    <label
                        htmlFor={`target-dur-${objectiveCode}`}
                        className="text-[11px] text-muted-foreground whitespace-nowrap"
                    >
                        Meta alvo (s):
                    </label>
                    <Input
                        id={`target-dur-${objectiveCode}`}
                        type="number"
                        min={1}
                        max={7200}
                        disabled={disabled}
                        placeholder="Ex: 120"
                        value={normalized.targetDurationSec ?? ''}
                        onChange={(e) => handleTargetChange(e.target.value)}
                        className="w-24 h-11 sm:h-9 text-base sm:text-xs bg-white tabular-nums"
                    />
                </div>
            </div>

            {/* Controles táteis (min 44px) */}
            <div className="flex flex-wrap items-center gap-2">
                {!isRunning ? (
                    <Button
                        type="button"
                        size="sm"
                        disabled={disabled}
                        onClick={handleStart}
                        className="min-h-[44px] px-3.5 bg-[#155E4B] hover:bg-[#0F493A] text-white text-xs font-semibold gap-1.5"
                    >
                        <Play className="w-3.5 h-3.5" />
                        Iniciar
                    </Button>
                ) : (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={disabled}
                        onClick={handlePause}
                        className="min-h-[44px] px-3.5 border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-semibold gap-1.5"
                    >
                        <Pause className="w-3.5 h-3.5" />
                        Pausar
                    </Button>
                )}

                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={disabled || elapsedMs < 500}
                    onClick={handleRecordTrial}
                    className="min-h-[44px] px-3.5 border-[#155E4B]/40 bg-white hover:bg-[#E6F2EE]/60 text-[#114D3E] text-xs font-semibold gap-1.5"
                >
                    <Flag className="w-3.5 h-3.5" />
                    Registrar Tomada
                </Button>

                <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={disabled || (elapsedMs === 0 && !isRunning)}
                    onClick={handleResetTimer}
                    className="min-h-[44px] px-3 text-xs text-muted-foreground hover:text-foreground gap-1"
                >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Zerar
                </Button>
            </div>

            {/* Resumo estatístico e tomadas registradas */}
            {summary.trialsCount > 0 && (
                <div className="pt-2 border-t border-border/60 space-y-2">
                    <div className="flex flex-wrap items-center gap-3 text-[11px] tabular-nums">
                        <span className="text-muted-foreground">
                            Melhor duração:{' '}
                            <strong className="text-[#114D3E]">
                                {formatDurationMmSs(summary.bestSec)}
                            </strong>
                        </span>
                        <span className="text-muted-foreground">
                            Duração média:{' '}
                            <strong className="text-foreground">
                                {formatDurationMmSs(summary.avgSec)}
                            </strong>
                        </span>
                        <span className="text-muted-foreground">
                            Duração acumulada:{' '}
                            <strong className="text-foreground">
                                {formatDurationMmSs(summary.totalSec)}
                            </strong>
                        </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                        {normalized.trials.map((trial, index) => (
                            <div
                                key={trial.id}
                                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-mono tabular-nums ${
                                    trial.metTarget
                                        ? 'bg-[#E6F2EE] border-[#C4E1D7] text-[#114D3E]'
                                        : 'bg-white border-border text-foreground'
                                }`}
                            >
                                <span>
                                    T{index + 1}: {formatDurationMmSs(trial.durationSec)}
                                </span>
                                {!disabled && (
                                    <AlertDialog>
                                        <AlertDialogTrigger asChild>
                                            <button
                                                type="button"
                                                aria-label={`Remover tomada ${index + 1}`}
                                                className="text-muted-foreground hover:text-destructive cursor-pointer p-0.5"
                                            >
                                                <Trash2 className="w-3 h-3" />
                                            </button>
                                        </AlertDialogTrigger>
                                        <AlertDialogContent>
                                            <AlertDialogHeader>
                                                <AlertDialogTitle>
                                                    Remover tomada de duração?
                                                </AlertDialogTitle>
                                                <AlertDialogDescription>
                                                    A tomada T{index + 1} ({formatDurationMmSs(trial.durationSec)}) será removida deste objetivo na sessão atual.
                                                </AlertDialogDescription>
                                            </AlertDialogHeader>
                                            <AlertDialogFooter>
                                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                                <AlertDialogAction
                                                    onClick={() => handleRemoveTrial(trial.id)}
                                                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                                >
                                                    Remover
                                                </AlertDialogAction>
                                            </AlertDialogFooter>
                                        </AlertDialogContent>
                                    </AlertDialog>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    )
}
