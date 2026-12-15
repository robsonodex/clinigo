export type AssessmentScoreValue = 'acquired' | 'emerging' | 'not_acquired' | 'na'

export type AssessmentSpecialty =
    | 'denver_esdm'
    | 'aba_operantes'
    | 'autonomia_avds'
    | 'desenvolvimento_infantil'
    | 'fonoaudiologia'
    | 'psicologia'
    | 'psicopedagogia'
    | 'custom'

export interface AssessmentLevel {
    level: number
    label: string
    ageRange?: string
}

export interface AssessmentDomain {
    id: string
    label: string
    shortLabel: string
}

export interface AssessmentItem {
    code: string
    level: number
    domainId: string
    title: string
    criterion?: string
}

export interface ClinicalAssessmentProtocol {
    key: string
    id?: string
    name: string
    shortName: string
    specialty: AssessmentSpecialty | string
    description: string
    isNative: boolean
    defaultReassessmentDays: number
    levels: AssessmentLevel[]
    domains: AssessmentDomain[]
    items: AssessmentItem[]
}

export interface AssessmentItemScore {
    value: AssessmentScoreValue
    note?: string
}

export type AssessmentScoresMap = Record<string, AssessmentItemScore>

export interface DomainSummaryRow {
    domainId: string
    domainLabel: string
    shortLabel: string
    totalItems: number
    evaluatedItems: number
    acquiredCount: number
    emergingCount: number
    notAcquiredCount: number
    naCount: number
    acquiredPct: number
    emergingPct: number
    notAcquiredPct: number
    progressIndexPct: number
}

export interface LevelSummaryRow {
    level: number
    label: string
    ageRange?: string
    totalItems: number
    evaluatedItems: number
    acquiredCount: number
    emergingCount: number
    notAcquiredCount: number
    acquiredPct: number
    emergingPct: number
}

export interface DomainComparisonPoint {
    domainId: string
    domainLabel: string
    shortLabel: string
    baselineAcquiredPct: number
    currentAcquiredPct: number
    baselineProgressPct: number
    currentProgressPct: number
    deltaAcquiredPct: number
}

export type ReassessmentStatusKind = 'em_dia' | 'vence_em_breve' | 'atrasada' | 'sem_data'

export interface ReassessmentStatusInfo {
    status: ReassessmentStatusKind
    daysSinceLast: number
    daysUntilNext: number | null
    label: string
}

export interface GoalCandidateItem {
    code: string
    level: number
    domainId: string
    domainLabel: string
    title: string
    criterion?: string
    scoreValue: 'emerging' | 'not_acquired'
    priorityLabel: string
}

export interface PatientClinicalAssessmentRecord {
    id: string
    clinic_id: string
    patient_id: string
    protocol_key: string
    protocol_name: string
    specialty: string
    assessment_type: 'baseline' | 'reassessment'
    cycle_number: number
    assessment_date: string
    reassessment_interval_days: number
    next_reassessment_date: string | null
    selected_levels: number[]
    evaluator_id: string | null
    evaluator_name: string | null
    evaluator_council: string | null
    status: 'draft' | 'completed'
    scores: AssessmentScoresMap
    domain_summary: DomainSummaryRow[]
    overall_acquired_pct: number
    overall_emerging_pct: number
    clinical_notes: string | null
    promoted_goals_count: number
    created_at: string
    updated_at: string
}
