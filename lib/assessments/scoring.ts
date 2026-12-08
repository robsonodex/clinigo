import type {
    AssessmentDomain,
    AssessmentItem,
    AssessmentLevel,
    AssessmentScoresMap,
    ClinicalAssessmentProtocol,
    DomainComparisonPoint,
    DomainSummaryRow,
    GoalCandidateItem,
    LevelSummaryRow,
    ReassessmentStatusInfo,
} from './types'

function round1(value: number): number {
    return Math.round(value * 10) / 10
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
    const clean = String(isoDate || '').split('T')[0]
    const parts = clean.split('-').map(Number)
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
        const fallback = new Date()
        fallback.setUTCDate(fallback.getUTCDate() + days)
        return fallback.toISOString().split('T')[0]
    }
    const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
    dt.setUTCDate(dt.getUTCDate() + days)
    return dt.toISOString().split('T')[0]
}

export function computeAssessmentSummaries(
    protocol: Pick<ClinicalAssessmentProtocol, 'levels' | 'domains' | 'items'>,
    scores: AssessmentScoresMap,
    selectedLevels?: number[]
): {
    domainSummary: DomainSummaryRow[]
    levelSummary: LevelSummaryRow[]
    overallAcquiredPct: number
    overallEmergingPct: number
    overallNotAcquiredPct: number
    evaluatedItems: number
    totalItems: number
} {
    const allowedLevels =
        Array.isArray(selectedLevels) && selectedLevels.length > 0
            ? new Set(selectedLevels.map(Number))
            : new Set(protocol.levels.map((l) => l.level))

    const activeItems = protocol.items.filter((item) => allowedLevels.has(item.level))

    let totalAcquired = 0
    let totalEmerging = 0
    let totalNotAcquired = 0
    let totalEvaluated = 0

    const domainSummary: DomainSummaryRow[] = protocol.domains.map((domain) => {
        const domainItems = activeItems.filter((item) => item.domainId === domain.id)
        let acquired = 0
        let emerging = 0
        let notAcquired = 0
        let na = 0

        for (const item of domainItems) {
            const entry = scores?.[item.code]
            const val = entry?.value
            if (val === 'acquired') acquired++
            else if (val === 'emerging') emerging++
            else if (val === 'not_acquired') notAcquired++
            else if (val === 'na') na++
        }

        const evaluated = acquired + emerging + notAcquired
        totalAcquired += acquired
        totalEmerging += emerging
        totalNotAcquired += notAcquired
        totalEvaluated += evaluated

        return {
            domainId: domain.id,
            domainLabel: domain.label,
            shortLabel: domain.shortLabel,
            totalItems: domainItems.length,
            evaluatedItems: evaluated,
            acquiredCount: acquired,
            emergingCount: emerging,
            notAcquiredCount: notAcquired,
            naCount: na,
            acquiredPct: evaluated > 0 ? round1((acquired / evaluated) * 100) : 0,
            emergingPct: evaluated > 0 ? round1((emerging / evaluated) * 100) : 0,
            notAcquiredPct: evaluated > 0 ? round1((notAcquired / evaluated) * 100) : 0,
            progressIndexPct: evaluated > 0 ? round1(((acquired + emerging * 0.5) / evaluated) * 100) : 0,
        }
    })

    const levelSummary: LevelSummaryRow[] = protocol.levels
        .filter((lvl) => allowedLevels.has(lvl.level))
        .map((lvl) => {
            const lvlItems = activeItems.filter((item) => item.level === lvl.level)
            let acquired = 0
            let emerging = 0
            let notAcquired = 0

            for (const item of lvlItems) {
                const val = scores?.[item.code]?.value
                if (val === 'acquired') acquired++
                else if (val === 'emerging') emerging++
                else if (val === 'not_acquired') notAcquired++
            }

            const evaluated = acquired + emerging + notAcquired

            return {
                level: lvl.level,
                label: lvl.label,
                ageRange: lvl.ageRange,
                totalItems: lvlItems.length,
                evaluatedItems: evaluated,
                acquiredCount: acquired,
                emergingCount: emerging,
                notAcquiredCount: notAcquired,
                acquiredPct: evaluated > 0 ? round1((acquired / evaluated) * 100) : 0,
                emergingPct: evaluated > 0 ? round1((emerging / evaluated) * 100) : 0,
            }
        })

    return {
        domainSummary,
        levelSummary,
        overallAcquiredPct: totalEvaluated > 0 ? round1((totalAcquired / totalEvaluated) * 100) : 0,
        overallEmergingPct: totalEvaluated > 0 ? round1((totalEmerging / totalEvaluated) * 100) : 0,
        overallNotAcquiredPct: totalEvaluated > 0 ? round1((totalNotAcquired / totalEvaluated) * 100) : 0,
        evaluatedItems: totalEvaluated,
        totalItems: activeItems.length,
    }
}

