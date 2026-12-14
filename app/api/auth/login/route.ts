import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
/**
 * POST /api/auth/login
 * Login with email and password
 * Clears old session cookies before new login to prevent stale token errors
 * Single Session: Invalida sessões anteriores ao fazer novo login
 */
import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { handleApiError } from '@/lib/utils/errors'
import { z } from 'zod'
import { registerSingleSession, SESSION_COOKIE_NAME, SESSION_COOKIE_OPTIONS } from '@/lib/services/single-session'
import { loggingFetch } from '@/lib/supabase-fetch'
import { createServiceRoleClient } from '@/lib/supabase/server'
import {
    buildClinicBlockedErrorPayload,
    fetchClinicLockdownById,
    fetchClinicLockdownByUserEmail,
    isClinicEffectivelyBlocked,
    isClinicTerminated,
    isClinicTrialExpired,
} from '@/lib/auth/clinic-lockdown'
import { formatClinicAuditLabel } from '@/lib/utils/clinic-location'

// Super Admin email whitelist (same as middleware.ts)
const SUPER_ADMIN_EMAILS = (
    process.env.SUPER_ADMIN_EMAILS || 'robsonfenriz@gmail.com,contato@clinigo.app'
).split(',').map(e => e.trim().toLowerCase())

const loginSchema = z.object({
    email: z.string().email('Email inválido'),
    password: z.string().min(1, 'Senha é obrigatória'),
})

function buildDatabaseUnavailableResponse() {
    return NextResponse.json(
        {
            success: false,
            error: {
                message: 'Instabilidade temporária na comunicação com o banco de dados. Aguarde alguns instantes e tente novamente.',
                code: 'DATABASE_UNAVAILABLE',
            },
        },
        { status: 503 }
    )
}

function isSupabaseInfraError(err: any): boolean {
    if (!err) return false
    const errMsg = err instanceof Error ? err.message : String(err?.message || '')
    const errStatus = err?.status
    return Boolean(
        err?.name === 'AuthUnknownError' ||
        err?.name === 'AuthRetryableFetchError' ||
        err?.code === 'supabase_gateway_timeout' ||
        errStatus === 0 ||
        (typeof errStatus === 'number' && errStatus >= 500) ||
        errMsg.includes('<!DOCTYPE') ||
        errMsg.includes('Unexpected token') ||
        errMsg.includes('fetch failed') ||
        errMsg.includes('HeadersTimeoutError') ||
        errMsg.includes('Gateway do banco indisponível')
    )
}

