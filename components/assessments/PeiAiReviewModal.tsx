'use client'

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
    Brain,
    CheckCircle2,
    ExternalLink,
    FileCheck2,
    Loader2,
    ShieldCheck,
} from 'lucide-react'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import { toast } from 'sonner'
import {
    INTERVENTION_PHASE_OPTIONS,
    PROMPT_LEVEL_OPTIONS,
    type InterventionPhase,
    type PromptLevel,
} from '@/lib/session-plans/learning-curve'
import type { PeiGoalSuggestion } from '@/lib/assessments/pei-generator'

interface ActivePlanOption {
    id: string
    title: string
    methodology?: string | null
    start_date?: string | null
}

export interface PeiGenerationPayload {
    assessmentId: string
    protocolKey: string
    protocolName: string
    cycleNumber: number
    ageMonths: number | null
    clinicalRationale: string
    goals: PeiGoalSuggestion[]
    activePlans: ActivePlanOption[]
    suggestedNewPlanTitle: string
    aiMeta: {
        provider: string
        model: string
        fromCache: boolean
        lgpdShielded: boolean
        piiSent: boolean
        disclaimer: string
    }
}

interface EditableGoalRow extends PeiGoalSuggestion {
    selected: boolean
}

interface PeiAiReviewModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    patientId: string
    data: PeiGenerationPayload | null
    isLoading: boolean
    onCommitted: () => Promise<void> | void
}

