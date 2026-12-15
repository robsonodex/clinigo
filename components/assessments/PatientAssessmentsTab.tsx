'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { toast } from 'sonner'
import {
    BarChart3,
    Brain,
    CalendarClock,
    CheckCircle2,
    ClipboardCheck,
    Copy,
    FileSpreadsheet,
    Loader2,
    MoreHorizontal,
    Plus,
    Printer,
    RefreshCw,
    Save,
    Search,
    Target,
    Trash2,
    X,
} from 'lucide-react'
import { AssessmentCharts } from './AssessmentCharts'
import { ProtocolBuilderModal } from './ProtocolBuilderModal'
import { PeiAiReviewModal, type PeiGenerationPayload } from './PeiAiReviewModal'
import {
    addDaysToIsoDate,
    computeAssessmentSummaries,
    computeDomainComparison,
    computeReassessmentStatus,
    extractGoalCandidates,
} from '@/lib/assessments/scoring'
import type {
    AssessmentScoreValue,
    AssessmentScoresMap,
    ClinicalAssessmentProtocol,
    PatientClinicalAssessmentRecord,
} from '@/lib/assessments/types'

interface PatientAssessmentsTabProps {
    patientId: string
    patientName: string
    clinicName?: string | null
}

function formatDateBr(iso?: string | null): string {
    if (!iso) return 'Não agendada'
    const clean = String(iso).split('T')[0]
    const parts = clean.split('-')
    if (parts.length !== 3) return clean
    return `${parts[2]}/${parts[1]}/${parts[0]}`
}