function sanitizeLogField(value: string | null | undefined, fallback = 'desconhecido'): string {
    const cleaned = String(value ?? '').replace(/[\r\n"]+/g, ' ').trim()
    return cleaned || fallback
}

function maskEmailForLog(email: string): string {
    const cleaned = sanitizeLogField(email, 'desconhecido')
    const atIndex = cleaned.indexOf('@')
    if (atIndex <= 0) return '***'
    const local = cleaned.slice(0, atIndex)
    const domain = cleaned.slice(atIndex + 1)
    const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2)
    return `${visible}***@${domain}`
}

export const dynamic = 'force-dynamic'

export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        let body: unknown
        try {
            body = await request.json()
        } catch {
            return NextResponse.json(
                {
                    success: false,
                    error: {
                        message: 'Corpo da requisição inválido (JSON esperado)',
                        code: 'INVALID_JSON',
                    },
                },
                { status: 400 }
            )
        }
        const { email, password } = loginSchema.parse(body)
        const normalizedEmail = email.trim().toLowerCase()
        const isSuperAdminPrecheck = SUPER_ADMIN_EMAILS.includes(normalizedEmail)
        const deviceInfo = request.headers.get('user-agent') || undefined
        const ipAddress = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || undefined
        const clientIp = sanitizeLogField((ipAddress || '').split(',')[0])

        // STEP 0: Verificar bloqueio definitivo ou agendado da clínica ANTES do login
        // (garante redirecionamento para /conta-bloqueada mesmo quando auth.users.banned_until estiver ativo)
        if (!isSuperAdminPrecheck) {
            try {
                const serviceSupabase = createServiceRoleClient()
                const preCheck = await fetchClinicLockdownByUserEmail(serviceSupabase, normalizedEmail)
                if (preCheck.role !== 'SUPER_ADMIN' && isClinicEffectivelyBlocked(preCheck.clinic)) {
                    const allowAdminTrialCheckout =
                        preCheck.role === 'CLINIC_ADMIN' &&
                        !isClinicTerminated(preCheck.clinic) &&
                        isClinicTrialExpired(preCheck.clinic)

                    if (!allowAdminTrialCheckout) {
                        console.warn(
                            `WARN [LOGIN] Pre-auth blocked for inactive/terminated clinic: ${sanitizeLogField(preCheck.clinic?.name || preCheck.clinicId)} | user="${sanitizeLogField(preCheck.fullName)}" email="${sanitizeLogField(normalizedEmail)}" role="${sanitizeLogField(preCheck.role)}" userId="${sanitizeLogField(preCheck.userId)}"`
                        )
                        return NextResponse.json(
                            buildClinicBlockedErrorPayload(preCheck.clinic, {
                                isStaff: preCheck.role !== 'CLINIC_ADMIN',
                            }),
                            { status: 403 }
                        )
                    }
                }
            } catch (preCheckErr) {
                console.warn('WARN [LOGIN] Pre-check lockdown warning (continuing):', preCheckErr)
            }
        }

        const cookieStore = await cookies()

        // STEP 1: Clear any stale Supabase cookies before login
        const allCookies = cookieStore.getAll()
        for (const cookie of allCookies) {
            if (cookie.name.startsWith('sb-')) {
                cookieStore.delete(cookie.name)
            }
        }

        // Create Supabase client with proper cookie handling + normalização de HTML 522/524
        const supabase = createServerClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
            {
                global: { fetch: loggingFetch },
                cookies: {
                    getAll() {
                        return cookieStore.getAll()
                    },
                    setAll(cookiesToSet) {
                        cookiesToSet.forEach(({ name, value, options }) => {
                            cookieStore.set(name, value, options)
                        })
                    },
                },
            }
        )

        // STEP 2: Authenticate user with fresh session
        const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password,
        })

        if (error) {
            if (isSupabaseInfraError(error)) {
                console.error('[LOGIN] Supabase gateway/database unavailable:', {
                    name: error.name,
                    status: error.status,
                    code: error.code,
                    message: error.message,
                })
                return buildDatabaseUnavailableResponse()
            }

            const errorCode = sanitizeLogField(error.code || String(error.status || 'auth_error'))
            if (error.code === 'invalid_credentials') {
                console.warn(
                    `WARN [LOGIN] Senha ou e-mail incorretos | code=${errorCode} | email="${maskEmailForLog(normalizedEmail)}" | ip=${clientIp}`
                )
            } else if (error.status === 400) {
                console.warn(
                    `WARN [LOGIN] Falha de autenticacao | code=${errorCode} | reason="${sanitizeLogField(error.message)}" | email="${maskEmailForLog(normalizedEmail)}" | ip=${clientIp}`
                )
            } else {
                console.error(
                    `[LOGIN] Auth error | code=${errorCode} | email="${maskEmailForLog(normalizedEmail)}" | ip=${clientIp}:`,
                    error
                )
            }
            return NextResponse.json(
                {
                    success: false,
                    error: {
                        message: 'Email ou senha incorretos',
                        code: 'INVALID_CREDENTIALS',
                        debug: {
                            supabaseError: error.message,
                            supabaseCode: error.code
                        }
                    },
                },
                { status: 401 }
            )
        }

        if (!data.user || !data.session) {
            console.error('[LOGIN] No user or session returned')
            return NextResponse.json(
                {
                    success: false,
                    error: {
                        message: 'Erro ao criar sessão',
                        code: 'NO_SESSION',
                    },
                },
                { status: 500 }
            )
        }

        // STEP 3.5: Check if clinic is active (unless Super Admin)
        const isSuperAdmin = SUPER_ADMIN_EMAILS.includes((data.user.email || '').toLowerCase())
        let loginClinicLabel = isSuperAdmin ? 'SUPER_ADMIN' : 'Sem Clinica'
        let loginUserName = data.user.user_metadata?.full_name || (isSuperAdmin ? 'Super Admin' : '')
        let loginUserRole = isSuperAdmin ? 'SUPER_ADMIN' : (data.user.user_metadata?.role || '')
        let postLoginRedirectUrl: string | null = null

        if (!isSuperAdmin) {
            const { data: profile } = await supabase
                .from('users')
                .select('clinic_id, role, full_name, clinics:clinic_id (is_active, name, address)')
                .eq('id', data.user.id)
                .single()

            if (profile?.full_name) loginUserName = profile.full_name
            if (profile?.role) loginUserRole = profile.role
            const relClinic = Array.isArray((profile as any)?.clinics)
                ? (profile as any).clinics[0]
                : (profile as any)?.clinics
            if (relClinic?.name) {
                loginClinicLabel = formatClinicAuditLabel(relClinic.name, relClinic.address)
            }

            if (profile?.clinic_id) {
                const serviceSupabase = createServiceRoleClient()
                const clinic = await fetchClinicLockdownById(serviceSupabase, profile.clinic_id)

                if (isClinicEffectivelyBlocked(clinic)) {
                    const allowAdminTrialCheckout =
                        profile.role === 'CLINIC_ADMIN' &&
                        !isClinicTerminated(clinic) &&
                        isClinicTrialExpired(clinic)

                    if (allowAdminTrialCheckout) {
                        postLoginRedirectUrl = '/conta-bloqueada?type=trial_expired'
                    } else {
                        console.warn(
                            `WARN [LOGIN] Blocked login for inactive/terminated clinic: ${sanitizeLogField(clinic?.name)} (${sanitizeLogField(profile.clinic_id)}) | user="${sanitizeLogField(profile.full_name || data.user.user_metadata?.full_name)}" email="${sanitizeLogField(data.user.email || normalizedEmail)}" role="${sanitizeLogField(profile.role)}" userId="${sanitizeLogField(data.user.id)}"`
                        )
                        await supabase.auth.signOut().catch(() => {})
                        return NextResponse.json(
                            buildClinicBlockedErrorPayload(clinic, {
                                isStaff: profile.role !== 'CLINIC_ADMIN',
                            }),
                            { status: 403 }
                        )
                    }
                }
            }
        }

        console.log(
            `INFO [LOGIN] clinica="${sanitizeLogField(loginClinicLabel)}" | user="${sanitizeLogField(loginUserName)}" email="${sanitizeLogField(data.user.email || normalizedEmail)}" role="${sanitizeLogField(loginUserRole)}" | ip=${clientIp}`
        )

        // STEP 4: Register single session (invalidate all previous sessions)
        // Usa serviceRole no servidor (após autenticação confirmada) respeitando o hardening RLS de active_sessions
        try {
            const serviceSupabase = createServiceRoleClient()
            const { sessionToken } = await registerSingleSession(
                serviceSupabase as any,
                data.user.id,
                deviceInfo,
                ipAddress,
                data.user.email
            )

            // Set session cookie
            cookieStore.set(SESSION_COOKIE_NAME, sessionToken, SESSION_COOKIE_OPTIONS)
        } catch (sessionError) {
        request.log.error('auth/login', { error: sessionError instanceof Error ? sessionError.message : String(sessionError) })
            // Log but don't block login if session registration fails
            console.error('[LOGIN] Session registration error (non-blocking):', sessionError)
        }

        // Return success - cookies are automatically set by Supabase SSR
        // Retorna também session para hidratação imediata do cliente browser Supabase
        return NextResponse.json({
            success: true,
            data: {
                ...(postLoginRedirectUrl ? { redirect_url: postLoginRedirectUrl } : {}),
                user: {
                    id: data.user.id,
                    email: data.user.email,
                    role: data.user.user_metadata?.role || null,
                    full_name: data.user.user_metadata?.full_name || null,
                },
                session: data.session ? {
                    access_token: data.session.access_token,
                    refresh_token: data.session.refresh_token,
                    expires_in: data.session.expires_in,
                    expires_at: data.session.expires_at,
                    token_type: data.session.token_type,
                } : null,
            },
        })
    } catch (error) {
        if (isSupabaseInfraError(error)) {
            console.error('[LOGIN] Infra timeout/gateway error caught:', error)
            return buildDatabaseUnavailableResponse()
        }
        request.log.error('auth/login', { error: error instanceof Error ? error.message : String(error) })
        console.error('[LOGIN] Unexpected error:', error)
        return handleApiError(error)
    }
})