export function PeiAiReviewModal({
    open,
    onOpenChange,
    patientId,
    data,
    isLoading,
    onCommitted,
}: PeiAiReviewModalProps) {
    const router = useRouter()
    const [rows, setRows] = useState<EditableGoalRow[]>([])
    const [targetPlanId, setTargetPlanId] = useState<string>('__new__')
    const [newPlanTitle, setNewPlanTitle] = useState<string>('')
    const [isCommitting, setIsCommitting] = useState(false)

    useEffect(() => {
        if (!data) {
            setRows([])
            return
        }
        setRows(data.goals.map((g) => ({ ...g, selected: true })))
        setTargetPlanId(data.activePlans?.[0]?.id || '__new__')
        setNewPlanTitle(data.suggestedNewPlanTitle || `PEI · ${data.protocolName}`)
    }, [data])

    const selectedCount = rows.filter((r) => r.selected).length

    const updateRow = <K extends keyof EditableGoalRow>(
        index: number,
        field: K,
        value: EditableGoalRow[K]
    ) => {
        setRows((prev) =>
            prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
        )
    }

    const handleToggleAll = (checked: boolean) => {
        setRows((prev) => prev.map((r) => ({ ...r, selected: checked })))
    }

    const handleCommit = async () => {
        if (!data) return
        const approvedGoals = rows
            .filter((r) => r.selected)
            .map(({ selected: _selected, ...goal }) => goal)

        if (approvedGoals.length === 0) {
            toast.warning('Selecione ao menos 1 meta para incorporar ao PEI.')
            return
        }

        setIsCommitting(true)
        try {
            const res = await fetch(
                `/api/patients/${encodeURIComponent(patientId)}/assessments/${encodeURIComponent(data.assessmentId)}/commit-pei`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        planId: targetPlanId === '__new__' ? null : targetPlanId,
                        createNewPlanTitle:
                            targetPlanId === '__new__' ? newPlanTitle.trim() : undefined,
                        goals: approvedGoals,
                    }),
                }
            )

            const json = await res.json()
            if (!res.ok || !json.success) {
                toast.error(json.error || 'Erro ao gravar metas no Plano Terapêutico.')
                return
            }

            const inserted = Number(json.data?.inserted_count || 0)
            const skipped = Number(json.data?.skipped_duplicates || 0)

            toast.success(
                inserted > 0
                    ? `${inserted} meta(s) incorporada(s) em "${json.data.plan_title}"${skipped > 0 ? ` (${skipped} duplicada(s) ignorada(s))` : ''}.`
                    : 'Todas as metas selecionadas já estavam registradas neste PEI.',
                {
                    action: {
                        label: 'Abrir Planos Terapêuticos',
                        onClick: () => router.push('/dashboard/planos-terapeuticos'),
                    },
                }
            )

            onOpenChange(false)
            await onCommitted()
        } catch {
            toast.error('Erro de conexão ao salvar metas no PEI.')
        } finally {
            setIsCommitting(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-4xl w-[96vw] max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="text-base font-semibold flex items-center gap-2 text-[#0F1F1B]">
                        <Brain className="w-5 h-5 text-[#155E4B]" />
                        Revisão de Sugestão de PEI (CliniGo IA)
                    </DialogTitle>
                    <DialogDescription className="text-xs">
                        Revise, edite e aprove as metas operacionais antes de gravá-las no Plano Terapêutico Individualizado do paciente.
                    </DialogDescription>
                </DialogHeader>

                {isLoading ? (
                    <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
                        <Loader2 className="w-7 h-7 animate-spin text-[#155E4B]" />
                        <div className="space-y-1">
                            <p className="text-sm font-medium text-[#0F1F1B]">
                                Estruturando metas prioritárias sob Escudo LGPD...
                            </p>
                            <p className="text-xs text-muted-foreground max-w-md">
                                Apenas os códigos técnicos dos marcos em emergência (+/-) e estruturantes (-) e a faixa etária em meses são analisados. Nenhum dado pessoal sai do servidor.
                            </p>
                        </div>
                    </div>
                ) : !data ? (
                    <div className="py-8 text-center text-xs text-muted-foreground">
                        Nenhuma sugestão carregada no momento.
                    </div>
                ) : (
                    <div className="space-y-4 py-1 text-xs">
                        {/* Aviso Institucional de Governança Clínica e LGPD */}
                        <div className="rounded-lg border border-[#C4E1D7] bg-[#E6F2EE]/55 p-3.5 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="font-semibold text-[#114D3E] flex items-center gap-1.5">
                                    <ShieldCheck className="w-4 h-4 text-[#155E4B]" />
                                    Governança Clínica e Escudo LGPD Ativo
                                </p>
                                <Badge variant="outline" className="bg-white border-[#C4E1D7] text-[#114D3E] text-[10px]">
                                    Zero PII enviado · {data.aiMeta.provider === 'local-fallback' ? 'Motor Determinístico Local' : 'CliniGo IA'}
                                </Badge>
                            </div>
                            <p className="text-[#0F1F1B]/85 leading-relaxed">
                                {data.aiMeta.disclaimer}
                            </p>
                            <p className="text-[11px] text-muted-foreground leading-relaxed">
                                {data.clinicalRationale}
                            </p>
                        </div>

                        {/* Seleção do Plano Terapêutico de destino */}
                        <div className="rounded-lg border border-border bg-[#FAFAF8] p-3.5 space-y-3">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                    <Label htmlFor="pei-target-plan" className="text-xs font-semibold text-foreground">
                                        Plano Terapêutico (PTI/PEI) de destino
                                    </Label>
                                    <Select value={targetPlanId} onValueChange={setTargetPlanId}>
                                        <SelectTrigger id="pei-target-plan" className="min-h-[44px] sm:min-h-[38px] bg-white text-base sm:text-xs">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {data.activePlans.map((plan) => (
                                                <SelectItem key={plan.id} value={plan.id}>
                                                    {plan.title}
                                                </SelectItem>
                                            ))}
                                            <SelectItem value="__new__">
                                                Criar novo Plano Terapêutico automaticamente
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                {targetPlanId === '__new__' && (
                                    <div className="space-y-1.5">
                                        <Label htmlFor="pei-new-plan-title" className="text-xs font-semibold text-foreground">
                                            Título do novo PEI
                                        </Label>
                                        <Input
                                            id="pei-new-plan-title"
                                            value={newPlanTitle}
                                            onChange={(e) => setNewPlanTitle(e.target.value)}
                                            className="min-h-[44px] sm:min-h-[38px] bg-white text-base sm:text-xs"
                                            placeholder="Ex.: PEI · Operantes Verbais (Ciclo 1)"
                                        />
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Barra de seleção rápida */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-foreground">
                                Metas sugeridas para revisão ({selectedCount} de {rows.length} selecionada(s))
                            </span>
                            <div className="flex items-center gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleToggleAll(true)}
                                    className="min-h-[44px] sm:min-h-[32px] text-xs"
                                >
                                    Selecionar todas
                                </Button>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleToggleAll(false)}
                                    className="min-h-[44px] sm:min-h-[32px] text-xs"
                                >
                                    Desmarcar todas
                                </Button>
                            </div>
                        </div>

                        {/* Lista editável inline */}
                        <div className="space-y-3">
                            {rows.map((row, idx) => (
                                <div
                                    key={`${row.sourceMilestoneCode}-${idx}`}
                                    className={`rounded-xl border p-3.5 space-y-3 transition-colors ${
                                        row.selected
                                            ? 'border-[#155E4B]/40 bg-white'
                                            : 'border-border bg-muted/20 opacity-70'
                                    }`}
                                >
                                    <div className="flex items-start gap-3">
                                        <Checkbox
                                            id={`pei-goal-chk-${idx}`}
                                            checked={row.selected}
                                            onCheckedChange={(checked) =>
                                                updateRow(idx, 'selected', Boolean(checked))
                                            }
                                            className="mt-1"
                                        />
                                        <div className="flex-1 min-w-0 space-y-2.5">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <Badge variant="outline" className="font-mono text-[11px] bg-[#E6F2EE] text-[#114D3E] border-[#C4E1D7]">
                                                    {row.sourceMilestoneCode}
                                                </Badge>
                                                <Badge variant="outline" className="text-[11px]">
                                                    {row.domain}
                                                </Badge>
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                                <div className="space-y-1 md:col-span-2">
                                                    <Label className="text-[11px] text-muted-foreground">
                                                        Título operacional da meta
                                                    </Label>
                                                    <Input
                                                        value={row.goalTitle}
                                                        onChange={(e) =>
                                                            updateRow(idx, 'goalTitle', e.target.value)
                                                        }
                                                        className="min-h-[44px] sm:min-h-[36px] text-base sm:text-xs"
                                                    />
                                                </div>

                                                <div className="space-y-1">
                                                    <Label className="text-[11px] text-muted-foreground">
                                                        Critério de domínio
                                                    </Label>
                                                    <Input
                                                        value={row.masteryCriterion}
                                                        onChange={(e) =>
                                                            updateRow(idx, 'masteryCriterion', e.target.value)
                                                        }
                                                        className="min-h-[44px] sm:min-h-[36px] text-base sm:text-xs"
                                                    />
                                                </div>

                                                <div className="space-y-1">
                                                    <Label className="text-[11px] text-muted-foreground">
                                                        Tipo de medição
                                                    </Label>
                                                    <Select
                                                        value={row.measurementType}
                                                        onValueChange={(v) =>
                                                            updateRow(
                                                                idx,
                                                                'measurementType',
                                                                v as 'PERCENTAGE_TRIALS' | 'DURATION_SECONDS'
                                                            )
                                                        }
                                                    >
                                                        <SelectTrigger className="min-h-[44px] sm:min-h-[36px] text-base sm:text-xs">
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            <SelectItem value="PERCENTAGE_TRIALS">
                                                                Percentual de tentativas (DTT/NET)
                                                            </SelectItem>
                                                            <SelectItem value="DURATION_SECONDS">
                                                                Duração em segundos (Cronômetro)
                                                            </SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                </div>

                                                <div className="space-y-1">
                                                    <Label className="text-[11px] text-muted-foreground">
                                                        Nível inicial de dica
                                                    </Label>
                                                    <Select
                                                        value={row.initialPromptLevel}
                                                        onValueChange={(v) =>
                                                            updateRow(
                                                                idx,
                                                                'initialPromptLevel',
                                                                v as PromptLevel
                                                            )
                                                        }
                                                    >
                                                        <SelectTrigger className="min-h-[44px] sm:min-h-[36px] text-base sm:text-xs">
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            {PROMPT_LEVEL_OPTIONS.map((opt) => (
                                                                <SelectItem key={opt.value} value={opt.value}>
                                                                    {opt.label}
                                                                </SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                </div>

                                                <div className="space-y-1">
                                                    <Label className="text-[11px] text-muted-foreground">
                                                        Fase clínica inicial recomendada
                                                    </Label>
                                                    <Select
                                                        value={row.recommendedInitialPhase}
                                                        onValueChange={(v) =>
                                                            updateRow(
                                                                idx,
                                                                'recommendedInitialPhase',
                                                                v as InterventionPhase
                                                            )
                                                        }
                                                    >
                                                        <SelectTrigger className="min-h-[44px] sm:min-h-[36px] text-base sm:text-xs">
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            {INTERVENTION_PHASE_OPTIONS.map((opt) => (
                                                                <SelectItem key={opt.value} value={opt.value}>
                                                                    {opt.label} ({opt.shortCode})
                                                                </SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                </div>

                                                <div className="space-y-1 md:col-span-2">
                                                    <Label className="text-[11px] text-muted-foreground">
                                                        Estratégia de ensino
                                                    </Label>
                                                    <Textarea
                                                        rows={2}
                                                        value={row.teachingStrategy}
                                                        onChange={(e) =>
                                                            updateRow(idx, 'teachingStrategy', e.target.value)
                                                        }
                                                        className="text-base sm:text-xs"
                                                    />
                                                </div>

                                                <div className="space-y-1 md:col-span-2">
                                                    <Label className="text-[11px] text-muted-foreground">
                                                        Orientação prática para casa / família
                                                    </Label>
                                                    <Textarea
                                                        rows={2}
                                                        value={row.familyHomeGuidance}
                                                        onChange={(e) =>
                                                            updateRow(idx, 'familyHomeGuidance', e.target.value)
                                                        }
                                                        className="text-base sm:text-xs"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                <DialogFooter className="gap-2 pt-2">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onOpenChange(false)}
                        disabled={isCommitting}
                        className="min-h-[44px] sm:min-h-[38px] text-xs"
                    >
                        Cancelar
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        onClick={handleCommit}
                        disabled={isLoading || isCommitting || selectedCount === 0}
                        className="min-h-[44px] sm:min-h-[38px] px-4 bg-[#155E4B] hover:bg-[#0F493A] text-white text-xs font-semibold gap-1.5"
                    >
                        {isCommitting ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                            <FileCheck2 className="w-4 h-4" />
                        )}
                        {isCommitting
                            ? 'Incorporando metas...'
                            : `Aprovar e Incorporar Metas ao PEI (${selectedCount})`}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
