import { NextResponse } from 'next/server'
import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { z } from 'zod'
import {
    listAllProtocolsForClinic,
    requireClinicalAssessmentAuth,
    resolveProtocolByKey,
} from '@/lib/assessments/server-auth'
import {
    addDaysToIsoDate,
    computeAssessmentSummaries,
    computeReassessmentStatus,
} from '@/lib/assessments/scoring'
import type { AssessmentScoresMap } from '@/lib/assessments/types'

export const dynamic = 'force-dynamic'

const createAssessmentSchema = z.object({
    protocol_key: z.string().trim().min(2),
    assessment_type: z.enum(['baseline', 'reassessment']).optional(),
    assessment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    reassessment_interval_days: z.number().int().min(15).max(730).optional(),
    next_reassessment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    selected_levels: z.array(z.number().int().min(1).max(10)).optional(),
    clone_from_assessment_id: z.string().uuid().optional(),
    clinical_notes: z.string().max(4000).optional(),
})

export const GET = withAxiom(async (request: AxiomRequest, context: { params: Promise<{ id: string }> }) => {
    try {
        const auth = await requireClinicalAssessmentAuth()
        if (!auth.ok) {
            return NextResponse.json({ error: auth.error }, { status: auth.status })
        }

        const { id: patientId } = await context.params

        // Garantir que o paciente pertence estritamente a esta clinica (isolamento multi-tenant)
        const { data: patient } = await auth.ctx.serviceClient
            .from('patients')
            .select('id, full_name, clinic_id')
            .eq('id', patientId)
            .eq('clinic_id', auth.ctx.clinicId)
            .maybeSingle()

        if (!patient) {
            return NextResponse.json({ error: 'Paciente não encontrado nesta clínica.' }, { status: 404 })
        }

        const [protocols, { data: assessments, error }] = await Promise.all([
            listAllProtocolsForClinic(auth.ctx.serviceClient, auth.ctx.clinicId),
            auth.ctx.serviceClient
                .from('patient_clinical_assessments')
                .select('*')
                .eq('clinic_id', auth.ctx.clinicId)
                .eq('patient_id', patientId)
                .order('assessment_date', { ascending: false })
                .order('cycle_number', { ascending: false })
                .order('created_at', { ascending: false }),
        ])

        if (error) throw error

        const rows = Array.isArray(assessments) ? assessments : []

        // Resumo de reavaliacao por protocolo (ultima avaliacao de cada protocolo)
        const latestByProtocol: Record<string, any> = {}
        for (const row of rows) {
            if (!latestByProtocol[row.protocol_key]) {
                latestByProtocol[row.protocol_key] = {
                    assessment_id: row.id,
                    protocol_key: row.protocol_key,
                    protocol_name: row.protocol_name,
                    cycle_number: row.cycle_number,
                    assessment_date: row.assessment_date,
                    next_reassessment_date: row.next_reassessment_date,
                    overall_acquired_pct: Number(row.overall_acquired_pct || 0),
                    overall_emerging_pct: Number(row.overall_emerging_pct || 0),
                    status: row.status,
                    reassessment: computeReassessmentStatus(row.assessment_date, row.next_reassessment_date),
                }
            }
        }

        return NextResponse.json({
            success: true,
            data: {
                protocols,
                assessments: rows,
                reassessment_overview: Object.values(latestByProtocol),
            },
        })
    } catch (err) {
        request.log.error('patients/[id]/assessments:GET', {
            error: err instanceof Error ? err.message : String(err),
        })
        return NextResponse.json({ error: 'Erro ao carregar avaliações do paciente.' }, { status: 500 })
    }
})

