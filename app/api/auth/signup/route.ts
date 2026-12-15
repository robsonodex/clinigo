import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
/**
 * POST /api/auth/signup
 * Create new user account (internal use)
 */
import { type NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { handleApiError, ForbiddenError, UnauthorizedError } from '@/lib/utils/errors'
import { successResponse } from '@/lib/utils/responses'
import { translateSupabaseAuthError } from '@/lib/auth/password-policy'
import { z } from 'zod'

const signupSchema = z.object({
    email: z.string().email('Email inválido'),
    password: z.string().min(8, 'Senha deve ter pelo menos 8 caracteres'),
    full_name: z.string().min(3, 'Nome deve ter pelo menos 3 caracteres'),
    clinic_id: z.string().uuid().optional(),
    role: z.enum(['CLINIC_ADMIN', 'DOCTOR']).default('CLINIC_ADMIN'),
})

export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        const body = await request.json()
        const { email, password, full_name, clinic_id, role } = signupSchema.parse(body)

        // Autenticar sessão real e validar role/clinic_id diretamente na tabela public.users
        const sessionClient = await createClient()
        const { data: { user: authUser }, error: sessionError } = await sessionClient.auth.getUser()
        if (sessionError || !authUser) {
            throw new UnauthorizedError('Autenticação necessária para criar usuários')
        }

        const supabase = createServiceRoleClient()
        const { data: callerProfile } = await (supabase.from('users') as any)
            .select('role, clinic_id')
            .eq('id', authUser.id)
            .single()

        const userRole = callerProfile?.role

        // Only SUPER_ADMIN or CLINIC_ADMIN can create users
        if (userRole !== 'SUPER_ADMIN' && userRole !== 'CLINIC_ADMIN') {
            throw new ForbiddenError('Apenas administradores podem criar usuários')
        }

        // CLINIC_ADMIN só pode criar usuários na própria clínica
        const effectiveClinicId = userRole === 'CLINIC_ADMIN' ? callerProfile.clinic_id : clinic_id
        if (userRole === 'CLINIC_ADMIN') {
            if (!effectiveClinicId) {
                throw new ForbiddenError('Clínica do administrador não encontrada')
            }
            if (clinic_id && clinic_id !== effectiveClinicId) {
                throw new ForbiddenError('Você só pode criar usuários na sua própria clínica')
            }
        }

        let idempotencyKey = request.headers.get('Idempotency-Key') || ''
        let seatCheckQuote: any = null

        if (effectiveClinicId) {
            const { checkSeatAdditionAllowed } = await import('@/lib/services/seat-licensing')
            if (!idempotencyKey) {
                idempotencyKey = (body as any).quote?.quote_id
                    ? `signup_${(body as any).quote.quote_id}`
                    : `signup_${effectiveClinicId}_${email.toLowerCase()}_${Date.now()}`
            }

            const seatCheck = await checkSeatAdditionAllowed(effectiveClinicId, {
                quote: (body as any).quote,
                idempotencyKey,
            })

            if (!seatCheck.allowed) {
                return NextResponse.json({
                    code: seatCheck.code || 'SEAT_LIMIT_CONFIRMATION_REQUIRED',
                    error: seatCheck.error || 'Confirmação de licença adicional necessária.',
                    quote: seatCheck.quote,
                }, { status: 409 })
            }

            if (seatCheck.quote) {
                seatCheckQuote = seatCheck.quote
            }
        }

        // Create user in Supabase Auth
        const { data: authData, error: authError } = await supabase.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: {
                full_name,
                role,
            },
        })

        if (authError) {
            if (seatCheckQuote) {
                const { voidSeatEvent } = await import('@/lib/services/seat-licensing')
                await voidSeatEvent(idempotencyKey, 'Falha ao criar credencial no Supabase Auth')
            }
            const translated = translateSupabaseAuthError(authError)
            return NextResponse.json(
                {
                    success: false,
                    error: {
                        message: translated.message,
                        code: translated.code,
                    },
                },
                { status: translated.status }
            )
        }

        // Create profile in users table
        const { data: profile, error: profileError } = await (supabase
            .from('users') as any)
            .insert({
                id: authData.user.id,
                email,
                full_name,
                role,
                clinic_id: effectiveClinicId,
            })
            .select()
            .single()

        if (profileError) {
            // Rollback: delete auth user
            await supabase.auth.admin.deleteUser(authData.user.id)
            if (seatCheckQuote) {
                const { voidSeatEvent } = await import('@/lib/services/seat-licensing')
                await voidSeatEvent(idempotencyKey, 'Falha ao gravar perfil do usuário')
            }
            throw new Error(profileError.message)
        }

        if (seatCheckQuote && effectiveClinicId) {
            try {
                const { commitSeatConsent } = await import('@/lib/services/seat-licensing')
                const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip')
                const ua = request.headers.get('user-agent')
                await commitSeatConsent({
                    clinicId: effectiveClinicId,
                    actorUserId: authUser.id,
                    targetUserId: authData.user.id,
                    quote: seatCheckQuote,
                    idempotencyKey,
                    ipAddress: ip,
                    userAgent: ua,
                })
            } catch (consentErr) {
                request.log.error('auth/signup', { error: consentErr instanceof Error ? consentErr.message : String(consentErr) })
                console.error('[POST /api/auth/signup] Erro ao gravar consentimento:', consentErr)
            }
        }

        return successResponse(
            {
                user_id: profile.id,
                email: profile.email,
                role: profile.role,
                message: 'Usuário criado com sucesso',
            },
            { status: 201 }
        )
    } catch (error) {
        request.log.error('auth/signup', { error: error instanceof Error ? error.message : String(error) })
        return handleApiError(error)
    }
})
