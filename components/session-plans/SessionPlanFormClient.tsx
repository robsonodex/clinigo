'use client'

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
    ArrowLeft,
    Save,
    CheckCircle2,
    Clock,
    Calendar,
    Activity,
    AlertCircle,
    User,
    ChevronDown,
    ChevronUp,
    Shield,
    FileCheck,
    Check,
    Target,
    Copy,
    WifiOff,
    RefreshCw,
    ClipboardList,
    Layers,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toast } from 'sonner'
import { SpecialtyTemplateConfig, ObjectiveTemplate } from '@/lib/session-plans/types'
import { QuickDttCollector, type PhasePromotionHint } from '@/components/session-plans/QuickDttCollector'
import { CrossSpecialtyContextCard } from '@/components/session-plans/CrossSpecialtyContextCard'
import { EvolutionAiStructurer } from '@/components/ai/EvolutionAiStructurer'
import {
    ABC_INTENSITY_OPTIONS,
    INTERVENTION_PHASE_OPTIONS,
    buildSessionIndicatorSummary,
    computeSessionPlansAnalytics,
    extractAbcEpisodesFromSession,
    formatDurationMmSs,
    getAbcHypothesisLabel,
    getInterventionPhaseMeta,
    normalizeInterventionPhase,
    type AbcEpisodeEntry,
    type InterferingBehaviorEntry,
    type InterventionPhase,
} from '@/lib/session-plans/learning-curve'
import {
    loadTatameDraftOffline,
    markTatameDraftSynced,
    saveTatameDraftOffline,
    type OfflineSyncStatus,
    type OfflineTatameSessionPayload,
} from '@/lib/session-plans/offline-tatame-store'

interface SessionPlanFormClientProps {
    patient: {
        id: string
        full_name: string
        birth_date?: string
        gender?: string
        cpf?: string
    }
    especialidade: string
    template: SpecialtyTemplateConfig
    clinicName?: string
    clinicId?: string
    userId?: string
    initialSessao: any
    previousSessions?: any[]
}

