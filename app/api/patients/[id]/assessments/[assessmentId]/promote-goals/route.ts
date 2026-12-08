import { NextResponse } from 'next/server'
import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { z } from 'zod'
import {
    requireClinicalAssessmentAuth,
    resolveProtocolByKey,
} from '@/lib/assessments/server-auth'
import { extractGoalCandidates } from '@/lib/assessments/scoring'

export const dynamic = 'force-dynamic'

const promoteSchema = z.object({
    item_codes: z.array(z.string().min(1)).min(1, 'Selecione ao menos 1 habilidade para promover a meta.').max(40),
})

export const POST = withAxiom(
    async (request: AxiomRequest, context: { params: Promise<{ id: string; assessmentId: string }> }) => {
        try {
            const auth = await requireClinicalAssessmentAuth()
            if (!auth.ok) {
                return NextResponse.json({ error: auth.error }, { status: auth.status })
            }

            const { id: patientId, assessmentId } = await context.params

            let body: unknown
            try {
                body = await request.json()
            } catch {
                return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 })
            }

            const parsed = promoteSchema.safeParse(body)
            if (!parsed.success) {
                return NextResponse.json(
                    { error: parsed.error.issues[0]?.message || 'Selecione habilidades válidas.' },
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
                return NextResponse.json({ error: 'Avaliação não encontrada.' }, { status: 404 })
            }

            const protocol = await resolveProtocolByKey(
                auth.ctx.serviceClient,
                auth.ctx.clinicId,
                assessment.protocol_key
            )
            if (!protocol) {
                return NextResponse.json({ error: 'Protocolo da avaliação não encontrado.' }, { status: 404 })
            }

            const allCandidates = extractGoalCandidates(protocol, assessment.scores || {}, assessment.selected_levels)
            const selectedCodeSet = new Set(parsed.data.item_codes)
            const selectedItems = allCandidates.filter((item) => selectedCodeSet.has(item.code))

            if (selectedItems.length === 0) {
                return NextResponse.json(
                    { error: 'Nenhum dos itens selecionados está marcado como Parcial (+/-) ou Não Adquirido (-).' },
                    { status: 400 }
                )
            }

            // Buscar plano terapeutico ativo existente ou criar um novo plano para o ciclo
            let { data: activePlan } = await auth.ctx.serviceClient
                .from('therapeutic_plans')
                .select('id, title')
                .eq('clinic_id', auth.ctx.clinicId)
                .eq('patient_id', patientId)
                .eq('status', 'active')
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle()

            if (!activePlan) {
                // Localizar doctor_id valido da clinica (coluna NOT NULL em therapeutic_plans)
                let doctorId: string | null = null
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

                if (!doctorId) {
                    return NextResponse.json(
                        {
                            error: 'Cadastre ao menos um profissional em Profissionais antes de criar um Plano Terapêutico automático.',
                        },
                        { status: 400 }
                    )
                }

                const { data: newPlan, error: planErr } = await auth.ctx.serviceClient
                    .from('therapeutic_plans')
                    .insert({
                        clinic_id: auth.ctx.clinicId,
                        patient_id: patientId,
                        doctor_id: doctorId,
                        title: `Plano Terapêutico · ${assessment.protocol_name} (Ciclo ${assessment.cycle_number})`,
                        methodology: assessment.protocol_name,
                        start_date: assessment.assessment_date || new Date().toISOString().split('T')[0],
                        review_date: assessment.next_reassessment_date || null,
                        status: 'active',
                        notes: `Gerado a partir da avaliação ${assessment.protocol_name} (Ciclo ${assessment.cycle_number}).`,
                    })
                    .select('id, title')
                    .single()

                if (planErr) throw planErr
                activePlan = newPlan
            }

            // Evitar duplicar metas ja promovidas anteriormente com mesmo codigo
            const { data: existingGoals } = await auth.ctx.serviceClient
                .from('therapeutic_plan_goals')
                .select('title')
                .eq('plan_id', activePlan.id)

            const existingTitleSet = new Set(
                (Array.isArray(existingGoals) ? existingGoals : []).map((g: any) => String(g.title || '').trim())
            )

            const toInsert = selectedItems
                .map((item) => {
                    const goalTitle = `[${item.code}] ${item.title}`
                    return {
                        plan_id: activePlan.id,
                        title: goalTitle,
                        description: [
                            `Domínio: ${item.domainLabel} (Nível ${item.level})`,
                            item.criterion ? `Critério de domínio: ${item.criterion}` : null,
                        ]
                            .filter(Boolean)
                            .join(' · '),
                        target_date: assessment.next_reassessment_date || null,
                        progress: item.scoreValue === 'emerging' ? 35 : 0,
                        status: 'pending',
                        priority: item.scoreValue === 'emerging' ? 'high' : 'medium',
                        notes: `Origem: ${assessment.protocol_name} · Ciclo ${assessment.cycle_number} (${item.priorityLabel})`,
                    }
                })
                .filter((g) => !existingTitleSet.has(g.title))

            if (toInsert.length > 0) {
                const { error: insertErr } = await auth.ctx.serviceClient
                    .from('therapeutic_plan_goals')
                    .insert(toInsert)
                if (insertErr) throw insertErr

                await auth.ctx.serviceClient
                    .from('patient_clinical_assessments')
                    .update({
                        promoted_goals_count: Number(assessment.promoted_goals_count || 0) + toInsert.length,
                        updated_at: new Date().toISOString(),
                    })
                    .eq('id', assessmentId)
                    .eq('clinic_id', auth.ctx.clinicId)
            }

            return NextResponse.json({
                success: true,
                data: {
                    plan_id: activePlan.id,
                    plan_title: activePlan.title,
                    inserted_count: toInsert.length,
                    skipped_duplicates: selectedItems.length - toInsert.length,
                },
            })
        } catch (err) {
            request.log.error('patients/[id]/assessments/[assessmentId]/promote-goals:POST', {
                error: err instanceof Error ? err.message : String(err),
            })
            return NextResponse.json({ error: 'Erro ao promover metas para o Plano Terapêutico.' }, { status: 500 })
        }
    }
)
