/**
 * Motor Clínico de Geração Assistida de PEI (Plano Educacional / Terapêutico Individualizado)
 * a partir de Avaliações Clínicas Estruturadas + CliniGo IA com Escudo LGPD.
 *
 * 100% puro, testável em Jest, ZERO envio de PII e Fallback Determinístico Local completo.
 */

import { z } from 'zod'
import type {
    AssessmentScoresMap,
    ClinicalAssessmentProtocol,
    GoalCandidateItem,
} from './types'
import { extractGoalCandidates } from './scoring'

export const peiGoalSuggestionSchema = z.object({
    domain: z.string().trim().min(2).max(120),
    sourceMilestoneCode: z.string().trim().min(2).max(40),
    goalTitle: z.string().trim().min(4).max(240),
    masteryCriterion: z.string().trim().min(4).max(260),
    teachingStrategy: z.string().trim().min(4).max(400),
    initialPromptLevel: z.enum([
        'independente',
        'gestual',
        'verbal',
        'modelacao',
        'fisica_parcial',
        'fisica_total',
    ]),
    measurementType: z.enum(['PERCENTAGE_TRIALS', 'DURATION_SECONDS']),
    recommendedInitialPhase: z.enum([
        'BASELINE',
        'INTERVENTION',
        'MAINTENANCE',
        'GENERALIZATION',
    ]),
    familyHomeGuidance: z.string().trim().min(4).max(360),
})

export const peiGenerationResponseSchema = z.object({
    clinicalRationale: z.string().trim().min(10).max(800),
    goals: z.array(peiGoalSuggestionSchema).min(1).max(12),
})

export type PeiGoalSuggestion = z.infer<typeof peiGoalSuggestionSchema>
export type PeiGenerationResponse = z.infer<typeof peiGenerationResponseSchema>

/**
 * Calcula idade em meses com segurança a partir de `patients.date_of_birth` (tratando null/inválido).
 */
export function calculateAgeInMonths(
    dateOfBirth: string | null | undefined,
    referenceDate: Date = new Date()
): number | null {
    if (!dateOfBirth) return null
    const clean = String(dateOfBirth).split('T')[0]
    const parts = clean.split('-').map(Number)
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
        return null
    }
    const [year, month, day] = parts
    if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) {
        return null
    }

    const refYear = referenceDate.getUTCFullYear()
    const refMonth = referenceDate.getUTCMonth() + 1
    const refDay = referenceDate.getUTCDate()

    let months = (refYear - year) * 12 + (refMonth - month)
    if (refDay < day) {
        months -= 1
    }
    if (months < 0) return 0
    return months
}

/**
 * Seleciona de forma determinística até `maxCount` (padrão 12) marcos prioritários:
 * 1. Marcos Em Emergência (+/-) primeiro (ordenados do nível inicial para o superior e equilibrados por domínio).
 * 2. Marcos Não Adquiridos (-) estruturantes em seguida (também equilibrados por domínio).
 */
export function selectPriorityMilestonesForPei(
    protocol: Pick<ClinicalAssessmentProtocol, 'domains' | 'items'>,
    scores: AssessmentScoresMap,
    selectedLevels?: number[],
    maxCount = 12
): GoalCandidateItem[] {
    const allCandidates = extractGoalCandidates(protocol, scores, selectedLevels)
    if (allCandidates.length <= maxCount) {
        return allCandidates
    }

    const emerging = allCandidates.filter((c) => c.scoreValue === 'emerging')
    const notAcquired = allCandidates.filter((c) => c.scoreValue === 'not_acquired')

    const pickBalanced = (pool: GoalCandidateItem[], limit: number): GoalCandidateItem[] => {
        if (limit <= 0 || pool.length === 0) return []
        const byDomain = new Map<string, GoalCandidateItem[]>()
        for (const item of pool) {
            if (!byDomain.has(item.domainId)) byDomain.set(item.domainId, [])
            byDomain.get(item.domainId)!.push(item)
        }

        const queues = Array.from(byDomain.values())
        const picked: GoalCandidateItem[] = []

        while (picked.length < limit) {
            let addedInRound = false
            for (const queue of queues) {
                if (picked.length >= limit) break
                const next = queue.shift()
                if (next) {
                    picked.push(next)
                    addedInRound = true
                }
            }
            if (!addedInRound) break
        }
        return picked
    }

    const chosenEmerging = pickBalanced(emerging, maxCount)
    const remaining = maxCount - chosenEmerging.length
    const chosenNotAcquired = remaining > 0 ? pickBalanced(notAcquired, remaining) : []

    return [...chosenEmerging, ...chosenNotAcquired]
}

