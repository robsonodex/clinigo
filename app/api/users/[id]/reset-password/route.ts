import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { type NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'

/**
 * POST /api/users/[id]/reset-password
 * Permite que um CLINIC_ADMIN ou SUPER_ADMIN force a redefinição de senha
 * de um usuário da mesma clínica.
 */
export const POST = withAxiom(async (request: AxiomRequest, context: { params: Promise<{ id: string }> }) => {
    try {
        const { id: targetUserId } = await context.params
        const body = await request.json()
        const { password } = body

        if (!password || typeof password !== 'string' || password.length < 8) {
            return NextResponse.json(
                { error: 'A senha deve ter no mínimo 8 caracteres' },
                { status: 400 }
            )
        }

        // Verify caller is authenticated via Supabase session (nunca confiar apenas em x-user-role)
        const supabase = await createClient()
        const { data: { user: currentUser }, error: authError } = await supabase.auth.getUser()

        if (!currentUser || authError) {
            return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
        }

        const adminClient = createServiceRoleClient()

        const { data: callerProfile } = await adminClient
            .from('users')
            .select('role, clinic_id')
            .eq('id', currentUser.id)
            .single()

        const userRole = callerProfile?.role
        if (userRole !== 'SUPER_ADMIN' && userRole !== 'CLINIC_ADMIN') {
            return NextResponse.json(
                { error: 'Acesso negado. Apenas administradores podem redefinir senhas.' },
                { status: 403 }
            )
        }

        // Clinic isolation & role hierarchy
        if (userRole === 'CLINIC_ADMIN') {
            const { data: targetProfile } = await adminClient
                .from('users')
                .select('clinic_id, role')
                .eq('id', targetUserId)
                .single()

            if (!callerProfile.clinic_id || !targetProfile) {
                return NextResponse.json(
                    { error: 'Usuário não encontrado' },
                    { status: 404 }
                )
            }

            if (targetProfile.role === 'SUPER_ADMIN' || callerProfile.clinic_id !== targetProfile.clinic_id) {
                return NextResponse.json(
                    { error: 'Usuário não pertence à sua clínica' },
                    { status: 403 }
                )
            }
        }

        // Force password update via Supabase Admin Auth
        const { error: updateError } = await adminClient.auth.admin.updateUserById(
            targetUserId,
            { password }
        )

        if (updateError) {
            console.error('[reset-password] Supabase auth error:', updateError)
            return NextResponse.json(
                { error: updateError.message || 'Erro ao redefinir senha' },
                { status: 500 }
            )
        }

        return NextResponse.json({ success: true })
    } catch (error: any) {
        request.log.error('users/[id]/reset-password', { error: error instanceof Error ? error.message : String(error) })
        console.error('[reset-password] Unexpected error:', error)
        return NextResponse.json(
            { error: error.message || 'Erro interno do servidor' },
            { status: 500 }
        )
    }
})
