import { NextResponse } from 'next/server'
import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { z } from 'zod'
import {
    requireClinicalAssessmentAuth,
    resolveProtocolByKey,
} from '@/lib/assessments/server-auth'
import { addDaysToIsoDate, computeAssessmentSummaries } from '@/lib/assessments/scoring'
import type { AssessmentScoresMap } from '@/lib/assessments/types'

export const dynamic = 'force-dynamic'

const scoreEntrySchema = z.object({
    value: z.enum(['acquired', 'emerging', 'not_acquired', 'na']),
    note: z.string().max(400).optional(),
})

const updateAssessmentSchema = z.object({
    assessment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    reassessment_interval_days: z.number().int().min(15).max(730).optional(),
    next_reassessment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    selected_levels: z.array(z.number().int().min(1).max(10)).optional(),
    status: z.enum(['draft', 'completed']).optional(),
    scores: z.record(z.string(), scoreEntrySchema).optional(),
    clinical_notes: z.string().max(4000).nullable().optional(),
})

export const PATCH = withAxiom(
    async (request: AxiomRequest, context: { params: Promise<{ id: string; assessmentId: string }> }) => {
        try {
            const auth = await requireClinicalAssessmentAuth()
            if (!auth.ok) {
                return NextResponse.json({ error: auth.error }, { status: auth.status })
            }

            const { id: patientId, assessmentId } = await context.params

            const { data: existing } = await auth.ctx.serviceClient
                .from('patient_clinical_assessments')
                .select('*')
                .eq('id', assessmentId)
                .eq('patient_id', patientId)
                .eq('clinic_id', auth.ctx.clinicId)
                .maybeSingle()

            if (!existing) {
                return NextResponse.json({ error: 'Avaliação não encontrada.' }, { status: 404 })
            }

            let body: unknown
            try {
                body = await request.json()
            } catch {
                return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 })
            }

            const parsed = updateAssessmentSchema.safeParse(body)
            if (!parsed.success) {
                return NextResponse.json(
                    { error: parsed.error.issues[0]?.message || 'Dados inválidos para atualização.' },
                    { status: 400 }
                )
            }

            const nextScores: AssessmentScoresMap =
                parsed.data.scores !== undefined ? (parsed.data.scores as AssessmentScoresMap) : existing.scores || {}
            const nextLevels: number[] =
                parsed.data.selected_levels && parsed.data.selected_levels.length > 0
                    ? parsed.data.selected_levels
                    : existing.selected_levels || [1, 2, 3, 4]
            const nextDate = parsed.data.assessment_date || existing.assessment_date
            const nextInterval = parsed.data.reassessment_interval_days ?? existing.reassessment_interval_days ?? 90

            let nextReassessmentDate = existing.next_reassessment_date
            if (parsed.data.next_reassessment_date !== undefined) {
                nextReassessmentDate = parsed.data.next_reassessment_date
            } else if (
                parsed.data.assessment_date !== undefined ||
                parsed.data.reassessment_interval_days !== undefined
            ) {
                nextReassessmentDate = addDaysToIsoDate(nextDate, nextInterval)
            }

            const protocol = await resolveProtocolByKey(
                auth.ctx.serviceClient,
                auth.ctx.clinicId,
                existing.protocol_key
            )

            let domainSummary = existing.domain_summary || []
            let overallAcquiredPct = Number(existing.overall_acquired_pct || 0)
            let overallEmergingPct = Number(existing.overall_emerging_pct || 0)

            if (protocol) {
                const computed = computeAssessmentSummaries(protocol, nextScores, nextLevels)
                domainSummary = computed.domainSummary
                overallAcquiredPct = computed.overallAcquiredPct
                overallEmergingPct = computed.overallEmergingPct
            }

            const { data: updated, error } = await auth.ctx.serviceClient
                .from('patient_clinical_assessments')
                .update({
                    assessment_date: nextDate,
                    reassessment_interval_days: nextInterval,
                    next_reassessment_date: nextReassessmentDate,
                    selected_levels: nextLevels,
                    status: parsed.data.status || existing.status,
                    scores: nextScores,
                    domain_summary: domainSummary,
                    overall_acquired_pct: overallAcquiredPct,
                    overall_emerging_pct: overallEmergingPct,
                    clinical_notes:
                        parsed.data.clinical_notes !== undefined
                            ? parsed.data.clinical_notes
                            : existing.clinical_notes,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', assessmentId)
                .eq('clinic_id', auth.ctx.clinicId)
                .select('*')
                .single()

            if (error) throw error

            return NextResponse.json({ success: true, data: updated })
        } catch (err) {
            request.log.error('patients/[id]/assessments/[assessmentId]:PATCH', {
                error: err instanceof Error ? err.message : String(err),
            })
            return NextResponse.json({ error: 'Erro ao salvar avaliação.' }, { status: 500 })
        }
    }
)

export const DELETE = withAxiom(
    async (request: AxiomRequest, context: { params: Promise<{ id: string; assessmentId: string }> }) => {
        try {
            const auth = await requireClinicalAssessmentAuth()
            if (!auth.ok) {
                return NextResponse.json({ error: auth.error }, { status: auth.status })
            }

            const { id: patientId, assessmentId } = await context.params

            const { error } = await auth.ctx.serviceClient
                .from('patient_clinical_assessments')
                .delete()
                .eq('id', assessmentId)
                .eq('patient_id', patientId)
                .eq('clinic_id', auth.ctx.clinicId)

            if (error) throw error

            return NextResponse.json({ success: true })
        } catch (err) {
            request.log.error('patients/[id]/assessments/[assessmentId]:DELETE', {
                error: err instanceof Error ? err.message : String(err),
            })
            return NextResponse.json({ error: 'Erro ao excluir avaliação.' }, { status: 500 })
        }
    }
)