export function computeDomainComparison(
    baselineSummary: DomainSummaryRow[],
    currentSummary: DomainSummaryRow[]
): DomainComparisonPoint[] {
    const baselineMap = new Map(baselineSummary.map((row) => [row.domainId, row]))

    return currentSummary.map((current) => {
        const base = baselineMap.get(current.domainId)
        const baseAcquired = base ? base.acquiredPct : 0
        const baseProgress = base ? base.progressIndexPct : 0
        return {
            domainId: current.domainId,
            domainLabel: current.domainLabel,
            shortLabel: current.shortLabel,
            baselineAcquiredPct: baseAcquired,
            currentAcquiredPct: current.acquiredPct,
            baselineProgressPct: baseProgress,
            currentProgressPct: current.progressIndexPct,
            deltaAcquiredPct: round1(current.acquiredPct - baseAcquired),
        }
    })
}

export function computeReassessmentStatus(
    lastAssessmentDate: string,
    nextReassessmentDate: string | null | undefined,
    referenceDate: Date = new Date()
): ReassessmentStatusInfo {
    const todayUtc = Date.UTC(
        referenceDate.getUTCFullYear(),
        referenceDate.getUTCMonth(),
        referenceDate.getUTCDate()
    )

    const parseDateUtc = (iso: string): number | null => {
        const clean = String(iso || '').split('T')[0]
        const [y, m, d] = clean.split('-').map(Number)
        if (!y || !m || !d) return null
        return Date.UTC(y, m - 1, d)
    }

    const lastUtc = parseDateUtc(lastAssessmentDate)
    const daysSinceLast =
        lastUtc !== null ? Math.max(0, Math.floor((todayUtc - lastUtc) / (24 * 60 * 60 * 1000))) : 0

    if (!nextReassessmentDate) {
        return {
            status: 'sem_data',
            daysSinceLast,
            daysUntilNext: null,
            label: `Última há ${daysSinceLast} dia(s) · sem data agendada`,
        }
    }

    const nextUtc = parseDateUtc(nextReassessmentDate)
    if (nextUtc === null) {
        return {
            status: 'sem_data',
            daysSinceLast,
            daysUntilNext: null,
            label: `Última há ${daysSinceLast} dia(s)`,
        }
    }

    const daysUntilNext = Math.floor((nextUtc - todayUtc) / (24 * 60 * 60 * 1000))

    if (daysUntilNext < 0) {
        const overdueDays = Math.abs(daysUntilNext)
        return {
            status: 'atrasada',
            daysSinceLast,
            daysUntilNext,
            label: `Reavaliação atrasada há ${overdueDays} dia(s)`,
        }
    }

    if (daysUntilNext <= 15) {
        return {
            status: 'vence_em_breve',
            daysSinceLast,
            daysUntilNext,
            label:
                daysUntilNext === 0
                    ? 'Reavaliação vence hoje'
                    : `Reavaliação em ${daysUntilNext} dia(s)`,
        }
    }

    return {
        status: 'em_dia',
        daysSinceLast,
        daysUntilNext,
        label: `Em dia · próxima em ${daysUntilNext} dia(s)`,
    }
}

export function extractGoalCandidates(
    protocol: Pick<ClinicalAssessmentProtocol, 'domains' | 'items'>,
    scores: AssessmentScoresMap,
    selectedLevels?: number[]
): GoalCandidateItem[] {
    const allowedLevels =
        Array.isArray(selectedLevels) && selectedLevels.length > 0
            ? new Set(selectedLevels.map(Number))
            : null

    const domainMap = new Map(protocol.domains.map((d) => [d.id, d.label]))
    const candidates: GoalCandidateItem[] = []

    for (const item of protocol.items) {
        if (allowedLevels && !allowedLevels.has(item.level)) continue
        const scoreVal = scores?.[item.code]?.value
        if (scoreVal === 'emerging' || scoreVal === 'not_acquired') {
            candidates.push({
                code: item.code,
                level: item.level,
                domainId: item.domainId,
                domainLabel: domainMap.get(item.domainId) || item.domainId,
                title: item.title,
                criterion: item.criterion,
                scoreValue: scoreVal,
                priorityLabel: scoreVal === 'emerging' ? 'Alta (Em Emergência +/-)' : 'Sequencial (Não Adquirido -)',
            })
        }
    }

    // Prioridade ESDM: primeiro habilidades em emergencia (+/-), depois nao adquiridas (-), ordenadas do menor nivel para o maior
    candidates.sort((a, b) => {
        if (a.scoreValue !== b.scoreValue) {
            return a.scoreValue === 'emerging' ? -1 : 1
        }
        if (a.level !== b.level) return a.level - b.level
        return a.code.localeCompare(b.code)
    })

    return candidates
}

function slugifyId(text: string): string {
    return text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 32) || 'dominio'
}