export function SessionPlanFormClient({
    patient,
    especialidade,
    template,
    clinicName = 'CliniGo',
    clinicId,
    userId,
    initialSessao,
    previousSessions = [],
}: SessionPlanFormClientProps) {
    const router = useRouter()
    const normalizedSpec = especialidade.toLowerCase()
    const isMotorSpecialty =
        normalizedSpec === 'fisioterapia' ||
        normalizedSpec === 'terapia-ocupacional' ||
        normalizedSpec === 'terapia_ocupacional'
    const isAbaSpecialty =
        normalizedSpec === 'intervencao-precoce-aba' ||
        normalizedSpec === 'intervencao_precoce_aba'
    const isFonoSpecialty = normalizedSpec === 'fonoaudiologia'
    const qualitySectionTitle = isMotorSpecialty
        ? 'Qualidade do Movimento e Execução'
        : isFonoSpecialty
            ? 'Qualidade da Produção e Execução'
            : 'Qualidade da Resposta e Engajamento'
    const qualityFieldLabel = isMotorSpecialty
        ? 'Qualidade do Movimento'
        : isFonoSpecialty
            ? 'Qualidade da Produção'
            : 'Qualidade da Execução'
    const quickCollectorLabel = isAbaSpecialty ? 'Modo Tatame' : 'Coleta Rápida'

    // Form State
    const [sessao, setSessao] = useState(initialSessao)
    const [dataSessao, setDataSessao] = useState(
        initialSessao.data_sessao || new Date().toISOString().split('T')[0]
    )
    const [duracao, setDuracao] = useState(initialSessao.duracao_minutos || 50)
    const [contexto, setContexto] = useState(initialSessao.contexto || 'Clínica')
    const [formaMobilidade, setFormaMobilidade] = useState(
        initialSessao.forma_mobilidade || 'Marcha independente'
    )

    // Seção 1: Condição Inicial
    const [condicaoInicial, setCondicaoInicial] = useState<any>(
        initialSessao.condicao_inicial || {
            estados_gerais: ['Disponível para a sessão'],
            alteracoes_recentes: ['Nenhuma'],
            observacoes: '',
        }
    )

    // Seção 2: Objetivos Selecionados (Array de { code, values: Record<string, any> })
    const [objetivosSelecionados, setObjetivosSelecionados] = useState<any[]>(
        initialSessao.objetivos_selecionados || []
    )

    // Seção 17 & 21: Metas e Resultados + Modo Tatame DTT/NET
    const [registroDesempenho, setRegistroDesempenho] = useState<any[]>(
        initialSessao.registro_desempenho || []
    )
    const [sessionInterfering, setSessionInterfering] = useState<InterferingBehaviorEntry[]>(
        Array.isArray(initialSessao.grafico_indicadores?.sessionInterfering)
            ? initialSessao.grafico_indicadores.sessionInterfering
            : []
    )
    const [abcEpisodes, setAbcEpisodes] = useState<AbcEpisodeEntry[]>(() =>
        extractAbcEpisodesFromSession(initialSessao)
    )
    const [showTatameMode, setShowTatameMode] = useState<boolean>(
        Array.isArray(initialSessao.registro_desempenho) && initialSessao.registro_desempenho.length > 0
    )

    // Seção 18: Nível de Assistência
    const [nivelAssistencia, setNivelAssistencia] = useState<string>(
        initialSessao.estrategias?.nivel_assistencia || 'independente'
    )

    // Seção 19: Estratégias de Intervenção
    const [estrategias, setEstrategias] = useState<string[]>(
        initialSessao.estrategias?.selecionadas || []
    )

    // Seção 20: Planejamento das Etapas
    const [planejamentoEtapas, setPlanejamentoEtapas] = useState<any[]>(
        initialSessao.planejamento_etapas?.length > 0
            ? initialSessao.planejamento_etapas
            : template.sessionStages.map((st) => ({
                id: st.id,
                nome: st.name,
                minutos: st.defaultMinutes || 10,
                dose: '',
            }))
    )

    // Seção 22: Qualidade do Movimento
    const [qualidadeMovimento, setQualidadeMovimento] = useState<any>(
        initialSessao.qualidade_movimento || {
            itens: [],
            descricao: '',
        }
    )

    // Seção 23: Análise Clínica
    const [analiseClinica, setAnaliseClinica] = useState<any>(
        initialSessao.analise_clinica || {
            limitador_principal: '',
            facilitador: '',
            diferenca_adaptacao: 'nao',
            qual_diferenca: '',
            transferencia_funcional: 'emergente',
            descricao_transferencia: '',
        }
    )

    // Seção 24: Decisão para Próxima Sessão
    const [decisaoProximaSessao, setDecisaoProximaSessao] = useState<any>(
        initialSessao.decisao_proxima_sessao || {
            decisoes: ['Manter objetivo e dose'],
            proxima_meta: '',
        }
    )

    // Seção 25: Orientação Família/Escola
    const [orientacaoFamilia, setOrientacaoFamilia] = useState<any>(
        initialSessao.orientacao_familia || {
            realizada: true,
            habilidade_priorizada: '',
            contextos: ['Casa'],
            orientacao: '',
        }
    )

    // Status, Offline-First IndexedDB e Salvamento
    const [isSaving, setIsSaving] = useState(false)
    const [isCloningLast, setIsCloningLast] = useState(false)
    const [lastSaved, setLastSaved] = useState<Date | null>(null)
    const [isOnline, setIsOnline] = useState<boolean>(true)
    const [syncStatus, setSyncStatus] = useState<OfflineSyncStatus>('synced')
    const [pendingOfflineCount, setPendingOfflineCount] = useState<number>(0)
    const [activeTab, setActiveTab] = useState<string>(
        template.categories?.[0]?.id || 'MOB'
    )
    const autoSaveTimerRef = useRef<NodeJS.Timeout | null>(null)
    const isAutoSaveMountedRef = useRef(false)
    const isSavingRef = useRef(false)
    const clientRevisionRef = useRef<number>(
        Number(
            initialSessao?.client_revision_id ??
                initialSessao?.grafico_indicadores?.clientRevisionId ??
                0
        )
    )

    const effectiveClinicId = clinicId || initialSessao?.clinica_id || ''
    const effectiveUserId = userId || initialSessao?.profissional_id || 'local-user'
    const offlineIdentity = useMemo(
        () =>
            effectiveClinicId && effectiveUserId && patient.id && initialSessao?.id
                ? {
                      clinicId: effectiveClinicId,
                      userId: effectiveUserId,
                      patientId: patient.id,
                      especialidade,
                      sessaoId: String(initialSessao.id),
                  }
                : null,
        [effectiveClinicId, effectiveUserId, patient.id, especialidade, initialSessao?.id]
    )

    const isSigned = sessao?.status === 'assinado'

    const buildCurrentOfflinePayload = useCallback((): OfflineTatameSessionPayload => {
        return {
            data_sessao: dataSessao,
            duracao_minutos: Number(duracao) || 50,
            contexto,
            forma_mobilidade: formaMobilidade,
            condicao_inicial: condicaoInicial,
            objetivos_selecionados: objetivosSelecionados,
            estrategias: {
                nivel_assistencia: nivelAssistencia,
                selecionadas: estrategias,
            },
            planejamento_etapas: planejamentoEtapas,
            registro_desempenho: registroDesempenho,
            sessionInterfering,
            abcEpisodes,
            qualidade_movimento: qualidadeMovimento,
            analise_clinica: analiseClinica,
            decisao_proxima_sessao: decisaoProximaSessao,
            orientacao_familia: orientacaoFamilia,
        }
    }, [
        dataSessao,
        duracao,
        contexto,
        formaMobilidade,
        condicaoInicial,
        objetivosSelecionados,
        nivelAssistencia,
        estrategias,
        planejamentoEtapas,
        registroDesempenho,
        sessionInterfering,
        abcEpisodes,
        qualidadeMovimento,
        analiseClinica,
        decisaoProximaSessao,
        orientacaoFamilia,
    ])

    // Sugestões não-bloqueantes de promoção de fase (>= 80% por 3 sessões consecutivas)
    const promotionHintsByCode = useMemo(() => {
        const combined = [
            ...(Array.isArray(previousSessions) ? previousSessions : []),
            {
                id: sessao.id,
                data_sessao: dataSessao,
                registro_desempenho: registroDesempenho,
                grafico_indicadores: { abcEpisodes },
            },
        ]
        const analytics = computeSessionPlansAnalytics(combined)
        const hints: Record<string, PhasePromotionHint> = {}
        for (const obj of analytics.objectives) {
            if (obj.promotionSuggestion) {
                hints[obj.code] = obj.promotionSuggestion
            }
        }
        return hints
    }, [previousSessions, sessao.id, dataSessao, registroDesempenho, abcEpisodes])

    // Sincroniza aba ativa caso template mude ou a aba atual não exista no template
    useEffect(() => {
        if (template.categories && template.categories.length > 0) {
            if (!template.categories.some((c) => c.id === activeTab)) {
                setActiveTab(template.categories[0].id)
            }
        }
    }, [template, activeTab])

    // Helper: Atualiza campos dinâmicos de um objetivo selecionado
    const handleObjectiveParamChange = (code: string, fieldId: string, value: any) => {
        setObjetivosSelecionados((prev) =>
            prev.map((item) => {
                if (item.code === code) {
                    return {
                        ...item,
                        values: {
                            ...(item.values || {}),
                            [fieldId]: value,
                        },
                    }
                }
                return item
            })
        )
    }

    // Toggle de seleção de objetivo (limite 2 a 4)
    const handleToggleObjective = (obj: ObjectiveTemplate) => {
        const exists = objetivosSelecionados.some((o) => o.code === obj.code)

        if (exists) {
            // Remove
            setObjetivosSelecionados((prev) => prev.filter((o) => o.code !== obj.code))
            setRegistroDesempenho((prev) => prev.filter((r) => r.code !== obj.code))
        } else {
            // Adiciona (valida limite máximo de 4)
            if (objetivosSelecionados.length >= template.maxObjectives) {
                toast.warning(`Recomendado selecionar de 2 a ${template.maxObjectives} objetivos por sessão.`)
            }

            const defaultVals: Record<string, any> = {}
            obj.fields.forEach((f) => {
                if (f.defaultValue !== undefined) defaultVals[f.id] = f.defaultValue
            })

            const newItem = {
                code: obj.code,
                title: obj.title,
                category: obj.category,
                categoryLabel: obj.categoryLabel,
                values: defaultVals,
            }

            setObjetivosSelecionados((prev) => [...prev, newItem])

            // Inicializa linha correspondente no registro de desempenho
            setRegistroDesempenho((prev) => [
                ...prev,
                {
                    code: obj.code,
                    title: obj.title,
                    phase: 'INTERVENTION' as InterventionPhase,
                    baseline: '',
                    meta: '',
                    resultado: '',
                    assistencia: 'Independente',
                    qualidade: 'Adequada',
                    atingida: 'sim',
                    medicoes: ['% de independência'],
                },
            ])
        }
    }

    // Clonar Estrutura (metas, critérios e estratégias) da Sessão Anterior em 1 clique
    const handleCloneLastSession = async () => {
        try {
            setIsCloningLast(true)
            const res = await fetch(
                `/api/planos-sessao/${encodeURIComponent(especialidade)}/${encodeURIComponent(patient.id)}/sessoes?includeStructure=true`
            )
            if (!res.ok) throw new Error('Não foi possível consultar sessões anteriores.')
            const data = await res.json()
            const list = Array.isArray(data?.sessoes) ? data.sessoes : []
            const previous = list.find(
                (item: any) =>
                    item.id !== sessao.id &&
                    Array.isArray(item.objetivos_selecionados) &&
                    item.objetivos_selecionados.length > 0
            )
            if (!previous) {
                toast.info('Nenhuma sessão anterior com objetivos cadastrados foi encontrada.')
                return
            }

            const clonedObjectives = previous.objetivos_selecionados.map((obj: any) => ({
                ...obj,
                values: obj.values ? { ...obj.values } : {},
            }))
            setObjetivosSelecionados(clonedObjectives)

            // Reinicia a coleta de desempenho para a sessão de hoje preservando metas, fase clínica anterior e meta de duração
            const prevPerfByCode = new Map<string, any>()
            if (Array.isArray(previous.registro_desempenho)) {
                for (const item of previous.registro_desempenho) {
                    if (item?.code) prevPerfByCode.set(String(item.code), item)
                }
            }

            setRegistroDesempenho(
                clonedObjectives.map((obj: any) => {
                    const prevPerf = prevPerfByCode.get(String(obj.code))
                    const inheritedPhase = normalizeInterventionPhase(
                        prevPerf?.phase || previous.grafico_indicadores?.phasesByObjective?.[obj.code]
                    )
                    const inheritedTargetSec =
                        prevPerf?.durationTimer?.targetDurationSec ?? null
                    return {
                        code: obj.code,
                        title: obj.title,
                        phase: inheritedPhase,
                        durationTimer: inheritedTargetSec
                            ? {
                                  accumulatedMs: 0,
                                  runningSinceMs: null,
                                  targetDurationSec: inheritedTargetSec,
                                  trials: [],
                              }
                            : undefined,
                        baseline: '',
                        meta: prevPerf?.meta || '',
                        resultado: '',
                        assistencia: previous.estrategias?.nivel_assistencia || 'Independente',
                        qualidade: 'Adequada',
                        atingida: 'sim',
                        medicoes: ['% de independência'],
                    }
                })
            )

            if (previous.estrategias?.nivel_assistencia) {
                setNivelAssistencia(previous.estrategias.nivel_assistencia)
            }
            if (Array.isArray(previous.estrategias?.selecionadas)) {
                setEstrategias([...previous.estrategias.selecionadas])
            }
            if (Array.isArray(previous.planejamento_etapas) && previous.planejamento_etapas.length > 0) {
                setPlanejamentoEtapas(previous.planejamento_etapas.map((st: any) => ({ ...st })))
            }

            setShowTatameMode(true)
            toast.success(
                `${clonedObjectives.length} meta(s) e estratégias importadas da sessão anterior (${String(previous.data_sessao || '').split('-').reverse().join('/')}).`
            )
        } catch (err: any) {
            toast.error(err?.message || 'Erro ao clonar sessão anterior.')
        } finally {
            setIsCloningLast(false)
        }
    }

    // Salvar Dados no Servidor (com gravação prévia no IndexedDB e idempotência por client_revision_id)
    const handleSaveSession = useCallback(
        async (
            newStatus?: string,
            options?: { silent?: boolean; overridePayload?: OfflineTatameSessionPayload; overrideRevisionId?: number }
        ) => {
            if (isSigned) {
                if (!options?.silent) {
                    toast.info('Esta sessão já está assinada e bloqueada para edição.')
                }
                return false
            }

            const activePayload = options?.overridePayload || buildCurrentOfflinePayload()
            let revisionId = options?.overrideRevisionId || clientRevisionRef.current

            if (offlineIdentity) {
                const stored = await saveTatameDraftOffline({
                    identity: offlineIdentity,
                    payload: activePayload,
                    syncStatus: 'pending',
                    incrementPending: false,
                    explicitRevisionId: revisionId > 0 ? revisionId : undefined,
                })
                revisionId = stored.clientRevisionId
                clientRevisionRef.current = revisionId
            } else if (!revisionId) {
                revisionId = Date.now()
                clientRevisionRef.current = revisionId
            }

            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                setIsOnline(false)
                setSyncStatus('pending')
                setPendingOfflineCount((prev) => Math.max(1, prev))
                if (!options?.silent) {
                    toast.info('Sem conexão no momento. Alterações salvas localmente neste aparelho e serão sincronizadas automaticamente.')
                }
                return false
            }

            try {
                setIsSaving(true)
                setSyncStatus('syncing')

                const indicators = buildSessionIndicatorSummary(
                    activePayload.registro_desempenho,
                    activePayload.sessionInterfering,
                    activePayload.abcEpisodes,
                    revisionId
                )

                const payload = {
                    ...activePayload,
                    grafico_indicadores: indicators,
                    abc_episodes: activePayload.abcEpisodes,
                    client_revision_id: revisionId,
                    status: newStatus || sessao.status || 'rascunho',
                }

                const res = await fetch(
                    `/api/planos-sessao/${especialidade}/${patient.id}/sessoes/${sessao.id}`,
                    {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload),
                    }
                )

                if (res.status === 409) {
                    const errJson = await res.json().catch(() => ({}))
                    setSyncStatus('synced')
                    setPendingOfflineCount(0)
                    toast.warning(
                        errJson?.error || 'Sessão já assinada; alterações não sobrescreveram o documento final.'
                    )
                    return false
                }

                if (!res.ok) throw new Error('Falha ao sincronizar sessão')

                const data = await res.json()
                setSessao(data.sessao)
                setLastSaved(new Date())

                if (offlineIdentity) {
                    const updatedRec = await markTatameDraftSynced(offlineIdentity, revisionId)
                    if (updatedRec && updatedRec.syncStatus === 'pending') {
                        setSyncStatus('pending')
                        setPendingOfflineCount(updatedRec.pendingChangesCount)
                    } else {
                        setSyncStatus('synced')
                        setPendingOfflineCount(0)
                    }
                } else {
                    setSyncStatus('synced')
                    setPendingOfflineCount(0)
                }

                if (newStatus === 'assinado') {
                    toast.success('Plano de Sessão assinado e finalizado com sucesso!')
                    router.push(`/dashboard/pacientes/${patient.id}/planos-sessao/${especialidade}`)
                } else if (!options?.silent) {
                    toast.success('Rascunho salvo e sincronizado com sucesso!')
                }
                return true
            } catch {
                setSyncStatus('pending')
                setPendingOfflineCount((prev) => Math.max(1, prev))
                if (!options?.silent) {
                    toast.warning(
                        'Oscilação de rede detectada. Dados preservados no cofre offline deste aparelho.'
                    )
                }
                return false
            } finally {
                setIsSaving(false)
            }
        },
        [isSigned, buildCurrentOfflinePayload, offlineIdentity, sessao.status, sessao.id, especialidade, patient.id, router]
    )

    // 1. Hidratação inicial do cofre IndexedDB (caso haja pendências offline mais recentes neste aparelho)
    useEffect(() => {
        if (typeof window !== 'undefined') {
            setIsOnline(navigator.onLine !== false)
        }
        if (!offlineIdentity || isSigned) return

        let active = true
        loadTatameDraftOffline(offlineIdentity).then((stored) => {
            if (!active || !stored) return
            const serverRev = Number(
                initialSessao?.client_revision_id ??
                    initialSessao?.grafico_indicadores?.clientRevisionId ??
                    0
            )
            if (
                stored.syncStatus === 'pending' &&
                stored.pendingChangesCount > 0 &&
                stored.clientRevisionId > serverRev
            ) {
                const p = stored.payload
                clientRevisionRef.current = stored.clientRevisionId
                if (p.data_sessao) setDataSessao(p.data_sessao)
                if (p.duracao_minutos) setDuracao(p.duracao_minutos)
                if (p.contexto) setContexto(p.contexto)
                if (p.forma_mobilidade) setFormaMobilidade(p.forma_mobilidade)
                if (p.condicao_inicial) setCondicaoInicial(p.condicao_inicial)
                if (Array.isArray(p.objetivos_selecionados)) setObjetivosSelecionados(p.objetivos_selecionados)
                if (p.estrategias?.nivel_assistencia) setNivelAssistencia(p.estrategias.nivel_assistencia)
                if (Array.isArray(p.estrategias?.selecionadas)) setEstrategias(p.estrategias.selecionadas)
                if (Array.isArray(p.planejamento_etapas)) setPlanejamentoEtapas(p.planejamento_etapas)
                if (Array.isArray(p.registro_desempenho)) setRegistroDesempenho(p.registro_desempenho)
                if (Array.isArray(p.sessionInterfering)) setSessionInterfering(p.sessionInterfering)
                if (Array.isArray(p.abcEpisodes)) setAbcEpisodes(p.abcEpisodes)
                if (p.qualidade_movimento) setQualidadeMovimento(p.qualidade_movimento)
                if (p.analise_clinica) setAnaliseClinica(p.analise_clinica)
                if (p.decisao_proxima_sessao) setDecisaoProximaSessao(p.decisao_proxima_sessao)
                if (p.orientacao_familia) setOrientacaoFamilia(p.orientacao_familia)

                setSyncStatus('pending')
                setPendingOfflineCount(stored.pendingChangesCount)
                toast.info(
                    `Rascunho offline restaurado neste aparelho (${stored.pendingChangesCount} pendência(s)).`
                )

                if (typeof navigator === 'undefined' || navigator.onLine !== false) {
                    void handleSaveSession(undefined, {
                        silent: true,
                        overridePayload: p,
                        overrideRevisionId: stored.clientRevisionId,
                    })
                }
            }
        })

        return () => {
            active = false
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [offlineIdentity, isSigned])

    // 2. Listeners de reconexão (online / offline / visibilitychange) para sincronização automática
    useEffect(() => {
        if (typeof window === 'undefined') return

        const flushIfPending = () => {
            if (isSigned || isSavingRef.current) return
            if (navigator.onLine === false) return
            if (!offlineIdentity) return
            loadTatameDraftOffline(offlineIdentity).then((stored) => {
                if (stored && stored.syncStatus === 'pending' && stored.pendingChangesCount > 0) {
                    isSavingRef.current = true
                    Promise.resolve(
                        handleSaveSession(undefined, {
                            silent: true,
                            overridePayload: stored.payload,
                            overrideRevisionId: stored.clientRevisionId,
                        })
                    ).finally(() => {
                        isSavingRef.current = false
                    })
                }
            })
        }

        const handleOnline = () => {
            setIsOnline(true)
            flushIfPending()
        }
        const handleOffline = () => {
            setIsOnline(false)
        }
        const handleVisibility = () => {
            if (document.visibilityState === 'visible') {
                setIsOnline(navigator.onLine !== false)
                flushIfPending()
            }
        }

        window.addEventListener('online', handleOnline)
        window.addEventListener('offline', handleOffline)
        document.addEventListener('visibilitychange', handleVisibility)

        return () => {
            window.removeEventListener('online', handleOnline)
            window.removeEventListener('offline', handleOffline)
            document.removeEventListener('visibilitychange', handleVisibility)
        }
    }, [isSigned, offlineIdentity, handleSaveSession])

    // 3. Persistência instantânea (<10ms) no IndexedDB a cada toque + autosave de rede com debounce
    useEffect(() => {
        if (!isAutoSaveMountedRef.current) {
            isAutoSaveMountedRef.current = true
            return
        }
        if (isSigned) {
            return
        }

        const snapshot = buildCurrentOfflinePayload()

        if (offlineIdentity) {
            void saveTatameDraftOffline({
                identity: offlineIdentity,
                payload: snapshot,
                syncStatus: 'pending',
                incrementPending: true,
            }).then((rec) => {
                clientRevisionRef.current = rec.clientRevisionId
                setSyncStatus('pending')
                setPendingOfflineCount(rec.pendingChangesCount)
            })
        }

        if (isSavingRef.current) {
            return
        }
        if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current)

        autoSaveTimerRef.current = setTimeout(() => {
            if (isSigned || isSavingRef.current) return
            if (typeof navigator !== 'undefined' && navigator.onLine === false) return
            isSavingRef.current = true
            Promise.resolve(handleSaveSession(undefined, { silent: true })).finally(() => {
                isSavingRef.current = false
            })
        }, 12000)

        return () => {
            if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current)
        }
    }, [
        isSigned,
        offlineIdentity,
        buildCurrentOfflinePayload,
        handleSaveSession,
    ])

    // Renderizador de Frase de Objetivo com Inputs Reais
    const renderObjectiveInteractiveForm = (obj: ObjectiveTemplate) => {
        const selected = objetivosSelecionados.find((o) => o.code === obj.code)
        const isChecked = !!selected
        const currentVals = selected?.values || {}

        return (
            <div
                key={obj.code}
                className={`p-3.5 rounded-lg border transition-colors space-y-2.5 ${isChecked
                    ? 'border-primary/40 border-l-2 border-l-primary bg-accent/30'
                    : 'border-border hover:border-border/80 bg-card'
                    }`}
            >
                <div className="flex items-start gap-2.5">
                    <Checkbox
                        id={`obj_${obj.code}`}
                        checked={isChecked}
                        onCheckedChange={() => handleToggleObjective(obj)}
                        className="mt-0.5"
                    />
                    <div className="flex-1 min-w-0">
                        <Label
                            htmlFor={`obj_${obj.code}`}
                            className="font-medium text-xs cursor-pointer text-foreground flex items-baseline gap-1.5 leading-snug"
                        >
                            <span className="text-primary font-semibold tabular-nums shrink-0">
                                {obj.code}
                            </span>
                            <span>— {obj.title}</span>
                        </Label>
                    </div>
                </div>

                {/* Subcampos Interativos Reais */}
                {isChecked && (
                    <div className="pl-6 pt-2.5 space-y-2.5 border-t border-border/70 mt-2">
                        <p className="text-[11px] text-muted-foreground font-medium">
                            Parâmetros clínicos da sessão
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                            {obj.fields.map((field) => (
                                <div key={field.id} className="space-y-1">
                                    <Label className="text-[11px] font-medium text-muted-foreground">
                                        {field.label}
                                    </Label>
                                    {field.type === 'radio' && field.options ? (
                                        <RadioGroup
                                            value={currentVals[field.id] || field.defaultValue || field.options[0].value}
                                            onValueChange={(val) =>
                                                handleObjectiveParamChange(obj.code, field.id, val)
                                            }
                                            className="flex flex-wrap gap-2 pt-0.5"
                                        >
                                            {field.options.map((opt) => (
                                                <div key={opt.value} className="flex items-center space-x-1.5">
                                                    <RadioGroupItem
                                                        value={opt.value}
                                                        id={`${obj.code}_${field.id}_${opt.value}`}
                                                    />
                                                    <Label
                                                        htmlFor={`${obj.code}_${field.id}_${opt.value}`}
                                                        className="text-xs font-normal cursor-pointer"
                                                    >
                                                        {opt.label}
                                                    </Label>
                                                </div>
                                            ))}
                                        </RadioGroup>
                                    ) : (
                                        <Input
                                            type={field.type === 'number' ? 'number' : 'text'}
                                            placeholder={field.placeholder || ''}
                                            value={currentVals[field.id] || ''}
                                            onChange={(e) =>
                                                handleObjectiveParamChange(obj.code, field.id, e.target.value)
                                            }
                                            className="h-9 text-xs bg-card rounded-md shadow-none"
                                        />
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        )
    }

    return (
        <div className="space-y-5 max-w-[1400px] mx-auto px-1 sm:px-4 py-2 pb-16">
            {/* Cabeçalho Editorial Padronizado — Título em 1 linha, botões na mesma altura (36px) e cantos (8px) */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-4 border-b border-border sticky top-0 bg-background/95 backdrop-blur-sm z-30 pt-2">
                <div className="flex items-center gap-2.5 min-w-0">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        asChild
                        className="h-9 min-h-[44px] sm:min-h-[36px] px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground border-border bg-card shadow-none shrink-0"
                    >
                        <Link href={`/dashboard/pacientes/${patient.id}/planos-sessao/${especialidade}`} prefetch={false}>
                            <ArrowLeft className="w-3.5 h-3.5 mr-1" />
                            Voltar
                        </Link>
                    </Button>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                            <h1 className="text-base sm:text-lg font-semibold text-foreground tracking-tight whitespace-nowrap truncate leading-tight">
                                Plano de Sessão · {template.name}
                            </h1>
                            {sessao.status === 'assinado' && (
                                <Badge variant="outline" className="border-primary/30 bg-accent text-primary text-[11px] font-medium shrink-0">
                                    Assinado
                                </Badge>
                            )}
                            {!isSigned && (
                                syncStatus === 'syncing' ? (
                                    <Badge variant="outline" className="border-border bg-muted/40 text-muted-foreground text-[11px] font-medium shrink-0 gap-1">
                                        <RefreshCw className="w-3 h-3 animate-spin text-primary" />
                                        Sincronizando...
                                    </Badge>
                                ) : !isOnline || (syncStatus === 'pending' && pendingOfflineCount > 0) ? (
                                    <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-950 text-[11px] font-medium shrink-0 gap-1">
                                        <WifiOff className="w-3 h-3 text-amber-700" />
                                        Modo Offline — Salvo neste aparelho ({Math.max(1, pendingOfflineCount)})
                                    </Badge>
                                ) : (
                                    <Badge variant="outline" className="border-primary/25 bg-[#E6F2EE] text-[#114D3E] text-[11px] font-medium shrink-0 gap-1">
                                        <CheckCircle2 className="w-3 h-3 text-[#155E4B]" />
                                        Sincronizado
                                    </Badge>
                                )
                            )}
                        </div>
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5 flex-wrap mt-0.5 leading-tight">
                            <span className="font-medium text-foreground">{patient.full_name}</span>
                            <span>·</span>
                            <span>{clinicName}</span>
                            {lastSaved && (
                                <>
                                    <span>·</span>
                                    <span className="inline-flex items-center gap-1 text-muted-foreground tabular-nums whitespace-nowrap">
                                        <Check className="w-3 h-3 text-primary shrink-0" />
                                        Salvo às {lastSaved.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                </>
                            )}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleCloneLastSession}
                        disabled={isCloningLast}
                        className="h-9 min-h-[44px] sm:min-h-[36px] px-3 text-xs font-medium border-border bg-card text-foreground hover:bg-muted shadow-none whitespace-nowrap gap-1.5"
                        title="Copiar objetivos, parâmetros e estratégias da última sessão deste paciente"
                    >
                        <Copy className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        <span>{isCloningLast ? 'Importando...' : 'Clonar Anterior'}</span>
                    </Button>

                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setShowTatameMode((v) => !v)}
                        className={`h-9 min-h-[44px] sm:min-h-[36px] px-3 text-xs font-medium shadow-none whitespace-nowrap gap-1.5 ${
                            showTatameMode
                                ? 'bg-accent text-accent-foreground border-primary/40 hover:bg-accent/80'
                                : 'border-border bg-card text-foreground hover:bg-muted'
                        }`}
                    >
                        <Target className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span>{showTatameMode ? `Ocultar ${quickCollectorLabel}` : quickCollectorLabel}</span>
                    </Button>

                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleSaveSession('rascunho')}
                        disabled={isSaving}
                        className="h-9 min-h-[44px] sm:min-h-[36px] px-3 text-xs font-medium border-border bg-card text-foreground hover:bg-muted shadow-none whitespace-nowrap gap-1.5"
                    >
                        <Save className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        <span>{isSaving ? 'Salvando...' : 'Salvar Rascunho'}</span>
                    </Button>

                    <Button
                        type="button"
                        size="sm"
                        onClick={() => handleSaveSession('assinado')}
                        disabled={isSaving}
                        className="h-9 min-h-[44px] sm:min-h-[36px] px-3.5 text-xs font-medium bg-primary hover:bg-primary/90 text-primary-foreground shadow-none whitespace-nowrap gap-1.5"
                    >
                        <FileCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>Finalizar e Assinar</span>
                    </Button>
                </div>
            </div>

            {/* Integração Multidisciplinar — Últimos 7 dias de outras especialidades */}
            <CrossSpecialtyContextCard
                patientId={patient.id}
                currentSpecialty={especialidade}
            />

            {/* Modo Tatame — Coleta Rápida DTT/NET, Cronômetro, Fases e ABC */}
            {showTatameMode && (
                <QuickDttCollector
                    registroDesempenho={registroDesempenho}
                    onUpdateRegistro={setRegistroDesempenho}
                    sessionInterfering={sessionInterfering}
                    onUpdateSessionInterfering={setSessionInterfering}
                    abcEpisodes={abcEpisodes}
                    onUpdateAbcEpisodes={setAbcEpisodes}
                    promotionHintsByCode={promotionHintsByCode}
                    syncStatus={syncStatus}
                    pendingOfflineCount={pendingOfflineCount}
                    isOnline={isOnline}
                    onSyncNow={() => void handleSaveSession('rascunho')}
                    disabled={isSigned}
                />
            )}

            {/* Cabeçalho da Folha: Data, Duração, Contexto (e Mobilidade apenas para especialidades motoras) */}
            <Card className="rounded-xl border border-border shadow-none">
                <CardHeader className="py-3.5 px-5 bg-muted/20 border-b border-border">
                    <CardTitle className="text-sm font-semibold text-foreground">
                        Identificação da Sessão
                    </CardTitle>
                </CardHeader>
                <CardContent className={`pt-4 px-5 grid grid-cols-1 sm:grid-cols-2 ${isMotorSpecialty ? 'md:grid-cols-4' : 'md:grid-cols-3'} gap-4 text-xs`}>
                    <div className="space-y-1.5">
                        <Label htmlFor="dt_sessao" className="text-xs font-medium text-foreground">Data da Sessão *</Label>
                        <Input
                            id="dt_sessao"
                            type="date"
                            value={dataSessao}
                            onChange={(e) => setDataSessao(e.target.value)}
                            className="h-9 text-xs tabular-nums"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="dur_sessao" className="text-xs font-medium text-foreground">Duração (minutos) *</Label>
                        <Input
                            id="dur_sessao"
                            type="number"
                            value={duracao}
                            onChange={(e) => setDuracao(Number(e.target.value))}
                            className="h-9 text-xs tabular-nums"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="contexto_sessao" className="text-xs font-medium text-foreground">Contexto *</Label>
                        <Select value={contexto} onValueChange={setContexto}>
                            <SelectTrigger id="contexto_sessao" className="h-9 text-xs">
                                <SelectValue placeholder="Selecione o contexto" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="Clínica">Clínica</SelectItem>
                                <SelectItem value="Domicílio">Domicílio</SelectItem>
                                <SelectItem value="Escola">Escola</SelectItem>
                                <SelectItem value="Comunidade">Comunidade</SelectItem>
                                <SelectItem value="Outro">Outro</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    {isMotorSpecialty && (
                        <div className="space-y-1.5">
                            <Label htmlFor="forma_mob" className="text-xs font-medium text-foreground">Forma Predominante de Mobilidade</Label>
                            <Select value={formaMobilidade} onValueChange={setFormaMobilidade}>
                                <SelectTrigger id="forma_mob" className="h-9 text-xs">
                                    <SelectValue placeholder="Selecione a mobilidade" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="Marcha independente">Marcha independente</SelectItem>
                                    <SelectItem value="Marcha com supervisão">Marcha com supervisão</SelectItem>
                                    <SelectItem value="Marcha com dispositivo auxiliar">Marcha com disp. auxiliar</SelectItem>
                                    <SelectItem value="Mobilidade no solo">Mobilidade no solo</SelectItem>
                                    <SelectItem value="Cadeira de rodas manual">Cadeira de rodas manual</SelectItem>
                                    <SelectItem value="Cadeira de rodas motorizada">Cadeira de rodas motorizada</SelectItem>
                                    <SelectItem value="Mobilidade dependente">Mobilidade dependente</SelectItem>
                                    <SelectItem value="Outro">Outro</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* SEÇÃO 1: CONDIÇÃO INICIAL */}
            <Card className="rounded-xl border border-border shadow-none">
                <CardHeader className="py-3.5 px-5 bg-muted/20 border-b border-border">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2 text-foreground">
                        <Activity className="w-4 h-4 text-primary" />
                        1. Condição Inicial do Paciente
                    </CardTitle>
                </CardHeader>
                <CardContent className="pt-4 px-5 space-y-4 text-xs">
                    <div>
                        <Label className="font-medium text-foreground mb-1.5 block">
                            Estado Geral
                        </Label>
                        <div className="flex flex-wrap gap-1.5">
                            {template.initialConditions.generalStates.map((st) => {
                                const active = condicaoInicial.estados_gerais?.includes(st)
                                return (
                                    <Badge
                                        key={st}
                                        variant={active ? 'default' : 'outline'}
                                        onClick={() => {
                                            const current = condicaoInicial.estados_gerais || []
                                            const next = active
                                                ? current.filter((x: string) => x !== st)
                                                : [...current, st]
                                            setCondicaoInicial({ ...condicaoInicial, estados_gerais: next })
                                        }}
                                        className={`cursor-pointer px-2.5 py-1 text-xs font-medium select-none transition-colors rounded-md ${active
                                            ? 'bg-primary hover:bg-primary/90 text-primary-foreground border-primary'
                                            : 'hover:bg-muted text-muted-foreground border-border bg-card'
                                            }`}
                                    >
                                        {st}
                                    </Badge>
                                )
                            })}
                        </div>
                    </div>

                    <div>
                        <Label className="font-medium text-foreground mb-1.5 block">
                            Alterações desde a última sessão
                        </Label>
                        <div className="flex flex-wrap gap-1.5">
                            {template.initialConditions.recentChanges.map((ch) => {
                                const active = condicaoInicial.alteracoes_recentes?.includes(ch)
                                return (
                                    <Badge
                                        key={ch}
                                        variant={active ? 'default' : 'outline'}
                                        onClick={() => {
                                            const current = condicaoInicial.alteracoes_recentes || []
                                            const next = active
                                                ? current.filter((x: string) => x !== ch)
                                                : [...current, ch]
                                            setCondicaoInicial({ ...condicaoInicial, alteracoes_recentes: next })
                                        }}
                                        className={`cursor-pointer px-2.5 py-1 text-xs font-medium select-none transition-colors rounded-md ${active
                                            ? 'bg-primary hover:bg-primary/90 text-primary-foreground border-primary'
                                            : 'hover:bg-muted text-muted-foreground border-border bg-card'
                                            }`}
                                    >
                                        {ch}
                                    </Badge>
                                )
                            })}
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="obs_condicao" className="font-medium text-foreground">Observações Clínicas Iniciais</Label>
                        <Textarea
                            id="obs_condicao"
                            rows={2}
                            placeholder="Descreva detalhes observáveis relevantes ao início do atendimento..."
                            value={condicaoInicial.observacoes || ''}
                            onChange={(e) =>
                                setCondicaoInicial({ ...condicaoInicial, observacoes: e.target.value })
                            }
                            className="text-xs"
                        />
                    </div>
                </CardContent>
            </Card>

            {/* SEÇÃO 2: SELEÇÃO DOS OBJETIVOS DA SESSÃO */}
            <Card className="rounded-xl border border-border shadow-none">
                <CardHeader className="py-3.5 px-5 bg-muted/20 border-b border-border">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div>
                            <CardTitle className="text-sm font-semibold flex items-center gap-2 text-foreground">
                                <Target className="w-4 h-4 text-primary" />
                                2. Seleção dos Objetivos da Sessão
                            </CardTitle>
                            <CardDescription className="text-xs mt-0.5">
                                Selecione preferencialmente de 2 a {template.maxObjectives} objetivos prioritários e preencha os parâmetros da sessão.
                            </CardDescription>
                        </div>
                        <Badge
                            variant="outline"
                            className={`font-medium text-xs tabular-nums shrink-0 ${objetivosSelecionados.length >= 2 && objetivosSelecionados.length <= 4
                                ? 'bg-accent text-primary border-primary/30'
                                : 'bg-muted/40 text-muted-foreground border-border'
                                }`}
                        >
                            {objetivosSelecionados.length} de {template.maxObjectives} selecionados
                        </Badge>
                    </div>
                </CardHeader>
                <CardContent className="pt-4 px-5 space-y-4">
                    {/* Abas por Categoria Oficial */}
                    <Tabs value={activeTab} onValueChange={setActiveTab}>
                        <div className="overflow-x-auto pb-2">
                            <TabsList className="h-9 inline-flex w-max p-1 bg-muted/50 border border-border rounded-md">
                                {template.categories.map((cat) => {
                                    const count = objetivosSelecionados.filter(
                                        (o) => o.category === cat.id
                                    ).length
                                    return (
                                        <TabsTrigger
                                            key={cat.id}
                                            value={cat.id}
                                            className="text-xs font-medium px-3 py-1 gap-1.5 rounded-sm data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-none"
                                        >
                                            <span>{cat.id}</span>
                                            {count > 0 && (
                                                <span className="bg-primary text-primary-foreground text-[10px] w-4 h-4 rounded-full inline-flex items-center justify-center font-semibold tabular-nums">
                                                    {count}
                                                </span>
                                            )}
                                        </TabsTrigger>
                                    )
                                })}
                            </TabsList>
                        </div>

                        {template.categories.map((cat) => (
                            <TabsContent key={cat.id} value={cat.id} className="space-y-3 pt-2">
                                <div className="border-b border-border pb-2 mb-3">
                                    <h3 className="font-semibold text-xs uppercase tracking-wide text-muted-foreground">
                                        {cat.label}
                                    </h3>
                                </div>
                                <div className="space-y-2.5">
                                    {cat.objectives.map((obj) => renderObjectiveInteractiveForm(obj))}
                                </div>
                            </TabsContent>
                        ))}
                    </Tabs>
                </CardContent>
            </Card>

            {/* SEÇÕES 3 e 4: NÍVEL DE ASSISTÊNCIA E ESTRATÉGIAS */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <Card className="rounded-xl border border-border shadow-none">
                    <CardHeader className="py-3.5 px-5 bg-muted/20 border-b border-border">
                        <CardTitle className="text-sm font-semibold text-foreground">
                            3. Padronização do Nível de Assistência
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-3 px-5 space-y-1.5 text-xs">
                        <RadioGroup
                            value={nivelAssistencia}
                            onValueChange={setNivelAssistencia}
                            className="space-y-1.5"
                        >
                            {template.assistanceLevels.map((lvl) => (
                                <div
                                    key={lvl.id}
                                    className="flex items-start space-x-2.5 p-2 rounded-md hover:bg-muted/40 transition-colors"
                                >
                                    <RadioGroupItem value={lvl.id} id={`lvl_${lvl.id}`} className="mt-0.5" />
                                    <div className="flex-1 cursor-pointer">
                                        <Label htmlFor={`lvl_${lvl.id}`} className="font-medium text-xs text-foreground cursor-pointer">
                                            {lvl.label}
                                        </Label>
                                        <p className="text-[11px] text-muted-foreground">{lvl.description}</p>
                                    </div>
                                </div>
                            ))}
                        </RadioGroup>
                    </CardContent>
                </Card>

                <Card className="rounded-xl border border-border shadow-none">
                    <CardHeader className="py-3.5 px-5 bg-muted/20 border-b border-border">
                        <CardTitle className="text-sm font-semibold text-foreground">
                            4. Estratégias de Intervenção
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-3.5 px-5 space-y-3.5 text-xs">
                        {template.strategies.map((group) => (
                            <div key={group.category} className="space-y-1.5">
                                <p className="font-semibold text-[11px] text-muted-foreground uppercase tracking-wide">
                                    {group.category}
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    {group.items.map((item) => {
                                        const active = estrategias.includes(item)
                                        return (
                                            <Badge
                                                key={item}
                                                variant={active ? 'default' : 'outline'}
                                                onClick={() => {
                                                    const next = active
                                                        ? estrategias.filter((x) => x !== item)
                                                        : [...estrategias, item]
                                                    setEstrategias(next)
                                                }}
                                                className={`cursor-pointer px-2.5 py-1 text-xs font-medium select-none transition-colors rounded-md ${active
                                                    ? 'bg-primary hover:bg-primary/90 text-primary-foreground border-primary'
                                                    : 'hover:bg-muted text-muted-foreground border-border bg-card'
                                                    }`}
                                            >
                                                {item}
                                            </Badge>
                                        )
                                    })}
                                </div>
                            </div>
                        ))}
                    </CardContent>
                </Card>
            </div>

            {/* SEÇÃO 5: PLANEJAMENTO DA SESSÃO (ETAPAS E DOSES) */}
            <Card className="rounded-xl border border-border shadow-none">
                <CardHeader className="py-3.5 px-5 bg-muted/20 border-b border-border">
                    <CardTitle className="text-sm font-semibold text-foreground">
                        5. Planejamento da Sessão (Etapas e Doses)
                    </CardTitle>
                </CardHeader>
                <CardContent className="pt-4 px-5">
                    <div className="space-y-2.5 text-xs">
                        {planejamentoEtapas.map((etapa) => (
                            <div
                                key={etapa.id}
                                className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center p-3 rounded-lg bg-muted/20 border border-border/70"
                            >
                                <div className="sm:col-span-5 font-medium text-foreground">
                                    {etapa.id} · {etapa.nome}
                                </div>
                                <div className="sm:col-span-2 flex items-center gap-1.5">
                                    <Input
                                        type="number"
                                        value={etapa.minutos}
                                        onChange={(e) => {
                                            const val = Number(e.target.value)
                                            setPlanejamentoEtapas((prev) =>
                                                prev.map((it) => (it.id === etapa.id ? { ...it, minutos: val } : it))
                                            )
                                        }}
                                        className="h-9 text-xs tabular-nums bg-card"
                                    />
                                    <span className="text-muted-foreground text-xs shrink-0">min</span>
                                </div>
                                <div className="sm:col-span-5">
                                    <Input
                                        placeholder="Dose planejada ou observações..."
                                        value={etapa.dose || ''}
                                        onChange={(e) => {
                                            const val = e.target.value
                                            setPlanejamentoEtapas((prev) =>
                                                prev.map((it) => (it.id === etapa.id ? { ...it, dose: val } : it))
                                            )
                                        }}
                                        className="h-9 text-xs bg-card"
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>

            {/* SEÇÃO 6: REGISTRO OBJETIVO DE RESULTADO */}
            <Card className="rounded-xl border border-border shadow-none">
                <CardHeader className="py-3.5 px-5 bg-muted/20 border-b border-border">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <CardTitle className="text-sm font-semibold text-foreground">
                            6. Registro Objetivo de Resultado
                        </CardTitle>
                        <span className="text-xs text-muted-foreground">
                            Cálculo de evolução automático
                        </span>
                    </div>
                </CardHeader>
                <CardContent className="pt-4 px-5">
                    {registroDesempenho.length === 0 ? (
                        <p className="text-xs text-muted-foreground py-3">
                            Selecione pelo menos 2 objetivos na Seção 2 acima para registrar os resultados da sessão.
                        </p>
                    ) : (
                        <div className="space-y-3.5 text-xs">
                            {registroDesempenho.map((reg, idx) => (
                                <div
                                    key={reg.code}
                                    className="p-4 rounded-lg border border-border bg-card space-y-3"
                                >
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/70 pb-2.5">
                                        <span className="font-semibold text-foreground leading-snug">
                                            <span className="text-primary tabular-nums mr-1.5">#{idx + 1} {reg.code}</span>
                                            — {reg.title}
                                        </span>
                                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                                            <Badge
                                                variant="outline"
                                                className={`text-[10px] font-medium ${getInterventionPhaseMeta(reg.phase).badgeClass}`}
                                            >
                                                <Layers className="w-3 h-3 mr-1" />
                                                {getInterventionPhaseMeta(reg.phase).label} ({getInterventionPhaseMeta(reg.phase).shortCode})
                                            </Badge>
                                            <Select
                                                value={normalizeInterventionPhase(reg.phase)}
                                                onValueChange={(val) => {
                                                    setRegistroDesempenho((prev) =>
                                                        prev.map((r) =>
                                                            r.code === reg.code
                                                                ? { ...r, phase: val as InterventionPhase }
                                                                : r
                                                        )
                                                    )
                                                }}
                                            >
                                                <SelectTrigger className="h-9 text-xs w-36">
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
                                            <Label className="text-xs font-medium text-muted-foreground whitespace-nowrap">Meta atingida</Label>
                                            <Select
                                                value={reg.atingida || 'sim'}
                                                onValueChange={(val) => {
                                                    setRegistroDesempenho((prev) =>
                                                        prev.map((r) => (r.code === reg.code ? { ...r, atingida: val } : r))
                                                    )
                                                }}
                                            >
                                                <SelectTrigger className="h-9 text-xs w-28">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="sim">Sim</SelectItem>
                                                    <SelectItem value="parcial">Parcial</SelectItem>
                                                    <SelectItem value="nao">Não</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                        <div className="space-y-1">
                                            <Label className="text-xs font-medium text-muted-foreground">Baseline Atual</Label>
                                            <Input
                                                placeholder="Ex: 5/10 ou 2 min"
                                                value={reg.baseline || ''}
                                                onChange={(e) => {
                                                    const val = e.target.value
                                                    setRegistroDesempenho((prev) =>
                                                        prev.map((r) => (r.code === reg.code ? { ...r, baseline: val } : r))
                                                    )
                                                }}
                                                className="h-9 text-xs"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs font-medium text-muted-foreground">Meta da Sessão</Label>
                                            <Input
                                                placeholder="Ex: 8/10 ou 4 min"
                                                value={reg.meta || ''}
                                                onChange={(e) => {
                                                    const val = e.target.value
                                                    setRegistroDesempenho((prev) =>
                                                        prev.map((r) => (r.code === reg.code ? { ...r, meta: val } : r))
                                                    )
                                                }}
                                                className="h-9 text-xs"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs font-medium text-muted-foreground">Resultado Observado</Label>
                                            <Input
                                                placeholder="Ex: 7/10 ou 3,5 min"
                                                value={reg.resultado || ''}
                                                onChange={(e) => {
                                                    const val = e.target.value
                                                    setRegistroDesempenho((prev) =>
                                                        prev.map((r) => (r.code === reg.code ? { ...r, resultado: val } : r))
                                                    )
                                                }}
                                                className="h-9 text-xs"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs font-medium text-muted-foreground">{qualityFieldLabel}</Label>
                                            <Select
                                                value={reg.qualidade || 'Adequada'}
                                                onValueChange={(val) => {
                                                    setRegistroDesempenho((prev) =>
                                                        prev.map((r) => (r.code === reg.code ? { ...r, qualidade: val } : r))
                                                    )
                                                }}
                                            >
                                                <SelectTrigger className="h-9 text-xs">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="Adequada">Adequada</SelectItem>
                                                    <SelectItem value="Pequenas compensações">Pequenas compensações</SelectItem>
                                                    <SelectItem value="Compensações moderadas">Compensações moderadas</SelectItem>
                                                    <SelectItem value="Compensações importantes">Compensações importantes</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Resumo de Episódios Comportamentais ABC registrados na Sessão */}
                    {abcEpisodes.length > 0 && (
                        <div className="mt-4 pt-4 border-t border-border space-y-2">
                            <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                                    <ClipboardList className="w-3.5 h-3.5 text-primary" />
                                    Episódios Comportamentais ABC na Sessão ({abcEpisodes.length})
                                </p>
                                <Badge variant="outline" className="text-[11px] bg-[#FAFAF8]">
                                    Integrado à Supervisão e ao PDF
                                </Badge>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                {abcEpisodes.map((ep) => {
                                    const intensityMeta =
                                        ABC_INTENSITY_OPTIONS.find((i) => i.value === ep.intensity) ||
                                        ABC_INTENSITY_OPTIONS[1]
                                    return (
                                        <div
                                            key={ep.id}
                                            className="rounded-lg border border-border bg-[#FAFAF8] p-3 space-y-1 text-xs"
                                        >
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <Badge
                                                    variant="outline"
                                                    className={`text-[10px] ${intensityMeta.badgeClass}`}
                                                >
                                                    Intensidade {intensityMeta.label}
                                                </Badge>
                                                {ep.hypothesis && (
                                                    <Badge variant="outline" className="text-[10px] bg-white">
                                                        {getAbcHypothesisLabel(ep.hypothesis)}
                                                    </Badge>
                                                )}
                                                {ep.durationSec && ep.durationSec > 0 && (
                                                    <Badge variant="outline" className="font-mono text-[10px] bg-white">
                                                        {formatDurationMmSs(ep.durationSec)}
                                                    </Badge>
                                                )}
                                            </div>
                                            <p className="text-foreground leading-snug">
                                                <strong>A:</strong> {ep.antecedent} · <strong>B:</strong> {ep.behavior} ·{' '}
                                                <strong>C:</strong> {ep.consequence}
                                            </p>
                                            {ep.notes && (
                                                <p className="text-[11px] text-muted-foreground">{ep.notes}</p>
                                            )}
                                        </div>
                                    )
                                })}
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* SEÇÕES 7 e 8: QUALIDADE E ANÁLISE CLÍNICA */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <Card className="rounded-xl border border-border shadow-none">
                    <CardHeader className="py-3.5 px-5 bg-muted/20 border-b border-border">
                        <CardTitle className="text-sm font-semibold text-foreground">
                            7. {qualitySectionTitle}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-3.5 px-5 space-y-3 text-xs">
                        <div className="flex flex-wrap gap-1.5">
                            {((template.movementQualityOptions && template.movementQualityOptions.length > 0)
                                ? template.movementQualityOptions
                                : [
                                    'Engajamento colaborativo',
                                    'Adequada',
                                    'Necessidade de apoio/intervenção',
                                    'Oscilação atencional',
                                    'Fadiga progressiva',
                                    'Outro'
                                ]
                            ).map((item) => {
                                const active = qualidadeMovimento.itens?.includes(item)
                                return (
                                    <Badge
                                        key={item}
                                        variant={active ? 'default' : 'outline'}
                                        onClick={() => {
                                            const current = qualidadeMovimento.itens || []
                                            const next = active
                                                ? current.filter((x: string) => x !== item)
                                                : [...current, item]
                                            setQualidadeMovimento({ ...qualidadeMovimento, itens: next })
                                        }}
                                        className={`cursor-pointer px-2.5 py-1 text-xs font-medium select-none transition-colors rounded-md ${active
                                            ? 'bg-primary hover:bg-primary/90 text-primary-foreground border-primary'
                                            : 'hover:bg-muted text-muted-foreground border-border bg-card'
                                            }`}
                                    >
                                        {item}
                                    </Badge>
                                )
                            })}
                        </div>
                        <Textarea
                            placeholder="Descrição complementar do desempenho observado na sessão..."
                            rows={2}
                            value={qualidadeMovimento.descricao || ''}
                            onChange={(e) =>
                                setQualidadeMovimento({ ...qualidadeMovimento, descricao: e.target.value })
                            }
                            className="text-xs"
                        />
                    </CardContent>
                </Card>

                <Card className="rounded-xl border border-border shadow-none">
                    <CardHeader className="py-3.5 px-5 bg-muted/20 border-b border-border">
                        <CardTitle className="text-sm font-semibold text-foreground">
                            8. Análise Clínica
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-3.5 px-5 space-y-3 text-xs">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-medium text-muted-foreground">Principal Limitador do Desempenho</Label>
                            <Select
                                value={analiseClinica.limitador_principal || ''}
                                onValueChange={(val) =>
                                    setAnaliseClinica({ ...analiseClinica, limitador_principal: val })
                                }
                            >
                                <SelectTrigger className="h-9 text-xs">
                                    <SelectValue placeholder="Selecione o limitador" />
                                </SelectTrigger>
                                <SelectContent>
                                    {((template.clinicalLimiters && template.clinicalLimiters.length > 0)
                                        ? template.clinicalLimiters
                                        : [
                                            'Regulação emocional / Frustração',
                                            'Engajamento / Motivação',
                                            'Atenção e concentração',
                                            'Ansiedade e insegurança',
                                            'Rigidez cognitiva / Transição',
                                            'Oposição / Recusa a demandas',
                                            'Compreensão da tarefa',
                                            'Fadiga cognitiva',
                                            'Sobrecarga sensorial',
                                            'Controle postural e força',
                                            'Ambiente / Distratores externos',
                                            'Outro'
                                        ]
                                    ).map((lim) => (
                                        <SelectItem key={lim} value={lim}>
                                            {lim}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-medium text-muted-foreground">Transferência para Atividade Funcional</Label>
                            <Select
                                value={analiseClinica.transferencia_funcional || 'emergente'}
                                onValueChange={(val) =>
                                    setAnaliseClinica({ ...analiseClinica, transferencia_funcional: val })
                                }
                            >
                                <SelectTrigger className="h-9 text-xs">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="nao_observada">Não observada</SelectItem>
                                    <SelectItem value="emergente">Emergente</SelectItem>
                                    <SelectItem value="parcial">Parcial</SelectItem>
                                    <SelectItem value="consistente">Consistente</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* SEÇÕES 9 e 10: DECISÃO PRÓXIMA SESSÃO E ORIENTAÇÃO */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <Card className="rounded-xl border border-border shadow-none">
                    <CardHeader className="py-3.5 px-5 bg-muted/20 border-b border-border">
                        <CardTitle className="text-sm font-semibold text-foreground">
                            9. Decisão para a Próxima Sessão
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-3.5 px-5 space-y-3 text-xs">
                        <div className="flex flex-wrap gap-1.5">
                            {template.nextSessionDecisions.map((dec) => {
                                const active = decisaoProximaSessao.decisoes?.includes(dec)
                                return (
                                    <Badge
                                        key={dec}
                                        variant={active ? 'default' : 'outline'}
                                        onClick={() => {
                                            const current = decisaoProximaSessao.decisoes || []
                                            const next = active
                                                ? current.filter((x: string) => x !== dec)
                                                : [...current, dec]
                                            setDecisaoProximaSessao({ ...decisaoProximaSessao, decisoes: next })
                                        }}
                                        className={`cursor-pointer px-2.5 py-1 text-xs font-medium select-none transition-colors rounded-md ${active
                                            ? 'bg-primary hover:bg-primary/90 text-primary-foreground border-primary'
                                            : 'hover:bg-muted text-muted-foreground border-border bg-card'
                                            }`}
                                    >
                                        {dec}
                                    </Badge>
                                )
                            })}
                        </div>
                        <Input
                            placeholder="Próxima meta detalhada..."
                            value={decisaoProximaSessao.proxima_meta || ''}
                            onChange={(e) =>
                                setDecisaoProximaSessao({
                                    ...decisaoProximaSessao,
                                    proxima_meta: e.target.value,
                                })
                            }
                            className="h-9 text-xs"
                        />
                    </CardContent>
                </Card>

                <Card className="rounded-xl border border-border shadow-none">
                    <CardHeader className="py-3.5 px-5 bg-muted/20 border-b border-border">
                        <CardTitle className="text-sm font-semibold text-foreground">
                            10. Orientação à Família e Escola
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-3.5 px-5 space-y-3 text-xs">
                        <div className="flex flex-wrap gap-1.5">
                            {template.generalizationContexts.map((ctx) => {
                                const active = orientacaoFamilia.contextos?.includes(ctx)
                                return (
                                    <Badge
                                        key={ctx}
                                        variant={active ? 'default' : 'outline'}
                                        onClick={() => {
                                            const current = orientacaoFamilia.contextos || []
                                            const next = active
                                                ? current.filter((x: string) => x !== ctx)
                                                : [...current, ctx]
                                            setOrientacaoFamilia({ ...orientacaoFamilia, contextos: next })
                                        }}
                                        className={`cursor-pointer px-2.5 py-1 text-xs font-medium select-none transition-colors rounded-md ${active
                                            ? 'bg-primary hover:bg-primary/90 text-primary-foreground border-primary'
                                            : 'hover:bg-muted text-muted-foreground border-border bg-card'
                                            }`}
                                    >
                                        {ctx}
                                    </Badge>
                                )
                            })}
                        </div>
                        <Textarea
                            placeholder="Descreva a orientação funcional compartilhada com os cuidadores..."
                            rows={2}
                            value={orientacaoFamilia.orientacao || ''}
                            onChange={(e) =>
                                setOrientacaoFamilia({ ...orientacaoFamilia, orientacao: e.target.value })
                            }
                            className="text-xs"
                        />
                    </CardContent>
                </Card>
            </div>

            {/* ASSISTENTE CLÍNICO IA — ESTRUTURADOR DE EVOLUÇÃO + CHECK ANTI-GLOSA */}
            <EvolutionAiStructurer
                patientId={patient.id}
                patientName={patient.full_name}
                specialty={template.name || especialidade}
                defaultFormat="TERAPEUTICA"
                disabled={sessao.status === 'assinado'}
                currentRawText={condicaoInicial.observacoes || ''}
                structuredContext={{
                    estadosGerais: Array.isArray(condicaoInicial.estados_gerais)
                        ? condicaoInicial.estados_gerais
                        : [],
                    objetivos: objetivosSelecionados
                        .map((o: any) => `${o.code || ''} ${o.title || o.descricao || ''}`.trim())
                        .filter(Boolean),
                    limitador: analiseClinica.limitador_principal || '',
                    proximaMeta: decisaoProximaSessao.proxima_meta || '',
                    orientacaoFamilia: orientacaoFamilia.orientacao || '',
                }}
                onApplyText={(text, conduct) => {
                    setCondicaoInicial((prev: any) => ({ ...prev, observacoes: text }))
                    if (conduct && !orientacaoFamilia.orientacao) {
                        setOrientacaoFamilia((prev: any) => ({ ...prev, orientacao: conduct }))
                    }
                }}
            />

            {/* SEÇÃO 11: ASSINATURA DO PROFISSIONAL */}
            <Card className="rounded-xl border border-border border-l-2 border-l-primary bg-card shadow-none">
                <CardContent className="py-4 px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-accent text-primary flex items-center justify-center shrink-0">
                            <Shield className="w-4 h-4" />
                        </div>
                        <div>
                            <p className="font-semibold text-sm text-foreground">
                                11. Responsabilidade e Autoria Clínica ({template.councilName})
                            </p>
                            <p className="text-xs text-muted-foreground">
                                Registro eletrônico em conformidade com as diretrizes clínicas do CliniGo e LGPD.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => handleSaveSession('rascunho')}
                            disabled={isSaving}
                            className="text-xs font-medium h-9 min-h-[44px] sm:min-h-[36px] border-border bg-card shadow-none"
                        >
                            Salvar Rascunho
                        </Button>
                        <Button
                            type="button"
                            onClick={() => handleSaveSession('assinado')}
                            disabled={isSaving}
                            className="text-xs font-medium h-9 min-h-[44px] sm:min-h-[36px] bg-primary hover:bg-primary/90 text-primary-foreground shadow-none gap-1.5"
                        >
                            <FileCheck className="w-3.5 h-3.5" />
                            Finalizar e Assinar
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}
