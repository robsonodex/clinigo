import fs from 'fs'
import path from 'path'
import {
    __resetTatameMemoryStoreForTests,
    buildTatameStoreKey,
    clearSyncedTatameDrafts,
    listPendingTatameDrafts,
    loadTatameDraftOffline,
    markTatameDraftSynced,
    sanitizeTatamePayloadForOffline,
    saveTatameDraftOffline,
    type OfflineTatameSessionPayload,
    type TatameStoreIdentity,
} from '@/lib/session-plans/offline-tatame-store'
import {
    ABC_ANTECEDENT_OPTIONS,
    ABC_BEHAVIOR_OPTIONS,
    ABC_CONSEQUENCE_OPTIONS,
    ABC_HYPOTHESIS_OPTIONS,
    computeAbcAnalytics,
    computeDurationSummary,
    computeMonotonicElapsedMs,
    computeSessionPlansAnalytics,
    formatDurationMmSs,
    getInterventionPhaseMeta,
    normalizeInterventionPhase,
    type AbcEpisodeEntry,
} from '@/lib/session-plans/learning-curve'
import { computeSupervisionRadar } from '@/lib/session-plans/supervision-radar'

const ROOT = process.cwd()

function createSamplePayload(overrides?: Partial<OfflineTatameSessionPayload>): OfflineTatameSessionPayload {
    return {
        data_sessao: '2026-12-15',
        duracao_minutos: 50,
        contexto: 'Sala ABA 02',
        condicao_inicial: {},
        objetivos_selecionados: [{ codigo: 'COM01', titulo: 'Mando funcional' }],
        estrategias: { nivel_assistencia: 'gestual', selecionadas: ['NET'] },
        planejamento_etapas: [],
        registro_desempenho: [
            {
                codigo: 'COM01',
                titulo: 'Mando funcional',
                fase_intervencao: 'INTERVENTION',
                tentativas: 10,
                acertos: 8,
                percentual_acerto: 80,
                dtt: { independent: 8, prompted: 2, error: 0, promptLevel: 'gestual', events: [] },
            },
        ],
        sessionInterfering: [],
        abcEpisodes: [],
        qualidade_movimento: {},
        analise_clinica: {},
        decisao_proxima_sessao: {},
        orientacao_familia: {},
        ...overrides,
    }
}

