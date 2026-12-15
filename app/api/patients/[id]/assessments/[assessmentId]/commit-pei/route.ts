import { NextResponse } from 'next/server'
import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { z } from 'zod'
import { requirePeiClinicalAuth } from '@/lib/assessments/pei-auth'
import { peiGoalSuggestionSchema } from '@/lib/assessments/pei-generator'
import { getInterventionPhaseMeta, getPromptLevelMeta } from '@/lib/session-plans/learning-curve'

export const dynamic = 'force-dynamic'

const commitPeiSchema = z.object({
    planId: z.string().uuid().nullable().optional(),
    createNewPlanTitle: z.string().trim().min(3).max(160).optional(),
    goals: z
        .array(peiGoalSuggestionSchema)
        .min(1, 'Selecione ao menos 1 meta revisada para incorporar ao PEI.')
        .max(20),
})

function normalizeTitleForDedup(value: string): string {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim()
}

export const POST = withAxiom(
    async (
        request: AxiomRequest,
        context: { params: Promise<{ id: string; assessmentId: string }> }
    ) => {
        try {
            const { id: patientId, assessmentId } = await context.params

            const auth = await requirePeiClinicalAuth(patientId)
            if (auth.ok === false) {
                return NextResponse.json({ error: auth.error }, { status: auth.status })
            }

            let body: unknown
            try {
                body = await request.json()
            } catch {
                return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 })
            }

            const parsed = commitPeiSchema.safeParse(body)
            if (!parsed.success) {
                return NextResponse.json(
                    {
                        error:
                            parsed.error.issues[0]?.message ||
                            'Dados inválidos para gravação de metas no PEI.',
                    },
                    { status: 400 }
                )
            }

            const { data: assessment } = await auth.ctx.serviceClient
                .from('patient_clinical_assessments')
                .select('*')
                .eq('id', assessmentId)
                .eq('patient_id', patientId)
                .eq('clinic_id', auth.ctx.clinicId)
                .maybeSingle()

            if (!assessment) {
                return NextResponse.json(
                    { error: 'Avaliação clínica não encontrada nesta clínica.' },
                    { status: 404 }
                )
            }

            // 1. Resolver plano terapêutico alvo (existente da clínica/paciente ou criar novo PEI automaticamente)
            let targetPlan: { id: string; title: string } | null = null

            if (parsed.data.planId) {
                const { data: foundPlan } = await auth.ctx.serviceClient
                    .from('therapeutic_plans')
                    .select('id, title')
                    .eq('id', parsed.data.planId)
                    .eq('clinic_id', auth.ctx.clinicId)
                    .eq('patient_id', patientId)
                    .maybeSingle()

                if (!foundPlan) {
                    return NextResponse.json(
                        { error: 'Plano Terapêutico selecionado não pertence a este paciente.' },
                        { status: 404 }
                    )
                }
                targetPlan = foundPlan
            } else {
                // Criar novo PEI automaticamente
                let doctorId: string | null = auth.ctx.doctorId
                if (!doctorId) {
                    const { data: ownDoctor } = await auth.ctx.serviceClient
                        .from('doctors')
                        .select('id')
                        .eq('clinic_id', auth.ctx.clinicId)
                        .eq('user_id', auth.ctx.userId)
                        .maybeSingle()

                    if (ownDoctor?.id) {
                        doctorId = ownDoctor.id
                    } else {
                        const { data: firstDoctor } = await auth.ctx.serviceClient
                            .from('doctors')
                            .select('id')
                            .eq('clinic_id', auth.ctx.clinicId)
                            .order('created_at', { ascending: true })
                            .limit(1)
                            .maybeSingle()
                        doctorId = firstDoctor?.id || null
                    }
                }

                if (!doctorId) {
                    return NextResponse.json(
                        {
                            error: 'Cadastre ao menos um profissional em Profissionais antes de criar um Plano Terapêutico automático.',
                        },
                        { status: 400 }
                    )
                }

                const newTitle =
                    parsed.data.createNewPlanTitle ||
                    `PEI · ${assessment.protocol_name} (Ciclo ${assessment.cycle_number})`

                const { data: createdPlan, error: planErr } = await auth.ctx.serviceClient
                    .from('therapeutic_plans')
                    .insert({
                        clinic_id: auth.ctx.clinicId,
                        patient_id: patientId,
                        doctor_id: doctorId,
                        title: newTitle,
                        methodology: assessment.protocol_name,
                        start_date:
                            assessment.assessment_date || new Date().toISOString().split('T')[0],
                        review_date: assessment.next_reassessment_date || null,
                        status: 'active',
                        notes: `PEI estruturado a partir da avaliação ${assessment.protocol_name} (Ciclo ${assessment.cycle_number}) com revisão e aprovação clínica.`,
                    })
                    .select('id, title')
                    .single()

                if (planErr) throw planErr
                targetPlan = createdPlan
            }

            if (!targetPlan) {
                return NextResponse.json(
                    { error: 'Não foi possível localizar ou criar o Plano Terapêutico.' },
                    { status: 500 }
                )
            }

            // 2. Deduplicação idempotente de metas já existentes no plano
            const { data: existingGoals } = await auth.ctx.serviceClient
                .from('therapeutic_plan_goals')
                .select('id, title')
                .eq('plan_id', targetPlan.id)

            const existingTitles = new Set<string>()
            const existingCodes = new Set<string>()
            for (const g of Array.isArray(existingGoals) ? existingGoals : []) {
                const rawTitle = String(g.title || '').trim()
                if (rawTitle) {
                    existingTitles.add(normalizeTitleForDedup(rawTitle))
                    const codeMatch = rawTitle.match(/^\[([A-Z0-9_-]+)\]/i)
                    if (codeMatch) existingCodes.add(codeMatch[1].toUpperCase())
                }
            }

            const rowsBase: Array<Record<string, unknown>> = []
            const rowsWithMetadata: Array<Record<string, unknown>> = []

            for (const goal of parsed.data.goals) {
                const fullTitle = `[${goal.sourceMilestoneCode}] ${goal.goalTitle}`
                const normTitle = normalizeTitleForDedup(fullTitle)
                const normCode = goal.sourceMilestoneCode.toUpperCase()

                if (existingTitles.has(normTitle) || existingCodes.has(normCode)) {
                    continue
                }
                existingTitles.add(normTitle)
                existingCodes.add(normCode)

                const phaseMeta = getInterventionPhaseMeta(goal.recommendedInitialPhase)
                const promptMeta = getPromptLevelMeta(goal.initialPromptLevel)
                const measurementLabel =
                    goal.measurementType === 'DURATION_SECONDS'
                        ? 'Duração em segundos (Cronômetro)'
                        : 'Percentual de tentativas (DTT/NET)'

                const description = [
                    `Domínio: ${goal.domain}`,
                    `Critério de domínio: ${goal.masteryCriterion}`,
                    `Estratégia de ensino: ${goal.teachingStrategy}`,
                    `Dica inicial: ${promptMeta.label}`,
                    `Medição: ${measurementLabel}`,
                    `Fase inicial recomendada: ${phaseMeta.label} (${phaseMeta.shortCode})`,
                ].join(' · ')

                const notes = [
                    `Origem: ${assessment.protocol_name} · Ciclo ${assessment.cycle_number} (${goal.sourceMilestoneCode})`,
                    `Orientação familiar: ${goal.familyHomeGuidance}`,
                ].join(' | ')

                const baseRow = {
                    plan_id: targetPlan.id,
                    title: fullTitle,
                    description,
                    target_date: assessment.next_reassessment_date || null,
                    progress: goal.recommendedInitialPhase === 'INTERVENTION' ? 25 : 0,
                    status: 'pending',
                    priority: goal.recommendedInitialPhase === 'INTERVENTION' ? 'high' : 'medium',
                    notes,
                }

                rowsBase.push(baseRow)
                rowsWithMetadata.push({
                    ...baseRow,
                    metadata: {
                        source: 'clinigo_ai_pei_generator',
                        assessment_id: assessment.id,
                        protocol_key: assessment.protocol_key,
                        sourceMilestoneCode: goal.sourceMilestoneCode,
                        domain: goal.domain,
                        masteryCriterion: goal.masteryCriterion,
                        teachingStrategy: goal.teachingStrategy,
                        initialPromptLevel: goal.initialPromptLevel,
                        measurementType: goal.measurementType,
                        recommendedInitialPhase: goal.recommendedInitialPhase,
                        familyHomeGuidance: goal.familyHomeGuidance,
                    },
                })
            }

            if (rowsBase.length > 0) {
                let { error: insertErr } = await auth.ctx.serviceClient
                    .from('therapeutic_plan_goals')
                    .insert(rowsWithMetadata)

                // Fallback seguro caso coluna aditiva `metadata` ainda não esteja no cache PostgREST (42703/PGRST204)
                if (
                    insertErr &&
                    (insertErr.code === '42703' ||
                        insertErr.code === 'PGRST204' ||
                        String(insertErr.message || '').includes('metadata'))
                ) {
                    const retry = await auth.ctx.serviceClient
                        .from('therapeutic_plan_goals')
                        .insert(rowsBase)
                    insertErr = retry.error
                }

                if (insertErr) throw insertErr

                await auth.ctx.serviceClient
                    .from('patient_clinical_assessments')
                    .update({
                        promoted_goals_count:
                            Number(assessment.promoted_goals_count || 0) + rowsBase.length,
                        updated_at: new Date().toISOString(),
                    })
                    .eq('id', assessmentId)
                    .eq('clinic_id', auth.ctx.clinicId)
            }

            // 3. Auditoria obrigatória em public.audit_logs com severity minúsculo ('info')
            try {
                await auth.ctx.serviceClient.from('audit_logs').insert({
                    clinic_id: auth.ctx.clinicId,
                    user_id: auth.ctx.userId,
                    action: 'GENERATE_AND_COMMIT_PEI_GOALS',
                    entity_type: 'therapeutic_plan',
                    entity_id: targetPlan.id,
                    severity: 'info',
                    details: {
                        assessment_id: assessment.id,
                        protocol_key: assessment.protocol_key,
                        inserted_count: rowsBase.length,
                        skipped_duplicates: parsed.data.goals.length - rowsBase.length,
                        approved_by_role: auth.ctx.role,
                    },
                })
            } catch {
                // Auditoria best-effort não interrompe retorno após commit bem-sucedido
            }

            return NextResponse.json({
                success: true,
                data: {
                    plan_id: targetPlan.id,
                    plan_title: targetPlan.title,
                    inserted_count: rowsBase.length,
                    skipped_duplicates: parsed.data.goals.length - rowsBase.length,
                    redirect_url: '/dashboard/planos-terapeuticos',
                },
            })
        } catch (err) {
            request.log.error('patients/[id]/assessments/[assessmentId]/commit-pei:POST', {
                error: err instanceof Error ? err.message : String(err),
            })
            return NextResponse.json(
                { error: 'Erro ao gravar metas aprovadas no Plano Terapêutico.' },
                { status: 500 }
            )
        }
    }
)
