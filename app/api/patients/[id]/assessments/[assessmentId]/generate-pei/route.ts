import { NextResponse } from 'next/server'
import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { requirePeiClinicalAuth } from '@/lib/assessments/pei-auth'
import { resolveProtocolByKey } from '@/lib/assessments/server-auth'
import {
    buildDeterministicPeiFallback,
    buildPeiAiPrompts,
    calculateAgeInMonths,
    parseOrFallbackPeiResponse,
    selectPriorityMilestonesForPei,
} from '@/lib/assessments/pei-generator'
import { extractJsonFromAiText, runClinigoAiTask } from '@/lib/ai/clinigo-ai-engine'

export const dynamic = 'force-dynamic'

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

            const [{ data: patient }, { data: assessment }, { data: activePlans }] =
                await Promise.all([
                    auth.ctx.serviceClient
                        .from('patients')
                        .select('id, date_of_birth, clinic_id')
                        .eq('id', patientId)
                        .eq('clinic_id', auth.ctx.clinicId)
                        .maybeSingle(),
                    auth.ctx.serviceClient
                        .from('patient_clinical_assessments')
                        .select('*')
                        .eq('id', assessmentId)
                        .eq('patient_id', patientId)
                        .eq('clinic_id', auth.ctx.clinicId)
                        .maybeSingle(),
                    auth.ctx.serviceClient
                        .from('therapeutic_plans')
                        .select('id, title, methodology, status, start_date, review_date')
                        .eq('clinic_id', auth.ctx.clinicId)
                        .eq('patient_id', patientId)
                        .eq('status', 'active')
                        .order('created_at', { ascending: false })
                        .limit(10),
                ])

            if (!patient) {
                return NextResponse.json(
                    { error: 'Paciente não encontrado nesta clínica.' },
                    { status: 404 }
                )
            }

            if (!assessment) {
                return NextResponse.json(
                    { error: 'Avaliação clínica não encontrada.' },
                    { status: 404 }
                )
            }

            const protocol = await resolveProtocolByKey(
                auth.ctx.serviceClient,
                auth.ctx.clinicId,
                assessment.protocol_key
            )

            if (!protocol) {
                return NextResponse.json(
                    { error: 'Protocolo da avaliação não encontrado.' },
                    { status: 404 }
                )
            }

            const priorityMilestones = selectPriorityMilestonesForPei(
                protocol,
                assessment.scores || {},
                assessment.selected_levels,
                12
            )

            if (priorityMilestones.length === 0) {
                return NextResponse.json(
                    {
                        error: 'Pontue ao menos um marco como Em Emergência (+/-) ou Não Adquirido (-) na avaliação antes de gerar sugestões de PEI.',
                    },
                    { status: 400 }
                )
            }

            const ageMonths = calculateAgeInMonths(patient.date_of_birth)
            const deterministicFallback = buildDeterministicPeiFallback({
                protocolName: protocol.name,
                ageMonths,
                milestones: priorityMilestones,
            })

            const { systemPrompt, userPrompt } = buildPeiAiPrompts({
                protocolName: protocol.name,
                specialty: protocol.specialty,
                ageMonths,
                milestones: priorityMilestones,
            })

            let finalResponse = deterministicFallback
            let provider = 'local-fallback'
            let model = 'clinigo-deterministic-v1'
            let fromCache = false
            let disclaimer =
                'Sugestão técnica assistida (CliniGo IA) sem envio de dados pessoais identificáveis (Escudo LGPD). A revisão, adaptação e aprovação das metas são exclusivas do profissional supervisor habilitado.'

            try {
                const aiResult = await runClinigoAiTask({
                    clinicId: auth.ctx.clinicId,
                    userId: auth.ctx.userId,
                    patientId,
                    taskKey: `assessment-pei-generator:${assessment.id}:${priorityMilestones.map((m) => m.code).join(',')}`,
                    interactionType: 'CLINICAL_NOTES',
                    tier: 'high',
                    systemPrompt,
                    userPrompt,
                    maxTokens: 2200,
                    temperature: 0.25,
                    expectJson: true,
                    buildLocalFallback: () => JSON.stringify(deterministicFallback),
                })

                const extracted = extractJsonFromAiText(aiResult.text)
                const validated = parseOrFallbackPeiResponse(extracted, deterministicFallback)
                finalResponse = validated.response
                provider = validated.usedSchemaFallback ? 'local-fallback' : aiResult.provider
                model = validated.usedSchemaFallback ? 'clinigo-deterministic-v1' : aiResult.model
                fromCache = aiResult.fromCache
                disclaimer = aiResult.disclaimer || disclaimer
            } catch {
                // Zero HTTP 500: fallback determinístico local assume imediatamente
                finalResponse = deterministicFallback
                provider = 'local-fallback'
                model = 'clinigo-deterministic-v1'
            }

            return NextResponse.json({
                success: true,
                data: {
                    assessmentId: assessment.id,
                    protocolKey: protocol.key,
                    protocolName: protocol.name,
                    cycleNumber: assessment.cycle_number,
                    ageMonths,
                    clinicalRationale: finalResponse.clinicalRationale,
                    goals: finalResponse.goals,
                    activePlans: Array.isArray(activePlans) ? activePlans : [],
                    suggestedNewPlanTitle: `PEI · ${protocol.shortName} (Ciclo ${assessment.cycle_number})`,
                    aiMeta: {
                        provider,
                        model,
                        fromCache,
                        lgpdShielded: true,
                        piiSent: false,
                        disclaimer,
                    },
                },
            })
        } catch (err) {
            request.log.error('patients/[id]/assessments/[assessmentId]/generate-pei:POST', {
                error: err instanceof Error ? err.message : String(err),
            })
            return NextResponse.json(
                { error: 'Não foi possível preparar a sugestão de PEI neste momento.' },
                { status: 500 }
            )
        }
    }
)