function inferMeasurementType(item: GoalCandidateItem): 'PERCENTAGE_TRIALS' | 'DURATION_SECONDS' {
    const text = `${item.title} ${item.criterion || ''}`.toLowerCase()
    const durationKeywords = [
        'permanece',
        'sustenta',
        'aguarda',
        'tolera espera',
        'minuto',
        'minutos',
        'segundos',
        'equilíbrio',
        'sentado',
        'atenção em tarefa',
    ]
    return durationKeywords.some((kw) => text.includes(kw))
        ? 'DURATION_SECONDS'
        : 'PERCENTAGE_TRIALS'
}

/**
 * Fallback Determinístico Local 100% compatível com o schema Zod (garante ZERO HTTP 500).
 */
export function buildDeterministicPeiFallback(params: {
    protocolName: string
    ageMonths: number | null
    milestones: GoalCandidateItem[]
}): PeiGenerationResponse {
    const emergingCount = params.milestones.filter((m) => m.scoreValue === 'emerging').length
    const notAcquiredCount = params.milestones.length - emergingCount
    const ageNote =
        params.ageMonths !== null
            ? `Faixa etária considerada: ${params.ageMonths} meses.`
            : 'Faixa etária não informada no cadastro.'

    const goals: PeiGoalSuggestion[] = params.milestones.slice(0, 12).map((item) => {
        const isEmerging = item.scoreValue === 'emerging'
        const measurementType = inferMeasurementType(item)

        const masteryCriterion =
            item.criterion && item.criterion.trim().length >= 8
                ? `${item.criterion.trim()} em 3 sessões consecutivas (critério mínimo 80%).`
                : measurementType === 'DURATION_SECONDS'
                  ? 'Sustentar o comportamento alvo pelo tempo meta definido em 3 sessões consecutivas sem fuga.'
                  : 'Alcançar 80% ou mais de respostas independentes em 3 sessões consecutivas com redução de dicas.'

        const teachingStrategy = isEmerging
            ? `Ensino naturalista (NET) combinado a blocos curtos de tentativas discretas (DTT) em ${item.domainLabel}, com esvanecimento gradual de dica (prompt fading) e reforçamento diferencial imediato.`
            : `Modelagem estruturada com encadeamento de tarefa e apoio visual em ${item.domainLabel}, iniciando por sondagem de linha de base antes de avançar para ensino sistemático com reforçamento contínuo.`

        const familyHomeGuidance = `Praticar ${item.domainLabel.toLowerCase()} por 5 minutos diários na rotina de casa, oferecendo uma oportunidade natural de resposta antes de dar dica e celebrando cada aproximação funcional.`

        return {
            domain: item.domainLabel,
            sourceMilestoneCode: item.code,
            goalTitle: item.title.slice(0, 220),
            masteryCriterion,
            teachingStrategy,
            initialPromptLevel: isEmerging ? 'gestual' : 'modelacao',
            measurementType,
            recommendedInitialPhase: isEmerging ? 'INTERVENTION' : 'BASELINE',
            familyHomeGuidance,
        }
    })

    return {
        clinicalRationale: `Sugestão estruturada a partir de ${params.protocolName} (${emergingCount} marco(s) em emergência +/- priorizados para consolidação rápida e ${notAcquiredCount} marco(s) estruturantes - equilibrados por domínio). ${ageNote} Revisão e aprovação técnica exclusivas do profissional supervisor.`,
        goals,
    }
}

