import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
/**
 * GET /api/permissions/current
 * Returns all effective feature permissions (defaults + custom overrides) for the current clinic
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getClinicPermissions } from '@/lib/services/permissions-service'

export const GET = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()
        const {
            data: { user },
        } = await supabase.auth.getUser()

        if (!user) {
            return NextResponse.json(
                { error: 'Não autenticado' },
                { status: 401 }
            )
        }

        // Consultar perfil real no banco antes de aceitar qualquer contexto de impersonação
        const { data: userData } = await supabase
            .from('users')
            .select('clinic_id, role')
            .eq('id', user.id)
            .single()

        const cookieStore = request.cookies
        const isImpersonating = cookieStore.get('impersonation_active')?.value === 'true'
        const impersonationClinicId = cookieStore.get('impersonation_clinic_id')?.value

        let targetClinicId: string | null = userData?.clinic_id || null

        if (userData?.role === 'SUPER_ADMIN') {
            if (isImpersonating && impersonationClinicId) {
                targetClinicId = impersonationClinicId
            } else if (request.headers.get('x-clinic-id')) {
                targetClinicId = request.headers.get('x-clinic-id')
            }
        }

        if (!targetClinicId) {
            return NextResponse.json(
                { permissions: {}, clinicId: null },
                { status: 200 }
            )
        }

        const permissions = await getClinicPermissions(targetClinicId)

        return NextResponse.json({
            success: true,
            clinicId: targetClinicId,
            permissions,
        }, {
            headers: {
                'Cache-Control': 'private, max-age=300, stale-while-revalidate=600',
            },
        })
    } catch (error: any) {
        request.log.error('permissions/current', { error: error instanceof Error ? error.message : String(error) })
        console.error('[PermissionsCurrent] Erro ao carregar permissões:', error)
        return NextResponse.json(
            { error: error?.message || 'Erro interno ao consultar permissões' },
            { status: 500 }
        )
    }
})
