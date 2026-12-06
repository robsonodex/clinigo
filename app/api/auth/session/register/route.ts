import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
/**
 * POST /api/auth/session/register
 * Registra nova sessão única após login bem-sucedido (client-side logins)
 * Invalida todas as sessões anteriores do usuário
 */
import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { registerSingleSession, SESSION_COOKIE_NAME, SESSION_COOKIE_OPTIONS } from '@/lib/services/single-session'
import { cookies } from 'next/headers'

export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()

        const { data: { user } } = await supabase.auth.getUser()
        if (!user) {
            return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
        }

        const deviceInfo = request.headers.get('user-agent') || undefined
        const ipAddress = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || undefined

        const serviceSupabase = createServiceRoleClient()
        const { sessionToken } = await registerSingleSession(
            serviceSupabase as any,
            user.id,
            deviceInfo,
            ipAddress,
            user.email
        )

        // Set session cookie
        const cookieStore = await cookies()
        cookieStore.set(SESSION_COOKIE_NAME, sessionToken, SESSION_COOKIE_OPTIONS)

        console.log('[SESSION REGISTER] Single session registered for:', user.email)

        return NextResponse.json({ success: true })
    } catch (error) {
        request.log.error('auth/session/register', { error: error instanceof Error ? error.message : String(error) })
        console.error('[SESSION REGISTER] Error:', error)
        return NextResponse.json({ error: 'Erro ao registrar sessão' }, { status: 500 })
    }
})