function escapeHtml(text: string): string {
    return String(text || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
}

export function PatientAssessmentsTab({
    patientId,
    patientName,
    clinicName,
}: PatientAssessmentsTabProps) {
    const [loading, setLoading] = useState(true)
    const [protocols, setProtocols] = useState<ClinicalAssessmentProtocol[]>([])
    const [assessments, setAssessments] = useState<PatientClinicalAssessmentRecord[]>([])
    const [selectedAssessmentId, setSelectedAssessmentId] = useState<string | null>(null)
    const [compareAssessmentId, setCompareAssessmentId] = useState<string>('auto')
    const [viewMode, setViewMode] = useState<'charts' | 'checklist'>('charts')

    // Edicao local da avaliacao selecionada
    const [draftScores, setDraftScores] = useState<AssessmentScoresMap>({})
    const [draftNotes, setDraftNotes] = useState('')
    const [draftDate, setDraftDate] = useState('')
    const [draftInterval, setDraftInterval] = useState<number>(90)
    const [draftNextDate, setDraftNextDate] = useState('')
    const [draftLevels, setDraftLevels] = useState<number[]>([1, 2, 3, 4])
    const [isDirty, setIsDirty] = useState(false)
    const [isSaving, setIsSaving] = useState(false)

    // Filtros do checklist
    const [levelFilter, setLevelFilter] = useState<string>('all')
    const [domainFilter, setDomainFilter] = useState<string>('all')
    const [searchQuery, setSearchQuery] = useState('')

    // Modais
    const [newModalOpen, setNewModalOpen] = useState(false)
    const [newProtocolKey, setNewProtocolKey] = useState('denver_esdm')
    const [newAssessmentDate, setNewAssessmentDate] = useState(
        new Date().toISOString().split('T')[0]
    )
    const [newIntervalDays, setNewIntervalDays] = useState('90')
    const [newCloneSourceId, setNewCloneSourceId] = useState<string>('none')
    const [isCreating, setIsCreating] = useState(false)

    const [builderOpen, setBuilderOpen] = useState(false)
    const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null)
    const [isDeleting, setIsDeleting] = useState(false)

    const [promoteModalOpen, setPromoteModalOpen] = useState(false)
    const [selectedGoalCodes, setSelectedGoalCodes] = useState<Set<string>>(new Set())
    const [isPromoting, setIsPromoting] = useState(false)

    // Gerador Assistido de PEI via CliniGo IA
    const [peiModalOpen, setPeiModalOpen] = useState(false)
    const [isGeneratingPei, setIsGeneratingPei] = useState(false)
    const [peiPayload, setPeiPayload] = useState<PeiGenerationPayload | null>(null)

    const loadData = useCallback(
        async (preferredId?: string | null) => {
            setLoading(true)
            try {
                const res = await fetch(`/api/patients/${patientId}/assessments`, {
                    cache: 'no-store',
                })
                const json = await res.json()
                if (!res.ok || !json.success) {
                    toast.error(json.error || 'Erro ao carregar avaliações clínicas.')
                    return
                }
                const nextProtocols: ClinicalAssessmentProtocol[] = json.data.protocols || []
                const nextAssessments: PatientClinicalAssessmentRecord[] = json.data.assessments || []
                setProtocols(nextProtocols)
                setAssessments(nextAssessments)

                const targetId =
                    preferredId ||
                    (selectedAssessmentId && nextAssessments.some((a) => a.id === selectedAssessmentId)
                        ? selectedAssessmentId
                        : nextAssessments[0]?.id || null)

                setSelectedAssessmentId(targetId)
            } catch {
                toast.error('Erro de conexão ao carregar avaliações.')
            } finally {
                setLoading(false)
            }
        },
        [patientId, selectedAssessmentId]
    )

    useEffect(() => {
        loadData()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [patientId])

    const activeAssessment = useMemo(
        () => assessments.find((a) => a.id === selectedAssessmentId) || null,
        [assessments, selectedAssessmentId]
    )

    const activeProtocol = useMemo(() => {
        if (!activeAssessment) return null
        return protocols.find((p) => p.key === activeAssessment.protocol_key) || null
    }, [activeAssessment, protocols])

    // Sincronizar estado editavel quando trocar a avaliacao selecionada
    useEffect(() => {
        if (!activeAssessment) {
            setDraftScores({})
            setDraftNotes('')
            setDraftDate('')
            setDraftInterval(90)
            setDraftNextDate('')
            setDraftLevels([1, 2, 3, 4])
            setIsDirty(false)
            return
        }
        setDraftScores(activeAssessment.scores || {})
        setDraftNotes(activeAssessment.clinical_notes || '')
        setDraftDate(activeAssessment.assessment_date || '')
        setDraftInterval(Number(activeAssessment.reassessment_interval_days) || 90)
        setDraftNextDate(activeAssessment.next_reassessment_date || '')
        setDraftLevels(
            Array.isArray(activeAssessment.selected_levels) && activeAssessment.selected_levels.length > 0
                ? activeAssessment.selected_levels
                : activeProtocol?.levels.map((l) => l.level) || [1, 2, 3, 4]
        )
        setIsDirty(false)
        setLevelFilter('all')
        setDomainFilter('all')
        setSearchQuery('')
        setCompareAssessmentId('auto')
    }, [activeAssessment, activeProtocol])

    // Avaliacoes do mesmo protocolo ordenadas por ciclo crescente
    const sameProtocolAssessments = useMemo(() => {
        if (!activeAssessment) return []
        return assessments
            .filter((a) => a.protocol_key === activeAssessment.protocol_key)
            .sort((a, b) => a.cycle_number - b.cycle_number)
    }, [assessments, activeAssessment])

    // Avaliacao de comparacao (Linha de Base ou ciclo escolhido)
    const comparisonBaseline = useMemo(() => {
        if (!activeAssessment || sameProtocolAssessments.length < 2) return null
        if (compareAssessmentId === 'none') return null
        if (compareAssessmentId !== 'auto') {
            const explicit = sameProtocolAssessments.find((a) => a.id === compareAssessmentId)
            if (explicit && explicit.id !== activeAssessment.id) return explicit
        }
        // Padrao: primeira avaliacao anterior (Linha de Base)
        const earlier = sameProtocolAssessments.filter((a) => a.id !== activeAssessment.id)
        return earlier[0] || null
    }, [activeAssessment, sameProtocolAssessments, compareAssessmentId])

    const liveComputed = useMemo(() => {
        if (!activeProtocol) return null
        return computeAssessmentSummaries(activeProtocol, draftScores, draftLevels)
    }, [activeProtocol, draftScores, draftLevels])

    const baselineComputed = useMemo(() => {
        if (!activeProtocol || !comparisonBaseline) return null
        return computeAssessmentSummaries(
            activeProtocol,
            comparisonBaseline.scores || {},
            draftLevels
        )
    }, [activeProtocol, comparisonBaseline, draftLevels])

    const comparisonPoints = useMemo(() => {
        if (!liveComputed || !baselineComputed) return []
        return computeDomainComparison(baselineComputed.domainSummary, liveComputed.domainSummary)
    }, [liveComputed, baselineComputed])

    const reassessmentInfo = useMemo(() => {
        if (!activeAssessment) return null
        return computeReassessmentStatus(
            draftDate || activeAssessment.assessment_date,
            draftNextDate || activeAssessment.next_reassessment_date
        )
    }, [activeAssessment, draftDate, draftNextDate])

    const goalCandidates = useMemo(() => {
        if (!activeProtocol) return []
        return extractGoalCandidates(activeProtocol, draftScores, draftLevels)
    }, [activeProtocol, draftScores, draftLevels])

    const filteredItems = useMemo(() => {
        if (!activeProtocol) return []
        const q = searchQuery.trim().toLowerCase()
        const allowedLevels = new Set(draftLevels)
        return activeProtocol.items.filter((item) => {
            if (!allowedLevels.has(item.level)) return false
            if (levelFilter !== 'all' && item.level !== Number(levelFilter)) return false
            if (domainFilter !== 'all' && item.domainId !== domainFilter) return false
            if (
                q &&
                !item.title.toLowerCase().includes(q) &&
                !item.code.toLowerCase().includes(q) &&
                !(item.criterion || '').toLowerCase().includes(q)
            ) {
                return false
            }
            return true
        })
    }, [activeProtocol, draftLevels, levelFilter, domainFilter, searchQuery])

    const handleScoreItem = (code: string, value: AssessmentScoreValue) => {
        setDraftScores((prev) => {
            const current = prev[code]
            // Clicar novamente no mesmo valor desmarca
            if (current?.value === value) {
                const next = { ...prev }
                delete next[code]
                return next
            }
            return {
                ...prev,
                [code]: {
                    ...current,
                    value,
                },
            }
        })
        setIsDirty(true)
    }

    const handleItemNote = (code: string, note: string) => {
        setDraftScores((prev) => {
            const current = prev[code]
            if (!current) return prev
            return {
                ...prev,
                [code]: {
                    ...current,
                    note,
                },
            }
        })
        setIsDirty(true)
    }

    const handleToggleLevel = (lvl: number) => {
        setDraftLevels((prev) => {
            if (prev.includes(lvl)) {
                if (prev.length === 1) {
                    toast.info('Mantenha ao menos 1 nível selecionado.')
                    return prev
                }
                return prev.filter((x) => x !== lvl)
            }
            return [...prev, lvl].sort((a, b) => a - b)
        })
        setIsDirty(true)
    }

    const handleSaveAssessment = async (nextStatus?: 'draft' | 'completed') => {
        if (!activeAssessment) return
        setIsSaving(true)
        try {
            const res = await fetch(
                `/api/patients/${patientId}/assessments/${activeAssessment.id}`,
                {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        assessment_date: draftDate || activeAssessment.assessment_date,
                        reassessment_interval_days: draftInterval,
                        next_reassessment_date: draftNextDate || null,
                        selected_levels: draftLevels,
                        status: nextStatus || activeAssessment.status,
                        scores: draftScores,
                        clinical_notes: draftNotes,
                    }),
                }
            )
            const json = await res.json()
            if (!res.ok || !json.success) {
                toast.error(json.error || 'Erro ao salvar avaliação.')
                return
            }

            setAssessments((prev) =>
                prev.map((row) => (row.id === json.data.id ? json.data : row))
            )
            setIsDirty(false)
            toast.success(
                nextStatus === 'completed'
                    ? 'Avaliação concluída e gráficos atualizados.'
                    : 'Rascunho salvo com sucesso.'
            )
            if (nextStatus === 'completed') {
                setViewMode('charts')
            }
        } catch {
            toast.error('Erro de conexão ao salvar avaliação.')
        } finally {
            setIsSaving(false)
        }
    }

    const handleCreateAssessment = async (overrides?: {
        protocolKey?: string
        cloneFromId?: string
    }) => {
        const chosenKey = overrides?.protocolKey || newProtocolKey
        const chosenProtocol = protocols.find((p) => p.key === chosenKey)
        const interval = overrides?.protocolKey
            ? chosenProtocol?.defaultReassessmentDays || 90
            : Number(newIntervalDays) || chosenProtocol?.defaultReassessmentDays || 90
        const dateVal = overrides?.protocolKey
            ? new Date().toISOString().split('T')[0]
            : newAssessmentDate
        const cloneId =
            overrides?.cloneFromId ||
            (newCloneSourceId !== 'none' ? newCloneSourceId : undefined)

        setIsCreating(true)
        try {
            const res = await fetch(`/api/patients/${patientId}/assessments`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    protocol_key: chosenKey,
                    assessment_date: dateVal,
                    reassessment_interval_days: interval,
                    clone_from_assessment_id: cloneId,
                }),
            })
            const json = await res.json()
            if (!res.ok || !json.success) {
                toast.error(json.error || 'Erro ao criar avaliação.')
                return
            }

            toast.success(
                cloneId
                    ? `Reavaliação (Ciclo ${json.data.cycle_number}) criada com base no ciclo anterior.`
                    : `Avaliação "${json.data.protocol_name}" iniciada.`
            )
            setNewModalOpen(false)
            setNewCloneSourceId('none')
            await loadData(json.data.id)
            setViewMode('checklist')
        } catch {
            toast.error('Erro de conexão ao iniciar avaliação.')
        } finally {
            setIsCreating(false)
        }
    }

    const handleConfirmDelete = async () => {
        if (!deleteTargetId) return
        setIsDeleting(true)
        try {
            const res = await fetch(
                `/api/patients/${patientId}/assessments/${deleteTargetId}`,
                { method: 'DELETE' }
            )
            if (!res.ok) {
                toast.error('Erro ao excluir avaliação.')
                return
            }
            toast.success('Avaliação excluída com sucesso.')
            setDeleteTargetId(null)
            await loadData(null)
        } catch {
            toast.error('Erro de conexão ao excluir avaliação.')
        } finally {
            setIsDeleting(false)
        }
    }

    const handleOpenPromoteModal = () => {
        if (goalCandidates.length === 0) {
            toast.info(
                'Marque itens como Parcial (+/-) ou Não Adquirido (-) no checklist para promover para metas.'
            )
            return
        }
        // Pre-selecionar os primeiros 8 candidatos prioritarios (Em Emergencia +/- primeiro)
        setSelectedGoalCodes(new Set(goalCandidates.slice(0, 8).map((c) => c.code)))
        setPromoteModalOpen(true)
    }

    const handleOpenPeiGenerator = async () => {
        if (!activeAssessment) return
        if (goalCandidates.length === 0) {
            toast.info(
                'Pontue ao menos um marco como Em Emergência (+/-) ou Não Adquirido (-) no checklist antes de gerar sugestões de PEI.'
            )
            return
        }

        if (isDirty) {
            await handleSaveAssessment()
        }

        setPeiModalOpen(true)
        setIsGeneratingPei(true)
        setPeiPayload(null)

        try {
            const res = await fetch(
                `/api/patients/${encodeURIComponent(patientId)}/assessments/${encodeURIComponent(activeAssessment.id)}/generate-pei`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                }
            )
            const json = await res.json()
            if (!res.ok || !json.success) {
                toast.error(json.error || 'Não foi possível gerar sugestão de PEI.')
                setPeiModalOpen(false)
                return
            }
            setPeiPayload(json.data)
        } catch {
            toast.error('Erro de conexão ao gerar sugestão de PEI.')
            setPeiModalOpen(false)
        } finally {
            setIsGeneratingPei(false)
        }
    }

    const handleConfirmPromoteGoals = async () => {
        if (!activeAssessment || selectedGoalCodes.size === 0) return

        // Garantir que as pontuacoes mais recentes estejam salvas antes de promover
        if (isDirty) {
            await handleSaveAssessment()
        }

        setIsPromoting(true)
        try {
            const res = await fetch(
                `/api/patients/${patientId}/assessments/${activeAssessment.id}/promote-goals`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        item_codes: Array.from(selectedGoalCodes),
                    }),
                }
            )
            const json = await res.json()
            if (!res.ok || !json.success) {
                toast.error(json.error || 'Erro ao promover metas.')
                return
            }

            const inserted = json.data.inserted_count || 0
            const skipped = json.data.skipped_duplicates || 0
            toast.success(
                inserted > 0
                    ? `${inserted} meta(s) adicionada(s) em "${json.data.plan_title}"${skipped > 0 ? ` (${skipped} já existia(m))` : ''}.`
                    : 'Todas as metas selecionadas já estavam vinculadas ao Plano Terapêutico ativo.'
            )
            setPromoteModalOpen(false)
            await loadData(activeAssessment.id)
        } catch {
            toast.error('Erro de conexão ao promover metas.')
        } finally {
            setIsPromoting(false)
        }
    }

    const handlePrintWhiteLabelPdf = () => {
        if (!activeAssessment || !activeProtocol || !liveComputed) return
        const printWindow = window.open('', '_blank', 'width=960,height=780')
        if (!printWindow) {
            toast.error('Permita pop-ups no navegador para gerar o PDF de impressão.')
            return
        }

        const headerClinic = clinicName || 'Clínica Terapêutica'
        const hasComp = Boolean(comparisonBaseline && comparisonPoints.length > 0)
        const rowsHtml = liveComputed.domainSummary
            .map((row) => {
                const comp = comparisonPoints.find((c) => c.domainId === row.domainId)
                const deltaStr = comp
                    ? `${comp.deltaAcquiredPct > 0 ? '+' : ''}${comp.deltaAcquiredPct} p.p.`
                    : '-'
                return `
                    <tr>
                        <td>${escapeHtml(row.domainLabel)}</td>
                        <td style="text-align:right">${row.evaluatedItems}/${row.totalItems}</td>
                        <td style="text-align:right;font-weight:600;color:#155E4B">${row.acquiredCount} (${row.acquiredPct}%)</td>
                        <td style="text-align:right;color:#B45309">${row.emergingCount} (${row.emergingPct}%)</td>
                        <td style="text-align:right">${row.notAcquiredCount}</td>
                        ${hasComp ? `<td style="text-align:right;font-weight:600">${escapeHtml(deltaStr)}</td>` : ''}
                    </tr>
                `
            })
            .join('')

        const levelsHtml = liveComputed.levelSummary
            .map(
                (lvl) => `
                <div class="level-box">
                    <div class="level-title">${escapeHtml(lvl.label)} ${lvl.ageRange ? `(${escapeHtml(lvl.ageRange)})` : ''}</div>
                    <div class="level-pct">${lvl.acquiredPct}% adquirido</div>
                    <div class="level-meta">+ ${lvl.acquiredCount} · +/- ${lvl.emergingCount} · - ${lvl.notAcquiredCount}</div>
                </div>
            `
            )
            .join('')

        const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>Relatório de Avaliação · ${escapeHtml(patientName)}</title>
<style>
  * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  body { margin: 24px; color: #0F172A; font-size: 12px; line-height: 1.45; }
  .header { border-bottom: 2px solid #155E4B; padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-end; }
  .clinic { font-size: 18px; font-weight: 700; color: #155E4B; }
  .subtitle { font-size: 11px; color: #475569; margin-top: 2px; }
  .meta-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 16px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 6px; padding: 12px; }
  .meta-label { font-size: 10px; text-transform: uppercase; color: #64748B; letter-spacing: 0.04em; }
  .meta-value { font-size: 12px; font-weight: 600; color: #0F172A; margin-top: 2px; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
  .kpi { border: 1px solid #CBD5E1; border-radius: 6px; padding: 10px; }
  .kpi-num { font-size: 18px; font-weight: 700; color: #155E4B; margin-top: 2px; }
  .levels { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 16px; }
  .level-box { border: 1px solid #E2E8F0; border-radius: 6px; padding: 8px; background: #FAFAF8; }
  .level-title { font-weight: 600; font-size: 11px; }
  .level-pct { font-size: 15px; font-weight: 700; color: #155E4B; margin: 2px 0; }
  .level-meta { font-size: 10px; color: #475569; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { border: 1px solid #E2E8F0; padding: 7px 8px; text-align: left; }
  th { background: #F1F5F9; font-size: 11px; color: #334155; }
  .notes { margin-top: 16px; border: 1px solid #E2E8F0; border-radius: 6px; padding: 12px; background: #FFFFFF; white-space: pre-wrap; }
  .footer { margin-top: 24px; padding-top: 10px; border-top: 1px solid #E2E8F0; font-size: 10px; color: #64748B; display: flex; justify-content: space-between; }
  @media print { body { margin: 12mm; } }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="clinic">${escapeHtml(headerClinic)}</div>
      <div class="subtitle">Relatório Técnico de Avaliação e Evolução Clínica</div>
    </div>
    <div style="text-align:right">
      <div style="font-weight:600">${escapeHtml(activeProtocol.name)}</div>
      <div class="subtitle">Ciclo ${activeAssessment.cycle_number} (${activeAssessment.assessment_type === 'baseline' ? 'Linha de Base' : 'Reavaliação'})</div>
    </div>
  </div>

  <div class="meta-grid">
    <div><div class="meta-label">Paciente</div><div class="meta-value">${escapeHtml(patientName)}</div></div>
    <div><div class="meta-label">Data da Avaliação</div><div class="meta-value">${escapeHtml(formatDateBr(draftDate || activeAssessment.assessment_date))}</div></div>
    <div><div class="meta-label">Próxima Reavaliação Prevista</div><div class="meta-value">${escapeHtml(formatDateBr(draftNextDate || activeAssessment.next_reassessment_date))}</div></div>
    <div><div class="meta-label">Profissional Avaliador</div><div class="meta-value">${escapeHtml(activeAssessment.evaluator_name || 'Equipe Clínica')}</div></div>
    <div><div class="meta-label">Registro Profissional</div><div class="meta-value">${escapeHtml(activeAssessment.evaluator_council || 'Em prontuário')}</div></div>
    <div><div class="meta-label">Status</div><div class="meta-value">${activeAssessment.status === 'completed' ? 'Concluída' : 'Rascunho'}</div></div>
  </div>

  <div class="kpis">
    <div class="kpi"><div class="meta-label">Adquirido Pleno (+)</div><div class="kpi-num">${liveComputed.overallAcquiredPct}%</div></div>
    <div class="kpi"><div class="meta-label">Em Emergência (+/-)</div><div class="kpi-num" style="color:#B45309">${liveComputed.overallEmergingPct}%</div></div>
    <div class="kpi"><div class="meta-label">Itens Pontuados</div><div class="kpi-num" style="color:#0F172A">${liveComputed.evaluatedItems}/${liveComputed.totalItems}</div></div>
    <div class="kpi"><div class="meta-label">Comparativo</div><div class="kpi-num" style="font-size:13px;color:#334155">${hasComp ? `vs Ciclo ${comparisonBaseline?.cycle_number}` : 'Linha de Base'}</div></div>
  </div>

  ${liveComputed.levelSummary.length > 0 ? `<div style="font-weight:600;margin-bottom:6px">Desempenho por Nível Desenvolvimental</div><div class="levels">${levelsHtml}</div>` : ''}

  <div style="font-weight:600;margin-bottom:4px">Perfil Quantitativo por Domínio</div>
  <table>
    <thead>
      <tr>
        <th>Domínio Avaliado</th>
        <th style="text-align:right">Avaliados</th>
        <th style="text-align:right">Adquirido (+)</th>
        <th style="text-align:right">Parcial (+/-)</th>
        <th style="text-align:right">Não Adquirido (-)</th>
        ${hasComp ? '<th style="text-align:right">Evolução (Delta)</th>' : ''}
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  ${draftNotes.trim() ? `<div class="notes"><strong>Síntese Clínica e Recomendações:</strong>\n\n${escapeHtml(draftNotes.trim())}</div>` : ''}

  <div class="footer">
    <span>Documento clínico confidencial · LGPD · ${escapeHtml(headerClinic)}</span>
    <span>Emitido em ${new Date().toLocaleDateString('pt-BR')}</span>
  </div>
  <script>window.onload = function () { window.print(); };</script>
</body>
</html>`

        printWindow.document.open()
        printWindow.document.write(html)
        printWindow.document.close()
    }

    const customProtocols = useMemo(
        () => protocols.filter((p) => !p.isNative),
        [protocols]
    )

    if (loading) {
        return (
            <Card className="border-border bg-card shadow-xs">
                <CardContent className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="w-4 h-4 animate-spin text-[#155E4B]" />
                    Carregando protocolos e histórico de avaliações...
                </CardContent>
            </Card>
        )
    }

    return (
        <div className="space-y-4">
            {/* Cabecalho Principal — Padrão Editorial Ethos (1 CTA primário + menu Opções) */}
            <Card className="rounded-xl border border-border bg-card shadow-none">
                <CardHeader className="pb-3 border-b border-border">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <CardTitle className="text-base font-semibold flex items-center gap-2 text-foreground">
                                <ClipboardCheck className="w-4 h-4 text-primary" />
                                Avaliações e Protocolos
                            </CardTitle>
                            <CardDescription className="text-xs mt-0.5 text-muted-foreground">
                                Protocolos clínicos padronizados com gráficos comparativos e controle de reavaliação.
                            </CardDescription>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <Button
                                type="button"
                                size="sm"
                                className="h-9 min-h-[44px] sm:min-h-[36px] px-3.5 text-xs font-medium gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground shadow-none"
                                onClick={() => {
                                    setNewCloneSourceId('none')
                                    setNewModalOpen(true)
                                }}
                            >
                                <Plus className="w-3.5 h-3.5" />
                                Nova Avaliação
                            </Button>

                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className="h-9 min-h-[44px] sm:min-h-[36px] px-3 text-xs font-medium gap-1.5 border-border shadow-none"
                                    >
                                        <MoreHorizontal className="w-4 h-4 text-muted-foreground" />
                                        <span>Opções</span>
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-56 rounded-lg p-1.5 border-border shadow-md">
                                    {activeAssessment && (
                                        <DropdownMenuItem
                                            disabled={isCreating}
                                            onClick={() =>
                                                handleCreateAssessment({
                                                    protocolKey: activeAssessment.protocol_key,
                                                    cloneFromId: activeAssessment.id,
                                                })
                                            }
                                            className="rounded-md py-2 text-xs cursor-pointer gap-2"
                                        >
                                            <Copy className="w-3.5 h-3.5 text-muted-foreground" />
                                            Nova Reavaliação (Clonar Ciclo)
                                        </DropdownMenuItem>
                                    )}
                                    <DropdownMenuItem
                                        onClick={() => setBuilderOpen(true)}
                                        className="rounded-md py-2 text-xs cursor-pointer gap-2"
                                    >
                                        <FileSpreadsheet className="w-3.5 h-3.5 text-muted-foreground" />
                                        Gerenciar Protocolos e CSV
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                        onClick={() => loadData(selectedAssessmentId)}
                                        className="rounded-md py-2 text-xs cursor-pointer gap-2"
                                    >
                                        <RefreshCw className="w-3.5 h-3.5 text-muted-foreground" />
                                        Atualizar Avaliações
                                    </DropdownMenuItem>
                                    {activeAssessment && (
                                        <>
                                            <DropdownMenuSeparator className="my-1" />
                                            <DropdownMenuItem
                                                onClick={() => setDeleteTargetId(activeAssessment.id)}
                                                className="rounded-md py-2 text-xs cursor-pointer gap-2 text-destructive focus:text-destructive"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                                Excluir avaliação ativa
                                            </DropdownMenuItem>
                                        </>
                                    )}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>
                </CardHeader>

                {/* Estado vazio: inicio rapido em 1 clique nos 4 protocolos nativos */}
                {assessments.length === 0 ? (
                    <CardContent className="py-8 space-y-5">
                        <div className="text-center space-y-1.5 max-w-lg mx-auto">
                            <p className="text-sm font-semibold text-foreground">
                                Nenhuma avaliação registrada para {patientName}
                            </p>
                            <p className="text-xs text-muted-foreground">
                                Escolha um protocolo abaixo para iniciar a Linha de Base em 1 clique — ou importe o checklist próprio da clínica via CSV.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                            {protocols.filter((p) => p.isNative).map((proto) => (
                                <div
                                    key={proto.key}
                                    className="rounded-lg border border-border bg-[#FAFAF8] dark:bg-slate-900/40 p-4 flex flex-col justify-between gap-3"
                                >
                                    <div className="space-y-1.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <Badge variant="outline" className="text-[10px] bg-white dark:bg-slate-900">
                                                {proto.levels.length} níveis · {proto.domains.length} domínios · {proto.items.length} marcos
                                            </Badge>
                                        </div>
                                        <p className="text-sm font-semibold text-foreground leading-snug">
                                            {proto.name}
                                        </p>
                                        <p className="text-[11px] text-muted-foreground line-clamp-3">
                                            {proto.description}
                                        </p>
                                    </div>
                                    <Button
                                        type="button"
                                        size="sm"
                                        disabled={isCreating}
                                        className="w-full min-h-[44px] text-xs bg-[#155E4B] hover:bg-[#114D3E] text-white"
                                        onClick={() =>
                                            handleCreateAssessment({ protocolKey: proto.key })
                                        }
                                    >
                                        Iniciar {proto.shortName}
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                ) : (
                    <CardContent className="pt-4 space-y-4">
                        {/* Seletor de Ciclo / Historico de Avaliacoes */}
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2 flex-1">
                                <Label className="text-xs font-medium text-muted-foreground shrink-0">
                                    Avaliação ativa:
                                </Label>
                                <Select
                                    value={selectedAssessmentId || ''}
                                    onValueChange={(val) => setSelectedAssessmentId(val)}
                                >
                                    <SelectTrigger className="w-full sm:w-[340px] h-10 text-xs">
                                        <SelectValue placeholder="Selecione uma avaliação" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {assessments.map((a) => (
                                            <SelectItem key={a.id} value={a.id}>
                                                {a.protocol_name} · Ciclo {a.cycle_number} (
                                                {formatDateBr(a.assessment_date)}) ·{' '}
                                                {Number(a.overall_acquired_pct || 0)}%
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>

                                {sameProtocolAssessments.length >= 2 && (
                                    <Select
                                        value={compareAssessmentId}
                                        onValueChange={setCompareAssessmentId}
                                    >
                                        <SelectTrigger className="w-full sm:w-[230px] h-10 text-xs">
                                            <SelectValue placeholder="Comparar com..." />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="auto">
                                                Comparar com Linha de Base
                                            </SelectItem>
                                            {sameProtocolAssessments
                                                .filter((a) => a.id !== activeAssessment?.id)
                                                .map((a) => (
                                                    <SelectItem key={a.id} value={a.id}>
                                                        vs Ciclo {a.cycle_number} ({formatDateBr(a.assessment_date)})
                                                    </SelectItem>
                                                ))}
                                            <SelectItem value="none">Sem sobreposição</SelectItem>
                                        </SelectContent>
                                    </Select>
                                )}
                            </div>

                            {/* Alternador Graficos vs Checklist */}
                            <div className="inline-flex rounded-md border border-border p-0.5 bg-muted/60 self-start">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant={viewMode === 'charts' ? 'default' : 'ghost'}
                                    className={`h-8 px-3 text-xs font-medium gap-1.5 ${
                                        viewMode === 'charts'
                                            ? 'bg-primary hover:bg-primary/90 text-primary-foreground'
                                            : 'text-foreground/75 hover:text-foreground'
                                    }`}
                                    onClick={() => setViewMode('charts')}
                                >
                                    <BarChart3 className="w-3.5 h-3.5" />
                                    Gráficos
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant={viewMode === 'checklist' ? 'default' : 'ghost'}
                                    className={`h-8 px-3 text-xs font-medium gap-1.5 ${
                                        viewMode === 'checklist'
                                            ? 'bg-primary hover:bg-primary/90 text-primary-foreground'
                                            : 'text-foreground/75 hover:text-foreground'
                                    }`}
                                    onClick={() => setViewMode('checklist')}
                                >
                                    <ClipboardCheck className="w-3.5 h-3.5" />
                                    Checklist
                                </Button>
                            </div>
                        </div>

                        {/* 4 KPIs + Semaforo de Reavaliacao */}
                        {activeAssessment && liveComputed && reassessmentInfo && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                <div className="rounded-lg border border-border bg-muted/25 p-3.5">
                                    <p className="text-xs font-medium text-muted-foreground">
                                        Adquirido Pleno (+)
                                    </p>
                                    <div className="mt-1 flex items-baseline gap-2">
                                        <span className="text-2xl font-semibold text-primary tabular-nums">
                                            {liveComputed.overallAcquiredPct}%
                                        </span>
                                        {baselineComputed && (
                                            <Badge
                                                variant="outline"
                                                className="bg-[#E6F2EE] text-[#114D3E] border-[#C4E1D7] text-[11px] tabular-nums"
                                            >
                                                {liveComputed.overallAcquiredPct -
                                                    baselineComputed.overallAcquiredPct >=
                                                0
                                                    ? '+'
                                                    : ''}
                                                {Math.round(
                                                    (liveComputed.overallAcquiredPct -
                                                        baselineComputed.overallAcquiredPct) *
                                                        10
                                                ) / 10}{' '}
                                                p.p.
                                            </Badge>
                                        )}
                                    </div>
                                    <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                                        Ciclo {activeAssessment.cycle_number} ·{' '}
                                        {activeAssessment.status === 'completed'
                                            ? 'Concluída'
                                            : 'Em rascunho'}
                                    </p>
                                </div>

                                <div className="rounded-lg border border-border bg-muted/25 p-3.5">
                                    <p className="text-xs font-medium text-muted-foreground">
                                        Em Emergência (+/-)
                                    </p>
                                    <p className="mt-1 text-2xl font-semibold text-amber-700 tabular-nums">
                                        {liveComputed.overallEmergingPct}%
                                    </p>
                                    <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                                        {goalCandidates.length} candidato(s) a meta
                                    </p>
                                </div>

                                <div className="rounded-lg border border-border bg-muted/25 p-3.5">
                                    <p className="text-xs font-medium text-muted-foreground">
                                        Itens Avaliados
                                    </p>
                                    <p className="mt-1 text-2xl font-semibold text-foreground tabular-nums">
                                        {liveComputed.evaluatedItems}/{liveComputed.totalItems}
                                    </p>
                                    <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                                        Níveis: {draftLevels.join(', ')}
                                    </p>
                                </div>

                                <div className="rounded-lg border border-border bg-muted/25 p-3.5">
                                    <div className="flex items-center justify-between gap-1">
                                        <p className="text-xs font-medium text-muted-foreground">
                                            Reavaliação
                                        </p>
                                        <CalendarClock className="w-3.5 h-3.5 text-muted-foreground" />
                                    </div>
                                    <div className="mt-1.5">
                                        <Badge
                                            variant="outline"
                                            className={
                                                reassessmentInfo.status === 'atrasada'
                                                    ? 'bg-rose-50 text-rose-800 border-rose-200 text-[11px]'
                                                    : reassessmentInfo.status === 'vence_em_breve'
                                                      ? 'bg-amber-50 text-amber-900 border-amber-200 text-[11px]'
                                                      : 'bg-[#E6F2EE] text-[#114D3E] border-[#C4E1D7] text-[11px]'
                                            }
                                        >
                                            {reassessmentInfo.label}
                                        </Badge>
                                    </div>
                                    <p className="text-[11px] text-muted-foreground mt-1.5 tabular-nums">
                                        Há {reassessmentInfo.daysSinceLast}d · Próx.:{' '}
                                        {formatDateBr(draftNextDate)}
                                    </p>
                                </div>
                            </div>
                        )}
                    </CardContent>
                )}
            </Card>

            {/* Area de Conteudo: Graficos OU Checklist de Pontuacao */}
            {activeAssessment && activeProtocol && liveComputed && (
                <>
                    {viewMode === 'charts' ? (
                        <div className="space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs text-muted-foreground tabular-nums">
                                    Avaliador: <span className="font-medium text-foreground">{activeAssessment.evaluator_name || 'Equipe Clínica'}</span>{' '}
                                    · Data: <span className="font-medium text-foreground">{formatDateBr(draftDate)}</span>
                                </p>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Button
                                        type="button"
                                        size="sm"
                                        className="min-h-[44px] sm:min-h-[36px] px-3 text-xs font-medium gap-1.5 bg-[#155E4B] hover:bg-[#0F493A] text-white shadow-none"
                                        onClick={handleOpenPeiGenerator}
                                    >
                                        <Brain className="w-3.5 h-3.5" />
                                        Gerar Sugestão de PEI (CliniGo IA)
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className="min-h-[44px] sm:min-h-[36px] text-xs font-medium gap-1.5 shadow-none"
                                        onClick={handleOpenPromoteModal}
                                    >
                                        <Target className="w-3.5 h-3.5 text-primary" />
                                        Promover Metas
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className="min-h-[44px] sm:min-h-[36px] text-xs font-medium gap-1.5 shadow-none"
                                        onClick={handlePrintWhiteLabelPdf}
                                    >
                                        <Printer className="w-3.5 h-3.5 text-muted-foreground" />
                                        Imprimir Relatório
                                    </Button>
                                </div>
                            </div>

                            <AssessmentCharts
                                currentLabel={`Ciclo ${activeAssessment.cycle_number} (${formatDateBr(draftDate)})`}
                                baselineLabel={
                                    comparisonBaseline
                                        ? `Ciclo ${comparisonBaseline.cycle_number} (${formatDateBr(comparisonBaseline.assessment_date)})`
                                        : null
                                }
                                hasComparison={Boolean(comparisonBaseline && comparisonPoints.length > 0)}
                                domainSummary={liveComputed.domainSummary}
                                levelSummary={liveComputed.levelSummary}
                                comparisonData={comparisonPoints}
                            />
                        </div>
                    ) : (
                        <Card className="border-border bg-card shadow-xs">
                            <CardHeader className="pb-3 border-b border-border/60 space-y-3">
                                {/* Configuracao de Datas e Niveis do Ciclo */}
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    <div className="space-y-1">
                                        <Label className="text-xs">Data da Avaliação</Label>
                                        <Input
                                            type="date"
                                            value={draftDate}
                                            onChange={(e) => {
                                                const v = e.target.value
                                                setDraftDate(v)
                                                setDraftNextDate(addDaysToIsoDate(v, draftInterval))
                                                setIsDirty(true)
                                            }}
                                            className="h-9 text-xs"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-xs">Ciclo de Reavaliação</Label>
                                        <Select
                                            value={String(draftInterval)}
                                            onValueChange={(v) => {
                                                const days = Number(v)
                                                setDraftInterval(days)
                                                if (draftDate) {
                                                    setDraftNextDate(addDaysToIsoDate(draftDate, days))
                                                }
                                                setIsDirty(true)
                                            }}
                                        >
                                            <SelectTrigger className="h-9 text-xs">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="90">90 dias (12 semanas ESDM)</SelectItem>
                                                <SelectItem value="180">180 dias (Semestral Convênio)</SelectItem>
                                                <SelectItem value="60">60 dias (Bimestral)</SelectItem>
                                                <SelectItem value="120">120 dias (Quadrimestral)</SelectItem>
                                                <SelectItem value="365">365 dias (Anual)</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-xs">Próxima Reavaliação Programada</Label>
                                        <Input
                                            type="date"
                                            value={draftNextDate}
                                            onChange={(e) => {
                                                setDraftNextDate(e.target.value)
                                                setIsDirty(true)
                                            }}
                                            className="h-9 text-xs"
                                        />
                                    </div>
                                </div>

                                {/* Selecao de Niveis Avaliados */}
                                {activeProtocol.levels.length > 1 && (
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-medium text-muted-foreground">
                                            Níveis aplicados:
                                        </span>
                                        {activeProtocol.levels.map((lvl) => {
                                            const active = draftLevels.includes(lvl.level)
                                            return (
                                                <Button
                                                    key={lvl.level}
                                                    type="button"
                                                    size="sm"
                                                    variant={active ? 'default' : 'outline'}
                                                    className={`h-8 text-xs ${
                                                        active
                                                            ? 'bg-[#155E4B] hover:bg-[#114D3E] text-white'
                                                            : ''
                                                    }`}
                                                    onClick={() => handleToggleLevel(lvl.level)}
                                                >
                                                    {lvl.label}
                                                    {lvl.ageRange ? ` (${lvl.ageRange})` : ''}
                                                </Button>
                                            )
                                        })}
                                    </div>
                                )}

                                {/* Busca e Filtros */}
                                <div className="flex flex-col sm:flex-row gap-2">
                                    <div className="relative flex-1">
                                        <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                                        <Input
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            placeholder="Buscar habilidade por código ou palavra-chave..."
                                            className="pl-8 h-9 text-xs"
                                        />
                                    </div>
                                    <Select value={levelFilter} onValueChange={setLevelFilter}>
                                        <SelectTrigger className="w-full sm:w-[160px] h-9 text-xs">
                                            <SelectValue placeholder="Nível" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="all">Todos os níveis</SelectItem>
                                            {activeProtocol.levels
                                                .filter((l) => draftLevels.includes(l.level))
                                                .map((l) => (
                                                    <SelectItem key={l.level} value={String(l.level)}>
                                                        {l.label}
                                                    </SelectItem>
                                                ))}
                                        </SelectContent>
                                    </Select>
                                    <Select value={domainFilter} onValueChange={setDomainFilter}>
                                        <SelectTrigger className="w-full sm:w-[220px] h-9 text-xs">
                                            <SelectValue placeholder="Domínio" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="all">Todos os domínios</SelectItem>
                                            {activeProtocol.domains.map((d) => (
                                                <SelectItem key={d.id} value={d.id}>
                                                    {d.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    {(searchQuery || levelFilter !== 'all' || domainFilter !== 'all') && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="h-9 text-xs gap-1"
                                            onClick={() => {
                                                setSearchQuery('')
                                                setLevelFilter('all')
                                                setDomainFilter('all')
                                            }}
                                        >
                                            <X className="w-3.5 h-3.5" />
                                            Limpar
                                        </Button>
                                    )}
                                </div>
                            </CardHeader>

                            {/* Lista de Itens com Pontuacao Rapida 1 Toque */}
                            <CardContent className="pt-4 space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground pb-1">
                                    <span>
                                        Exibindo <strong>{filteredItems.length}</strong> habilidade(s)
                                    </span>
                                    <span>
                                        Legenda: <strong>+</strong> Adquirido · <strong>+/-</strong> Parcial/Com dica · <strong>-</strong> Não adquirido · <strong>N/A</strong> Não aplicável
                                    </span>
                                </div>

                                <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                                    {filteredItems.map((item) => {
                                        const scoreObj = draftScores[item.code]
                                        const val = scoreObj?.value
                                        const domLabel =
                                            activeProtocol.domains.find((d) => d.id === item.domainId)
                                                ?.shortLabel || item.domainId

                                        return (
                                            <div
                                                key={item.code}
                                                className="rounded-lg border border-border bg-background p-3 space-y-2"
                                            >
                                                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                                                    <div className="min-w-0 space-y-0.5">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <Badge variant="outline" className="text-[11px] tabular-nums font-medium">
                                                                {item.code}
                                                            </Badge>
                                                            <Badge variant="secondary" className="text-[11px] font-medium">
                                                                Nível {item.level} · {domLabel}
                                                            </Badge>
                                                        </div>
                                                        <p className="text-xs font-medium text-foreground leading-snug">
                                                            {item.title}
                                                        </p>
                                                        {item.criterion && (
                                                            <p className="text-[11px] text-muted-foreground">
                                                                Critério: {item.criterion}
                                                            </p>
                                                        )}
                                                    </div>

                                                    <div className="grid grid-cols-4 gap-1.5 shrink-0">
                                                        {(
                                                            [
                                                                {
                                                                    key: 'acquired',
                                                                    label: '+',
                                                                    title: 'Adquirido / Passa consistente',
                                                                    activeCls:
                                                                        'bg-[#155E4B] text-white border-[#155E4B] hover:bg-[#114D3E]',
                                                                },
                                                                {
                                                                    key: 'emerging',
                                                                    label: '+/-',
                                                                    title: 'Parcial / Em emergência / Com dica',
                                                                    activeCls:
                                                                        'bg-amber-600 text-white border-amber-600 hover:bg-amber-700',
                                                                },
                                                                {
                                                                    key: 'not_acquired',
                                                                    label: '-',
                                                                    title: 'Não adquirido / Falha',
                                                                    activeCls:
                                                                        'bg-rose-700 text-white border-rose-700 hover:bg-rose-800',
                                                                },
                                                                {
                                                                    key: 'na',
                                                                    label: 'N/A',
                                                                    title: 'Não aplicável',
                                                                    activeCls:
                                                                        'bg-slate-700 text-white border-slate-700 hover:bg-slate-800',
                                                                },
                                                            ] as const
                                                        ).map((opt) => (
                                                            <Button
                                                                key={opt.key}
                                                                type="button"
                                                                variant="outline"
                                                                size="sm"
                                                                title={opt.title}
                                                                onClick={() =>
                                                                    handleScoreItem(item.code, opt.key)
                                                                }
                                                                className={`min-h-[44px] min-w-[46px] px-2 text-xs font-semibold ${
                                                                    val === opt.key ? opt.activeCls : ''
                                                                }`}
                                                            >
                                                                {opt.label}
                                                            </Button>
                                                        ))}
                                                    </div>
                                                </div>

                                                {val && (
                                                    <Input
                                                        value={scoreObj?.note || ''}
                                                        onChange={(e) =>
                                                            handleItemNote(item.code, e.target.value)
                                                        }
                                                        placeholder="Observação clínica breve deste item (opcional)..."
                                                        className="h-8 text-xs bg-muted/20"
                                                    />
                                                )}
                                            </div>
                                        )
                                    })}
                                </div>

                                {/* Sintese Clinica da Avaliacao */}
                                <div className="pt-3 border-t border-border space-y-1.5">
                                    <Label htmlFor="assessment-notes" className="text-xs">
                                        Síntese Clínica e Recomendações do Ciclo (exibido no PDF para convênio/família)
                                    </Label>
                                    <Textarea
                                        id="assessment-notes"
                                        rows={3}
                                        value={draftNotes}
                                        onChange={(e) => {
                                            setDraftNotes(e.target.value)
                                            setIsDirty(true)
                                        }}
                                        placeholder="Registre a análise qualitativa, foco prioritário das próximas 12 semanas e recomendações para a família ou escola..."
                                        className="text-xs"
                                    />
                                </div>

                                {/* Barra de Persistencia */}
                                <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button
                                            type="button"
                                            size="sm"
                                            className="min-h-[44px] text-xs gap-1.5 bg-[#155E4B] hover:bg-[#0F493A] text-white"
                                            onClick={handleOpenPeiGenerator}
                                        >
                                            <Brain className="w-4 h-4" />
                                            Gerar Sugestão de PEI (CliniGo IA)
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="min-h-[44px] text-xs gap-1.5"
                                            onClick={handleOpenPromoteModal}
                                        >
                                            <Target className="w-4 h-4 text-[#155E4B]" />
                                            Promover Metas ({goalCandidates.length})
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="min-h-[44px] text-xs gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10"
                                            onClick={() => setDeleteTargetId(activeAssessment.id)}
                                        >
                                            <Trash2 className="w-4 h-4" />
                                            Excluir
                                        </Button>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            disabled={isSaving}
                                            className="min-h-[44px] text-xs gap-1.5"
                                            onClick={() => handleSaveAssessment('draft')}
                                        >
                                            {isSaving ? (
                                                <Loader2 className="w-4 h-4 animate-spin" />
                                            ) : (
                                                <Save className="w-4 h-4" />
                                            )}
                                            Salvar Rascunho
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            disabled={isSaving}
                                            className="min-h-[44px] px-4 text-xs gap-1.5 bg-[#155E4B] hover:bg-[#114D3E] text-white"
                                            onClick={() => handleSaveAssessment('completed')}
                                        >
                                            <CheckCircle2 className="w-4 h-4" />
                                            Concluir e Gerar Gráficos
                                        </Button>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    )}
                </>
            )}

            {/* Modal: Nova Avaliacao */}
            <Dialog open={newModalOpen} onOpenChange={setNewModalOpen}>
                <DialogContent className="max-w-lg w-[95vw]">
                    <DialogHeader>
                        <DialogTitle className="text-base font-semibold">
                            Nova Avaliação ou Reavaliação Clínica
                        </DialogTitle>
                        <DialogDescription className="text-xs">
                            Selecione o protocolo, a data e o intervalo desejado para alerta automático da próxima reavaliação.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-3 py-2">
                        <div className="space-y-1.5">
                            <Label className="text-xs">Protocolo</Label>
                            <Select
                                value={newProtocolKey}
                                onValueChange={(v) => {
                                    setNewProtocolKey(v)
                                    const p = protocols.find((x) => x.key === v)
                                    if (p) setNewIntervalDays(String(p.defaultReassessmentDays))
                                }}
                            >
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {protocols.map((p) => (
                                        <SelectItem key={p.key} value={p.key}>
                                            {p.name} ({p.items.length} itens{p.isNative ? '' : ' · Próprio'})
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <Label className="text-xs">Data da Avaliação</Label>
                                <Input
                                    type="date"
                                    value={newAssessmentDate}
                                    onChange={(e) => setNewAssessmentDate(e.target.value)}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-xs">Prazo para Próxima Reavaliação</Label>
                                <Select value={newIntervalDays} onValueChange={setNewIntervalDays}>
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="90">90 dias (12 semanas ESDM)</SelectItem>
                                        <SelectItem value="180">180 dias (Semestral Convênio)</SelectItem>
                                        <SelectItem value="60">60 dias (Bimestral)</SelectItem>
                                        <SelectItem value="120">120 dias (Quadrimestral)</SelectItem>
                                        <SelectItem value="365">365 dias (Anual)</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        {assessments.some((a) => a.protocol_key === newProtocolKey) && (
                            <div className="space-y-1.5">
                                <Label className="text-xs">
                                    Pré-carregar pontuações de ciclo anterior (opcional)
                                </Label>
                                <Select value={newCloneSourceId} onValueChange={setNewCloneSourceId}>
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">Iniciar em branco</SelectItem>
                                        {assessments
                                            .filter((a) => a.protocol_key === newProtocolKey)
                                            .map((a) => (
                                                <SelectItem key={a.id} value={a.id}>
                                                    Clonar Ciclo {a.cycle_number} ({formatDateBr(a.assessment_date)})
                                                </SelectItem>
                                            ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}
                    </div>

                    <DialogFooter className="gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setNewModalOpen(false)}
                            disabled={isCreating}
                            className="min-h-[44px]"
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            onClick={() => handleCreateAssessment()}
                            disabled={isCreating}
                            className="min-h-[44px] bg-[#155E4B] hover:bg-[#114D3E] text-white"
                        >
                            {isCreating ? (
                                <>
                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                    Criando...
                                </>
                            ) : (
                                'Iniciar Avaliação'
                            )}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal: Promover Habilidades (+/- e -) para Metas do Plano Terapeutico */}
            <Dialog open={promoteModalOpen} onOpenChange={setPromoteModalOpen}>
                <DialogContent className="max-w-xl w-[95vw] max-h-[85vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="text-base font-semibold flex items-center gap-2">
                            <Target className="w-4 h-4 text-[#155E4B]" />
                            Promover Habilidades para o Plano Terapêutico (PTI)
                        </DialogTitle>
                        <DialogDescription className="text-xs">
                            Habilidades marcadas como Parcial (+/-) aparecem primeiro por maior potencial de aquisição no próximo ciclo. Selecione as que deseja transformar em metas ativas.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-2 py-2">
                        {goalCandidates.map((cand) => {
                            const checked = selectedGoalCodes.has(cand.code)
                            return (
                                <label
                                    key={cand.code}
                                    className="flex items-start gap-2.5 rounded-md border border-border p-2.5 cursor-pointer hover:bg-muted/40 text-xs"
                                >
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => {
                                            setSelectedGoalCodes((prev) => {
                                                const next = new Set(prev)
                                                if (next.has(cand.code)) next.delete(cand.code)
                                                else next.add(cand.code)
                                                return next
                                            })
                                        }}
                                        className="mt-1 h-4 w-4 accent-[#155E4B]"
                                    />
                                    <div className="min-w-0 space-y-0.5">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <Badge variant="outline" className="text-[11px] tabular-nums font-medium">
                                                {cand.code}
                                            </Badge>
                                            <Badge
                                                variant="outline"
                                                className={
                                                    cand.scoreValue === 'emerging'
                                                        ? 'bg-amber-50 text-amber-900 border-amber-200 text-[10px]'
                                                        : 'bg-rose-50 text-rose-800 border-rose-200 text-[10px]'
                                                }
                                            >
                                                {cand.priorityLabel}
                                            </Badge>
                                            <span className="text-[10px] text-muted-foreground">
                                                Nível {cand.level} · {cand.domainLabel}
                                            </span>
                                        </div>
                                        <p className="font-medium text-foreground">{cand.title}</p>
                                    </div>
                                </label>
                            )
                        })}
                    </div>

                    <DialogFooter className="gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setPromoteModalOpen(false)}
                            disabled={isPromoting}
                            className="min-h-[44px]"
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            onClick={handleConfirmPromoteGoals}
                            disabled={isPromoting || selectedGoalCodes.size === 0}
                            className="min-h-[44px] bg-[#155E4B] hover:bg-[#114D3E] text-white"
                        >
                            {isPromoting ? (
                                <>
                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                    Promovendo...
                                </>
                            ) : (
                                `Promover ${selectedGoalCodes.size} Meta(s)`
                            )}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal: Gerador Assistido de PEI via CliniGo IA */}
            <PeiAiReviewModal
                open={peiModalOpen}
                onOpenChange={setPeiModalOpen}
                patientId={patientId}
                data={peiPayload}
                isLoading={isGeneratingPei}
                onCommitted={() => loadData(activeAssessment?.id || null)}
            />

            {/* Modal: Construtor / Importador CSV de Protocolos */}
            <ProtocolBuilderModal
                open={builderOpen}
                onOpenChange={setBuilderOpen}
                customProtocols={customProtocols}
                onCreated={(proto) => {
                    setProtocols((prev) => [...prev, proto])
                    setNewProtocolKey(proto.key)
                    setNewModalOpen(true)
                }}
                onDeleted={(protocolId) => {
                    setProtocols((prev) => prev.filter((p) => p.id !== protocolId))
                }}
            />

            {/* Alerta obrigatorio de confirmacao para exclusao */}
            <AlertDialog
                open={Boolean(deleteTargetId)}
                onOpenChange={(o) => !o && setDeleteTargetId(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Excluir avaliação clínica?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Tem certeza que deseja excluir esta avaliação clínica? Esta ação não pode ser desfeita e removerá as pontuações deste ciclo.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={(e) => {
                                e.preventDefault()
                                handleConfirmDelete()
                            }}
                            disabled={isDeleting}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            {isDeleting ? 'Excluindo...' : 'Sim, excluir avaliação'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
