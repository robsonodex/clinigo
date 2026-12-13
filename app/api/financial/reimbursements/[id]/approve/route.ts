import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

/**
 * POST /api/financial/reimbursements/[id]/approve
 * Desabilitado: transferência automática via PIX não possui integração bancária ativa.
 */
export const POST = withAxiom(async (request: AxiomRequest, context: { params: Promise<{ id: string }> }) => {
    try {
        await context.params
        const supabase = await createClient()

        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (authError || !user) {
            return NextResponse.json({ success: false, error: 'Não autenticado' }, { status: 401 })
        }

        const { data: profile } = await supabase
            .from('users')
            .select('clinic_id, role')
            .eq('id', user.id)
            .single()

        if (!profile?.clinic_id || !['CLINIC_ADMIN', 'SUPER_ADMIN', 'FINANCIAL'].includes(profile.role)) {
            return NextResponse.json({ success: false, error: 'Sem permissão para aprovar reembolsos' }, { status: 403 })
        }

        return NextResponse.json(
            {
                success: false,
                error: 'Transferência automática de reembolso via PIX não está habilitada neste ambiente. Registre o estorno diretamente nos lançamentos financeiros.',
            },
            { status: 501 }
        )
    } catch (error: any) {
        request.log.error('financial/reimbursements/[id]/approve', {
            error: error instanceof Error ? error.message : String(error),
        })
        return NextResponse.json({ success: false, error: 'Erro interno' }, { status: 500 })
    }
})
