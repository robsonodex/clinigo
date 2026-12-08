import { NextResponse } from 'next/server'
import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { requireClinicalAssessmentAuth } from '@/lib/assessments/server-auth'

export const dynamic = 'force-dynamic'

export const DELETE = withAxiom(async (request: AxiomRequest, context: { params: Promise<{ id: string }> }) => {
    try {
        const auth = await requireClinicalAssessmentAuth()
        if (!auth.ok) {
            return NextResponse.json({ error: auth.error }, { status: auth.status })
        }

        const { id } = await context.params
        if (!id) {
            return NextResponse.json({ error: 'ID do protocolo é obrigatório.' }, { status: 400 })
        }

        const { error } = await auth.ctx.serviceClient
            .from('clinical_assessment_protocols')
            .update({ is_active: false, updated_at: new Date().toISOString() })
            .eq('id', id)
            .eq('clinic_id', auth.ctx.clinicId)

        if (error) throw error

        return NextResponse.json({ success: true })
    } catch (err) {
        request.log.error('clinical-assessments/protocols/[id]:DELETE', {
            error: err instanceof Error ? err.message : String(err),
        })
        return NextResponse.json({ error: 'Erro ao arquivar protocolo personalizado.' }, { status: 500 })
    }
})