describe('Fase 1 — Modo Tatame Offline-First, Cronômetro Monotônico, Fases e ABC', () => {
    beforeEach(() => {
        __resetTatameMemoryStoreForTests()
    })

    describe('1.1 Cofre Offline Multi-Tenant (IndexedDB / Fallback) sem PII', () => {
        const idClinicA: TatameStoreIdentity = {
            clinicId: 'clinic-aaa',
            userId: 'user-111',
            patientId: 'patient-999',
            especialidade: 'aba',
            sessaoId: 'sessao-001',
        }
        const idClinicB: TatameStoreIdentity = {
            ...idClinicA,
            clinicId: 'clinic-bbb',
        }

        it('constrói chave composta multi-tenant estrita e bloqueia identidade incompleta', () => {
            expect(buildTatameStoreKey(idClinicA)).toBe('clinic-aaa:user-111:patient-999:aba:sessao-001')
            expect(buildTatameStoreKey(idClinicA)).not.toBe(buildTatameStoreKey(idClinicB))
            expect(() =>
                buildTatameStoreKey({ ...idClinicA, clinicId: '' })
            ).toThrow()
        })

        it('remove recursivamente qualquer campo PII (LGPD) antes de persistir localmente', async () => {
            const contaminatedPayload: any = {
                ...createSamplePayload(),
                full_name: 'Paciente Confidencial',
                patient_name: 'Paciente Confidencial',
                cpf: '123.456.789-00',
                telefone: '21999990000',
                email: 'familia@exemplo.com',
                endereco: 'Rua Secreta 100',
                carteirinha: '999888777',
                date_of_birth: '2021-05-10',
                condicao_inicial: {
                    observacao_tecnica: 'Boa regulação',
                    guardian_name: 'Mãe Confidencial',
                    whatsapp: '5521999990000',
                },
            }

            const sanitized = sanitizeTatamePayloadForOffline(contaminatedPayload)
            expect(sanitized.full_name).toBeUndefined()
            expect(sanitized.patient_name).toBeUndefined()
            expect(sanitized.cpf).toBeUndefined()
            expect(sanitized.telefone).toBeUndefined()
            expect(sanitized.email).toBeUndefined()
            expect(sanitized.endereco).toBeUndefined()
            expect(sanitized.carteirinha).toBeUndefined()
            expect(sanitized.date_of_birth).toBeUndefined()
            expect(sanitized.condicao_inicial.guardian_name).toBeUndefined()
            expect(sanitized.condicao_inicial.whatsapp).toBeUndefined()
            expect(sanitized.condicao_inicial.observacao_tecnica).toBe('Boa regulação')

            const saved = await saveTatameDraftOffline({
                identity: idClinicA,
                payload: contaminatedPayload,
            })
            const serialized = JSON.stringify(saved)
            expect(serialized).not.toContain('Paciente Confidencial')
            expect(serialized).not.toContain('123.456.789-00')
            expect(serialized).not.toContain('familia@exemplo.com')
            expect(serialized).not.toContain('999888777')
        })

        it('mantém revisão monotônica, isola clínicas e limpa apenas registros sincronizados no signOut', async () => {
            const first = await saveTatameDraftOffline({
                identity: idClinicA,
                payload: createSamplePayload(),
                syncStatus: 'pending',
            })
            const second = await saveTatameDraftOffline({
                identity: idClinicA,
                payload: createSamplePayload({ duracao_minutos: 60 }),
                syncStatus: 'pending',
            })

            expect(second.clientRevisionId).toBeGreaterThan(first.clientRevisionId)
            expect(second.pendingChangesCount).toBe(2)

            // Se tentar marcar sincronizado com revisão antiga, preserva pendente
            const staleSync = await markTatameDraftSynced(idClinicA, first.clientRevisionId)
            expect(staleSync?.syncStatus).toBe('pending')

            // Com revisão atual, marca como sincronizado
            const synced = await markTatameDraftSynced(idClinicA, second.clientRevisionId)
            expect(synced?.syncStatus).toBe('synced')
            expect(synced?.pendingChangesCount).toBe(0)

            // Clínica B permanece pendente e isolada
            await saveTatameDraftOffline({
                identity: idClinicB,
                payload: createSamplePayload(),
                syncStatus: 'pending',
            })
            const pendingB = await listPendingTatameDrafts({ clinicId: 'clinic-bbb' })
            expect(pendingB).toHaveLength(1)

            // Limpeza no signOut remove sincronizados da Clínica A e preserva pendência da Clínica B
            const removedCount = await clearSyncedTatameDrafts()
            expect(removedCount).toBe(1)
            expect(await loadTatameDraftOffline(idClinicA)).toBeNull()
            expect(await loadTatameDraftOffline(idClinicB)).not.toBeNull()
        })

        it('valida idempotência de client_revision_id, bloqueio de sessão assinada (409) e limpeza no signOut do AuthProvider', () => {
            const routeSrc = fs.readFileSync(
                path.join(
                    ROOT,
                    'app/api/planos-sessao/[especialidade]/[pacienteId]/sessoes/[sessaoId]/route.ts'
                ),
                'utf8'
            )
            expect(routeSrc).toContain('SESSION_ALREADY_SIGNED')
            expect(routeSrc).toContain('status: 409')
            expect(routeSrc).toContain('client_revision_id')
            expect(routeSrc).toContain('idempotentSkip: true')

            const authSrc = fs.readFileSync(
                path.join(ROOT, 'components/providers/AuthProvider.tsx'),
                'utf8'
            )
            expect(authSrc).toContain('clearSyncedTatameDrafts')
        })
    })

    describe('1.2 Cronômetro Monotônico de Duração por Alvo (imune a bloqueio de tela)', () => {
        it('calcula tempo exato pós-suspensão da tela via accumulatedMs + (nowMs - runningSinceMs)', () => {
            const startedAt = 1_700_000_000_000
            // Acumulado prévio de 35s + tablet bloqueado por 95s (total esperado: 130s = 02:10)
            const elapsedMs = computeMonotonicElapsedMs(
                { accumulatedMs: 35_000, runningSinceMs: startedAt },
                startedAt + 95_000
            )
            expect(elapsedMs).toBe(130_000)
            expect(formatDurationMmSs(Math.floor(elapsedMs / 1000))).toBe('02:10')

            // Quando pausado, ignora avanço do relógio
            const pausedMs = computeMonotonicElapsedMs(
                { accumulatedMs: 42_000, runningSinceMs: null },
                startedAt + 500_000
            )
            expect(pausedMs).toBe(42_000)
        })

        it('calcula Melhor, Média, Total e alcance automático da meta de duração alvo', () => {
            const summary = computeDurationSummary({
                accumulatedMs: 0,
                runningSinceMs: null,
                targetDurationSec: 120,
                trials: [
                    { id: 't1', durationSec: 90, recordedAtIso: '2026-12-15T10:00:00Z', metTarget: false },
                    { id: 't2', durationSec: 135, recordedAtIso: '2026-12-15T10:05:00Z', metTarget: true },
                    { id: 't3', durationSec: 105, recordedAtIso: '2026-12-15T10:10:00Z', metTarget: false },
                ],
            })

            expect(summary.trialsCount).toBe(3)
            expect(summary.bestSec).toBe(135)
            expect(summary.totalSec).toBe(330)
            expect(summary.avgSec).toBe(110)
            expect(summary.reachedTarget).toBe(true)
            expect(summary.formattedSummary).toContain('02:15')
        })
    })

    describe('1.3 Fases Clínicas (LB/INT/MAN/GEN), Linhas de Mudança de Fase e Promoção', () => {
        it('normaliza fases clínicas com fallback retrocompatível para INTERVENTION', () => {
            expect(normalizeInterventionPhase(undefined)).toBe('INTERVENTION')
            expect(normalizeInterventionPhase('LB')).toBe('BASELINE')
            expect(normalizeInterventionPhase('MAN')).toBe('MAINTENANCE')
            expect(normalizeInterventionPhase('GEN')).toBe('GENERALIZATION')
            expect(getInterventionPhaseMeta('BASELINE').shortCode).toBe('LB')
            expect(getInterventionPhaseMeta('GENERALIZATION').shortCode).toBe('GEN')
        })

        it('detecta linhas de mudança de fase e sugere promoção automática após domínio >=80% x 3', () => {
            const sessions = [
                {
                    id: 's1',
                    data_sessao: '2026-12-01',
                    registro_desempenho: [
                        { code: 'COM01', title: 'Mando vocal', phase: 'BASELINE', resultado: '30%' },
                    ],
                },
                {
                    id: 's2',
                    data_sessao: '2026-12-04',
                    registro_desempenho: [
                        { code: 'COM01', title: 'Mando vocal', phase: 'INTERVENTION', resultado: '80%' },
                    ],
                },
                {
                    id: 's3',
                    data_sessao: '2026-12-08',
                    registro_desempenho: [
                        { code: 'COM01', title: 'Mando vocal', phase: 'INTERVENTION', resultado: '85%' },
                    ],
                },
                {
                    id: 's4',
                    data_sessao: '2026-12-12',
                    registro_desempenho: [
                        { code: 'COM01', title: 'Mando vocal', phase: 'INTERVENTION', resultado: '90%' },
                    ],
                },
            ]

            const analytics = computeSessionPlansAnalytics(sessions)
            const obj = analytics.objectives.find((o) => o.code === 'COM01')!

            expect(obj).toBeDefined()
            expect(obj.currentPhase).toBe('INTERVENTION')
            expect(obj.phaseChanges).toHaveLength(1)
            expect(obj.phaseChanges[0].fromPhase).toBe('BASELINE')
            expect(obj.phaseChanges[0].toPhase).toBe('INTERVENTION')
            expect(obj.phaseChanges[0].toShortCode).toBe('INT')
            expect(obj.status).toBe('dominada')
            expect(obj.promotionSuggestion?.targetPhase).toBe('MAINTENANCE')
            expect(obj.promotionSuggestion?.message).toContain('Manutenção')
        })
    })

    describe('1.4 Registro Comportamental ABC e Alerta na Mesa de Supervisão (30d)', () => {
        it('mantém catálogo completo de chips A-B-C e computa distribuição analítica por antecedente e hipótese', () => {
            expect(ABC_ANTECEDENT_OPTIONS.length).toBeGreaterThanOrEqual(7)
            expect(ABC_BEHAVIOR_OPTIONS.length).toBeGreaterThanOrEqual(8)
            expect(ABC_CONSEQUENCE_OPTIONS.length).toBeGreaterThanOrEqual(7)
            expect(ABC_HYPOTHESIS_OPTIONS).toHaveLength(4)

            const episodes: AbcEpisodeEntry[] = [
                {
                    id: 'abc-1',
                    recordedAtIso: '2026-12-10T14:00:00Z',
                    antecedent: 'Transição de atividade',
                    behavior: 'Crise de desregulação ou choro',
                    intensity: 'alta',
                    durationSec: 180,
                    consequence: 'Pausa de regulação sensorial',
                    hypothesis: 'fuga_esquiva',
                    notes: 'Ocorreu ao encerrar atividade com blocos.',
                },
                {
                    id: 'abc-2',
                    recordedAtIso: '2026-12-12T15:00:00Z',
                    antecedent: 'Transição de atividade',
                    behavior: 'Fuga ou esquiva',
                    intensity: 'moderada',
                    durationSec: 45,
                    consequence: 'Comunicação funcional (FCT)',
                    hypothesis: 'fuga_esquiva',
                },
                {
                    id: 'abc-3',
                    recordedAtIso: '2026-12-14T16:00:00Z',
                    antecedent: 'Negativa ou retirada de item',
                    behavior: 'Recusa ativa',
                    intensity: 'leve',
                    consequence: 'Redirecionamento funcional',
                    hypothesis: 'acesso_item',
                },
            ]

            const summary = computeAbcAnalytics(episodes)
            expect(summary.totalEpisodes).toBe(3)
            expect(summary.highIntensityCount).toBe(1)
            expect(summary.moderateIntensityCount).toBe(1)
            expect(summary.lowIntensityCount).toBe(1)
            expect(summary.byAntecedent[0].label).toBe('Transição de atividade')
            expect(summary.byAntecedent[0].count).toBe(2)
            expect(summary.byHypothesis[0].key).toBe('fuga_esquiva')
        })

        it('sinaliza paciente com episódio ABC de intensidade Alta nos últimos 30 dias na Mesa de Supervisão', () => {
            const nowMs = new Date('2026-12-15T15:00:00Z').getTime()
            const radar = computeSupervisionRadar(
                [
                    {
                        id: 'sess-high',
                        paciente_id: 'pac-1',
                        patient_name: 'Paciente Exemplo',
                        especialidade: 'aba',
                        data_sessao: '2026-12-10',
                        registro_desempenho: [],
                        grafico_indicadores: {
                            abcEpisodes: [
                                {
                                    id: 'ep-high',
                                    recordedAtIso: '2026-12-10T10:00:00Z',
                                    antecedent: 'Apresentação de demanda',
                                    behavior: 'Heteroagressividade',
                                    intensity: 'alta',
                                    consequence: 'Comunicação funcional (FCT)',
                                    hypothesis: 'fuga_esquiva',
                                },
                            ],
                        },
                    },
                    {
                        id: 'sess-old',
                        paciente_id: 'pac-2',
                        patient_name: 'Paciente Antigo',
                        especialidade: 'aba',
                        data_sessao: '2026-10-01',
                        registro_desempenho: [],
                        grafico_indicadores: {
                            abcEpisodes: [
                                {
                                    id: 'ep-old',
                                    recordedAtIso: '2026-10-01T10:00:00Z',
                                    antecedent: 'Outro',
                                    behavior: 'Autolesão',
                                    intensity: 'alta',
                                    consequence: 'Outro',
                                },
                            ],
                        },
                    },
                ],
                60,
                nowMs
            )

            expect(radar.highIntensityAbcAlerts).toHaveLength(1)
            expect(radar.highIntensityAbcAlerts[0].patientId).toBe('pac-1')
            expect(radar.highIntensityAbcAlerts[0].highIntensityCount).toBe(1)
            expect(radar.clinicalDraftSummary).toContain('ABC')
        })
    })
})