export function parseCustomProtocolCsv(csvText: string): {
    levels: AssessmentLevel[]
    domains: AssessmentDomain[]
    items: AssessmentItem[]
    errors: string[]
} {
    const errors: string[] = []
    const cleaned = String(csvText || '').replace(/^\uFEFF/, '').trim()

    if (!cleaned) {
        return { levels: [], domains: [], items: [], errors: ['Cole ou selecione um arquivo CSV com ao menos 1 item.'] }
    }

    const lines = cleaned.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
    if (lines.length === 0) {
        return { levels: [], domains: [], items: [], errors: ['Nenhuma linha valida encontrada no CSV.'] }
    }

    // Detectar delimitador (; comum em Excel pt-BR, ou ,)
    const firstLine = lines[0]
    const delimiter = (firstLine.match(/;/g) || []).length >= (firstLine.match(/,/g) || []).length ? ';' : ','

    const splitRow = (row: string): string[] => {
        const result: string[] = []
        let current = ''
        let inQuotes = false
        for (let i = 0; i < row.length; i++) {
            const ch = row[i]
            if (ch === '"') {
                if (inQuotes && row[i + 1] === '"') {
                    current += '"'
                    i++
                } else {
                    inQuotes = !inQuotes
                }
            } else if (ch === delimiter && !inQuotes) {
                result.push(current.trim())
                current = ''
            } else {
                current += ch
            }
        }
        result.push(current.trim())
        return result
    }

    const firstCols = splitRow(firstLine).map((c) => c.toLowerCase())
    const hasHeader =
        firstCols.some((c) => c.includes('dominio') || c.includes('domínio') || c.includes('descricao') || c.includes('descrição') || c.includes('nivel') || c.includes('nível'))

    const dataLines = hasHeader ? lines.slice(1) : lines
    const levelMap = new Map<number, AssessmentLevel>()
    const domainMap = new Map<string, AssessmentDomain>()
    const usedCodes = new Set<string>()
    const items: AssessmentItem[] = []

    dataLines.forEach((rawLine, idx) => {
        const lineNum = hasHeader ? idx + 2 : idx + 1
        const cols = splitRow(rawLine)
        if (cols.length < 2) {
            errors.push(`Linha ${lineNum}: formato incompleto (esperado: nivel;dominio;codigo;descricao).`)
            return
        }

        let levelNum = 1
        let domainLabel = ''
        let code = ''
        let title = ''
        let criterion: string | undefined

        if (cols.length >= 4) {
            const parsedLevel = parseInt(cols[0].replace(/\D/g, ''), 10)
            levelNum = Number.isFinite(parsedLevel) && parsedLevel >= 1 && parsedLevel <= 10 ? parsedLevel : 1
            domainLabel = cols[1]
            code = cols[2]
            title = cols[3]
            criterion = cols[4] || undefined
        } else if (cols.length === 3) {
            const parsedLevel = parseInt(cols[0].replace(/\D/g, ''), 10)
            if (Number.isFinite(parsedLevel) && parsedLevel >= 1 && parsedLevel <= 10) {
                levelNum = parsedLevel
                domainLabel = cols[1]
                title = cols[2]
            } else {
                domainLabel = cols[0]
                code = cols[1]
                title = cols[2]
            }
        } else {
            domainLabel = cols[0]
            title = cols[1]
        }

        domainLabel = domainLabel.trim()
        title = title.trim()

        if (!domainLabel || !title) {
            errors.push(`Linha ${lineNum}: dominio e descricao sao obrigatorios.`)
            return
        }

        const domainId = slugifyId(domainLabel)
        if (!domainMap.has(domainId)) {
            const shortLabel = domainLabel.length > 16 ? `${domainLabel.slice(0, 15).trim()}.` : domainLabel
            domainMap.set(domainId, { id: domainId, label: domainLabel, shortLabel })
        }

        if (!levelMap.has(levelNum)) {
            levelMap.set(levelNum, { level: levelNum, label: `Nível ${levelNum}` })
        }

        let finalCode = (code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')
        if (!finalCode || usedCodes.has(finalCode)) {
            const prefix = domainId.slice(0, 3).toUpperCase()
            let seq = items.length + 1
            finalCode = `N${levelNum}-${prefix}${String(seq).padStart(2, '0')}`
            while (usedCodes.has(finalCode)) {
                seq++
                finalCode = `N${levelNum}-${prefix}${String(seq).padStart(2, '0')}`
            }
        }
        usedCodes.add(finalCode)

        items.push({
            code: finalCode,
            level: levelNum,
            domainId,
            title,
            criterion,
        })
    })

    const levels = Array.from(levelMap.values()).sort((a, b) => a.level - b.level)
    const domains = Array.from(domainMap.values())

    if (items.length === 0 && errors.length === 0) {
        errors.push('Nenhum item valido foi importado.')
    }

    return { levels, domains, items, errors }
}