export const POST = withAxiom(async (request: AxiomRequest, context: { params: Promise<{ id: string }> }) => {
    try {
        const auth = await requireClinicalAssessmentAuth()
        if (!auth.ok) {
            return NextResponse.json({ error: auth.error }, { status: auth.status })
        }

        const { id: patientId } = await context.params

        const { data: patient } = await auth.ctx.serviceClient
            .from('patients')
            .select('id, clinic_id')
            .eq('id', patientId)
            .eq('clinic_id', auth.ctx.clinicId)
            .maybeSingle()

        if (!patient) {
            return NextResponse.json({ error: 'Paciente não encontrado nesta clínica.' }, { status: 404 })
        }

        let body: unknown
        try {
            body = await request.json()
        } catch {
            return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 })
        }

        const parsed = createAssessmentSchema.safeParse(body)
        if (!parsed.success) {
            return NextResponse.json(
                { error: parsed.error.issues[0]?.message || 'Dados inválidos para avaliação.' },
                { status: 400 }
            )
        }

        const protocol = await resolveProtocolByKey(
            auth.ctx.serviceClient,
            auth.ctx.clinicId,
            parsed.data.protocol_key
        )
        if (!protocol) {
            return NextResponse.json({ error: 'Protocolo de avaliação não encontrado.' }, { status: 404 })
        }

        // Verificar ciclo anterior para este protocolo e paciente
        const { data: existingList } = await auth.ctx.serviceClient
            .from('patient_clinical_assessments')
            .select('id, cycle_number, scores, selected_levels')
            .eq('clinic_id', auth.ctx.clinicId)
            .eq('patient_id', patientId)
            .eq('protocol_key', protocol.key)
            .order('cycle_number', { ascending: false })
            .limit(5)

        const previousMaxCycle =
            Array.isArray(existingList) && existingList.length > 0
                ? Number(existingList[0].cycle_number || 0)
                : 0
        const nextCycle = previousMaxCycle + 1
        const assessmentType = parsed.data.assessment_type || (nextCycle === 1 ? 'baseline' : 'reassessment')

        let initialScores: AssessmentScoresMap = {}
        let selectedLevels =
            parsed.data.selected_levels && parsed.data.selected_levels.length > 0
                ? parsed.data.selected_levels
                : protocol.levels.map((l) => l.level)

        if (parsed.data.clone_from_assessment_id) {
            const { data: sourceRow } = await auth.ctx.serviceClient
                .from('patient_clinical_assessments')
                .select('scores, selected_levels')
                .eq('id', parsed.data.clone_from_assessment_id)
                .eq('clinic_id', auth.ctx.clinicId)
                .eq('patient_id', patientId)
                .maybeSingle()

            if (sourceRow) {
                if (sourceRow.scores && typeof sourceRow.scores === 'object') {
                    initialScores = sourceRow.scores
                }
                if (
                    (!parsed.data.selected_levels || parsed.data.selected_levels.length === 0) &&
                    Array.isArray(sourceRow.selected_levels) &&
                    sourceRow.selected_levels.length > 0
                ) {
                    selectedLevels = sourceRow.selected_levels
                }
            }
        }

        const assessmentDate = parsed.data.assessment_date || new Date().toISOString().split('T')[0]
        const intervalDays = parsed.data.reassessment_interval_days || protocol.defaultReassessmentDays || 90
        const nextReassessmentDate =
            parsed.data.next_reassessment_date !== undefined
                ? parsed.data.next_reassessment_date
                : addDaysToIsoDate(assessmentDate, intervalDays)

        const computed = computeAssessmentSummaries(protocol, initialScores, selectedLevels)

        const { data: inserted, error } = await auth.ctx.serviceClient
            .from('patient_clinical_assessments')
            .insert({
                clinic_id: auth.ctx.clinicId,
                patient_id: patientId,
                protocol_key: protocol.key,
                protocol_name: protocol.name,
                specialty: protocol.specialty,
                assessment_type: assessmentType,
                cycle_number: nextCycle,
                assessment_date: assessmentDate,
                reassessment_interval_days: intervalDays,
                next_reassessment_date: nextReassessmentDate,
                selected_levels: selectedLevels,
                evaluator_id: auth.ctx.userId,
                evaluator_name: auth.ctx.userName,
                evaluator_council: auth.ctx.councilLabel,
                status: 'draft',
                scores: initialScores,
                domain_summary: computed.domainSummary,
                overall_acquired_pct: computed.overallAcquiredPct,
                overall_emerging_pct: computed.overallEmergingPct,
                clinical_notes: parsed.data.clinical_notes || null,
            })
            .select('*')
            .single()

        if (error) throw error

        return NextResponse.json({ success: true, data: inserted }, { status: 201 })
    } catch (err) {
        request.log.error('patients/[id]/assessments:POST', {
            error: err instanceof Error ? err.message : String(err),
        })
        return NextResponse.json({ error: 'Erro ao criar avaliação clínica.' }, { status: 500 })
    }
})
