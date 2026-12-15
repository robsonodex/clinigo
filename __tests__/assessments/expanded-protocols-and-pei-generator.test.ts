import fs from 'fs'
import path from 'path'
import {
    ABA_COMUNICACAO_OPERANTES_PROTOCOL,
    AUTONOMIA_AVDS_PRONTIDAO_PROTOCOL,
    DESENVOLVIMENTO_INFANTIL_0_6_PROTOCOL,
    NATIVE_ASSESSMENT_PROTOCOLS,
    getNativeAssessmentProtocol,
} from '@/lib/assessments/catalog'
import {
    buildDeterministicPeiFallback,
    buildPeiAiPrompts,
    calculateAgeInMonths,
    parseOrFallbackPeiResponse,
    peiGenerationResponseSchema,
    selectPriorityMilestonesForPei,
} from '@/lib/assessments/pei-generator'
import type { AssessmentScoresMap } from '@/lib/assessments/types'

const ROOT = process.cwd()

describe('Fase 2 — 3 Novos Protocolos Nativos (276 Marcos) e Gerador Assistido de PEI (CliniGo IA)', () => {
    describe('2.1 Integridade Estrutural dos 3 Novos Protocolos Autorais (276 marcos)', () => {
        it('entrega exatamente 7 protocolos nativos e 276 novos marcos (90 + 96 + 90) com códigos únicos e domínios válidos', () => {
            expect(NATIVE_ASSESSMENT_PROTOCOLS).toHaveLength(7)

            const newProtocols = [
                {
                    key: 'aba-comunicacao-operantes',
                    protocol: ABA_COMUNICACAO_OPERANTES_PROTOCOL,
                    expectedLevels: 3,
                    expectedDomains: 10,
                    expectedItems: 90,
                },
                {
                    key: 'autonomia-avds-prontidao',
                    protocol: AUTONOMIA_AVDS_PRONTIDAO_PROTOCOL,
                    expectedLevels: 4,
                    expectedDomains: 12,
                    expectedItems: 96,
                },
                {
                    key: 'desenvolvimento-infantil-0-6',
                    protocol: DESENVOLVIMENTO_INFANTIL_0_6_PROTOCOL,
                    expectedLevels: 6,
                    expectedDomains: 5,
                    expectedItems: 90,
                },
            ]

            let totalNewMilestones = 0
            const globalCodes = new Set<string>()
            const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u

            for (const entry of newProtocols) {
                const resolved = getNativeAssessmentProtocol(entry.key)
                expect(resolved).toBeDefined()
                expect(entry.protocol.isNative).toBe(true)
                expect(entry.protocol.levels).toHaveLength(entry.expectedLevels)
                expect(entry.protocol.domains).toHaveLength(entry.expectedDomains)
                expect(entry.protocol.items).toHaveLength(entry.expectedItems)

                const domainIds = new Set(entry.protocol.domains.map((d) => d.id))
                const levelNums = new Set(entry.protocol.levels.map((l) => l.level))

                for (const item of entry.protocol.items) {
                    expect(domainIds.has(item.domainId)).toBe(true)
                    expect(levelNums.has(item.level)).toBe(true)
                    expect(globalCodes.has(item.code)).toBe(false)
                    expect(item.title.length).toBeGreaterThan(15)
                    expect(emojiRegex.test(item.title)).toBe(false)
                    expect(item.title).not.toMatch(/(?<!&)&(?!&)/)
                    globalCodes.add(item.code)
                }

                totalNewMilestones += entry.protocol.items.length
            }

            expect(totalNewMilestones).toBe(276)
        })
    })

    describe('2.2 Priorização de Marcos, Idade (date_of_birth), Zero PII e Fallback Determinístico Zero-500', () => {
        it('calcula idade em meses a partir de date_of_birth tratando null e datas inválidas com segurança', () => {
            const ref = new Date('2026-12-15T12:00:00Z')
            expect(calculateAgeInMonths('2023-06-15', ref)).toBe(42)
            expect(calculateAgeInMonths('2023-06-20', ref)).toBe(41)
            expect(calculateAgeInMonths(null, ref)).toBeNull()
            expect(calculateAgeInMonths(undefined, ref)).toBeNull()
            expect(calculateAgeInMonths('data-invalida', ref)).toBeNull()
        })

        it('seleciona até 12 marcos priorizando Em Emergência (+/-) antes de Não Adquirido (-) equilibrados por domínio', () => {
            const scores: AssessmentScoresMap = {}
            // Marca 6 itens como 'emerging' em domínios variados e 12 como 'not_acquired'
            const items = ABA_COMUNICACAO_OPERANTES_PROTOCOL.items
            const emergingCodes: string[] = []
            const notAcquiredCodes: string[] = []

            for (let i = 0; i < 6; i++) {
                const it = items[i * 9] // 1 por domínio
                scores[it.code] = { value: 'emerging' }
                emergingCodes.push(it.code)
            }
            for (let i = 0; i < 10; i++) {
                const it = items[i * 9 + 1]
                scores[it.code] = { value: 'not_acquired' }
                notAcquiredCodes.push(it.code)
            }
            // Itens adquiridos e N/A devem ser ignorados
            scores[items[2].code] = { value: 'acquired' }
            scores[items[3].code] = { value: 'na' }

            const selected = selectPriorityMilestonesForPei(
                ABA_COMUNICACAO_OPERANTES_PROTOCOL,
                scores,
                [1, 2, 3],
                12
            )

            expect(selected).toHaveLength(12)
            // Os 6 primeiros devem ser todos 'emerging'
            expect(selected.slice(0, 6).every((m) => m.scoreValue === 'emerging')).toBe(true)
            // Os 6 seguintes devem ser todos 'not_acquired'
            expect(selected.slice(6).every((m) => m.scoreValue === 'not_acquired')).toBe(true)
            // Distribuição equilibrada entre domínios
            const uniqueDomains = new Set(selected.map((m) => m.domainId))
            expect(uniqueDomains.size).toBeGreaterThanOrEqual(6)
        })

        it('gera prompts sem PII e garante fallback determinístico válido no Zod quando saída de IA falha (zero 500)', () => {
            const firstThree = ABA_COMUNICACAO_OPERANTES_PROTOCOL.items.filter((i) => i.level === 1).slice(0, 3)
            const scores: AssessmentScoresMap = {
                [firstThree[0].code]: { value: 'emerging' },
                [firstThree[1].code]: { value: 'not_acquired' },
                [firstThree[2].code]: { value: 'emerging' },
            }
            const milestones = selectPriorityMilestonesForPei(
                ABA_COMUNICACAO_OPERANTES_PROTOCOL,
                scores,
                [1],
                12
            )

            const prompts = buildPeiAiPrompts({
                protocolName: ABA_COMUNICACAO_OPERANTES_PROTOCOL.name,
                specialty: ABA_COMUNICACAO_OPERANTES_PROTOCOL.specialty,
                ageMonths: 42,
                milestones,
            })

            // Garante ausência de PII e presença dos códigos técnicos
            expect(prompts.userPrompt).toContain('42')
            expect(prompts.userPrompt).toContain(firstThree[0].code)
            expect(prompts.userPrompt).not.toMatch(/cpf|telefone|endere[cç]o|carteirinha/i)

            const fallback = buildDeterministicPeiFallback({
                protocolName: ABA_COMUNICACAO_OPERANTES_PROTOCOL.name,
                ageMonths: 42,
                milestones,
            })
            expect(peiGenerationResponseSchema.safeParse(fallback).success).toBe(true)
            expect(fallback.goals).toHaveLength(3)

            // Simula saída malformada da IA -> fallback entra sem erro
            const recovered = parseOrFallbackPeiResponse({ invalid: true }, fallback)
            expect(recovered.usedSchemaFallback).toBe(true)
            expect(recovered.response.goals).toHaveLength(3)
        })
    })

    describe('2.3 Blindagem RBAC (403), Isolamento clinic_id, date_of_birth, Commit Idempotente e audit_logs', () => {
        it('bloqueia RECEPTIONIST, FINANCIAL e READONLY com HTTP 403 e isola clinic_id + doctor-patient-scope', () => {
            const peiAuthSrc = fs.readFileSync(path.join(ROOT, 'lib/assessments/pei-auth.ts'), 'utf8')
            expect(peiAuthSrc).toContain("new Set(['SUPER_ADMIN', 'CLINIC_ADMIN', 'DOCTOR'])")
            expect(peiAuthSrc).not.toContain("'RECEPTIONIST'")
            expect(peiAuthSrc).not.toContain("'FINANCIAL'")
            expect(peiAuthSrc).not.toContain("'READONLY'")
            expect(peiAuthSrc).toContain('status: 403')
            expect(peiAuthSrc).toContain('resolveClinicId')
            expect(peiAuthSrc).toContain('getDoctorLinkedPatientIds')
            expect(peiAuthSrc).toContain('full_name')
            expect(peiAuthSrc).not.toMatch(/\.select\([^)]*\bname\b/)
        })

        it('usa patients.date_of_birth (nunca birth_date) e runClinigoAiTask em generate-pei', () => {
            const genSrc = fs.readFileSync(
                path.join(ROOT, 'app/api/patients/[id]/assessments/[assessmentId]/generate-pei/route.ts'),
                'utf8'
            )
            expect(genSrc).toContain('requirePeiClinicalAuth')
            expect(genSrc).toContain('date_of_birth')
            expect(genSrc).not.toContain('birth_date')
            expect(genSrc).toContain('runClinigoAiTask')
            expect(genSrc).toContain('buildDeterministicPeiFallback')
            expect(genSrc).toContain(".eq('clinic_id', auth.ctx.clinicId)")
        })

        it('grava metas de forma idempotente em therapeutic_plan_goals e audita com severity info (minúsculo)', () => {
            const commitSrc = fs.readFileSync(
                path.join(ROOT, 'app/api/patients/[id]/assessments/[assessmentId]/commit-pei/route.ts'),
                'utf8'
            )
            expect(commitSrc).toContain('requirePeiClinicalAuth')
            expect(commitSrc).toContain('therapeutic_plans')
            expect(commitSrc).toContain('therapeutic_plan_goals')
            expect(commitSrc).toContain('normalizeTitleForDedup')
            expect(commitSrc).toContain('existingTitles.has(normTitle)')
            expect(commitSrc).toContain("action: 'GENERATE_AND_COMMIT_PEI_GOALS'")
            expect(commitSrc).toContain("severity: 'info'")
            expect(commitSrc).not.toMatch(/severity:\s*['"](INFO|WARNING|CRITICAL)['"]/)
            expect(commitSrc).toContain(".eq('clinic_id', auth.ctx.clinicId)")
        })

        it('garante migração SQL 100% aditiva com RELOAD SCHEMA e modal editorial sem Sparkles/emojis/alert', () => {
            const migSql = fs.readFileSync(
                path.join(ROOT, 'supabase/migrations/20261215153000_tatame_offline_phases_abc_and_pei_ai.sql'),
                'utf8'
            )
            expect(migSql).toContain('ADD COLUMN IF NOT EXISTS')
            expect(migSql).toContain("NOTIFY pgrst, 'reload schema'")

            const modalSrc = fs.readFileSync(
                path.join(ROOT, 'components/assessments/PeiAiReviewModal.tsx'),
                'utf8'
            )
            expect(modalSrc).not.toContain('Sparkles')
            expect(modalSrc).not.toContain('PartyPopper')
            expect(modalSrc).not.toMatch(/bg-gradient-to-/)
            expect(modalSrc).not.toMatch(/\b(alert|confirm)\s*\(/)
            expect(modalSrc).toContain('/dashboard/planos-terapeuticos')
            expect(modalSrc).toContain('Aprovar e Incorporar Metas ao PEI')
        })
    })
})