/**
 * Monta prompts estritamente técnicos com ZERO PII (sem nome, CPF, telefone, endereço ou carteirinha).
 */
export function buildPeiAiPrompts(params: {
    protocolName: string
    specialty: string
    ageMonths: number | null
    milestones: GoalCandidateItem[]
}): { systemPrompt: string; userPrompt: string } {
    const systemPrompt = [
        'Você é um assistente técnico de apoio à formulação de Plano Educacional e Terapêutico Individualizado (PEI/PTI) em clínicas multidisciplinares brasileiras (ABA, Modelo Denver ESDM, Fonoaudiologia, Terapia Ocupacional, Psicologia e Psicopedagogia).',
        'Responda ESTRITAMENTE em JSON válido em português do Brasil, sem markdown, sem blocos de código e sem emojis.',
        'Nunca invente diagnósticos nem dados pessoais. Toda sugestão será revisada e aprovada por um profissional supervisor habilitado.',
        'Estrutura obrigatória do JSON:',
        '{',
        '  "clinicalRationale": "síntese técnica objetiva de até 400 caracteres",',
        '  "goals": [',
        '    {',
        '      "domain": "nome do domínio clínico",',
        '      "sourceMilestoneCode": "código exato do marco de origem",',
        '      "goalTitle": "título operacional mensurável da meta",',
        '      "masteryCriterion": "critério objetivo de domínio (ex.: 80% independente em 3 sessões consecutivas)",',
        '      "teachingStrategy": "estratégia clínica prática (DTT/NET, modelagem, apoio visual, esvanecimento de dicas)",',
        '      "initialPromptLevel": "independente | gestual | verbal | modelacao | fisica_parcial | fisica_total",',
        '      "measurementType": "PERCENTAGE_TRIALS | DURATION_SECONDS",',
        '      "recommendedInitialPhase": "BASELINE | INTERVENTION | MAINTENANCE | GENERALIZATION",',
        '      "familyHomeGuidance": "orientação breve e acolhedora de 5 minutos para rotina familiar"',
        '    }',
        '  ]',
        '}',
    ].join('\n')

    const compactMilestones = params.milestones.map((m) => ({
        code: m.code,
        level: m.level,
        domain: m.domainLabel,
        status: m.scoreValue === 'emerging' ? 'EM_EMERGENCIA (+/-)' : 'NAO_ADQUIRIDO (-)',
        title: m.title,
        criterion: m.criterion || null,
    }))

    const userPrompt = [
        `Protocolo avaliativo: ${params.protocolName}`,
        `Especialidade: ${params.specialty}`,
        `Idade cronológica aproximada (meses): ${params.ageMonths !== null ? params.ageMonths : 'não informada'}`,
        `Quantidade de marcos prioritários selecionados: ${compactMilestones.length}`,
        'Marcos técnicos anônimos (priorize consolidação dos marcos EM_EMERGENCIA e estruturação dos marcos NAO_ADQUIRIDO):',
        JSON.stringify(compactMilestones),
        'Retorne exatamente uma meta operacional para cada sourceMilestoneCode informado, preservando os códigos exatos.',
    ].join('\n')

    return { systemPrompt, userPrompt }
}

/**
 * Normaliza e valida saída de IA com Zod; se qualquer item estiver inválido ou faltando,
 * completa de forma segura com o fallback determinístico para garantir ZERO HTTP 500.
 */
export function parseOrFallbackPeiResponse(
    rawJson: unknown,
    fallback: PeiGenerationResponse
): { response: PeiGenerationResponse; usedSchemaFallback: boolean } {
    const parsed = peiGenerationResponseSchema.safeParse(rawJson)
    if (parsed.success) {
        return { response: parsed.data, usedSchemaFallback: false }
    }
    return { response: fallback, usedSchemaFallback: true }
}
