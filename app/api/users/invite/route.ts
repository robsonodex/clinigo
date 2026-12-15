import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { NextRequest, NextResponse } from 'next/server'
import { createServiceRoleClient, createClient } from '@/lib/supabase/server'
import { z } from 'zod'
import crypto from 'crypto'
import {
    checkSeatAdditionAllowed,
    commitSeatConsent,
    voidSeatEvent,
} from '@/lib/services/seat-licensing'

const inviteUserSchema = z.object({
    email: z.string().email('Email inválido'),
    name: z.string().min(3, 'Nome é obrigatório'),
    role: z.enum(['CLINIC_ADMIN', 'RECEPTIONIST', 'DOCTOR', 'FINANCIAL', 'READONLY']),
    password: z.string().optional(),
    quote: z.any().optional(),
})

export const POST = withAxiom(async (request: AxiomRequest) => {
    let idempotencyKey = request.headers.get('Idempotency-Key') || ''
    let seatQuoteCommitted = false

    try {
        const body = await request.json()
        const data = inviteUserSchema.parse(body)

        // Get current user and clinic
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()

        if (!user) {
            return NextResponse.json({ success: false, error: { message: 'Não autenticado' } }, { status: 401 })
        }

        const supabaseAdmin = createServiceRoleClient() as any

        // Get clinic info
        const { data: currentUser } = await supabaseAdmin
            .from('users')
            .select('clinic_id, role, clinics!users_clinic_id_fkey(name, approval_status)')
            .eq('id', user.id)
            .single()

        if (!currentUser?.clinic_id) {
            return NextResponse.json({ success: false, error: { message: 'Clínica não encontrada' } }, { status: 400 })
        }

        const userRole = currentUser.role || ''
        if (userRole !== 'CLINIC_ADMIN' && userRole !== 'SUPER_ADMIN') {
            return NextResponse.json({
                success: false,
                error: { message: 'Acesso negado. Apenas administradores podem convidar usuários.' }
            }, { status: 403 })
        }
        const clinic = currentUser.clinics as any

        // Check if clinic is active
        if (clinic?.approval_status !== 'active' && clinic?.approval_status !== 'trial') {
            return NextResponse.json({
                success: false,
                error: { message: 'Sua clínica precisa estar ativa para convidar usuários' }
            }, { status: 403 })
        }

        // Check if email already exists
        const { data: existingEmail } = await supabaseAdmin
            .from('users')
            .select('id')
            .eq('email', data.email.toLowerCase())
            .maybeSingle()

        if (existingEmail) {
            return NextResponse.json({
                success: false,
                error: { message: 'Este e-mail já está cadastrado no sistema' }
            }, { status: 400 })
        }

        // ============================================
        // VERIFICACAO DE LICENCIAMENTO POR ASSENTO
        // ============================================
        if (!idempotencyKey) {
            idempotencyKey = body.quote?.quote_id
                ? `invite_${body.quote.quote_id}`
                : `invite_${currentUser.clinic_id}_${data.email.toLowerCase()}_${Date.now()}`
        }

        const seatCheck = await checkSeatAdditionAllowed(currentUser.clinic_id, {
            quote: body.quote,
            idempotencyKey,
        })

        if (!seatCheck.allowed) {
            // Apenas CLINIC_ADMIN e SUPER_ADMIN podem autorizar expansao de assentos (R8)
            if (userRole !== 'CLINIC_ADMIN' && userRole !== 'SUPER_ADMIN') {
                return NextResponse.json({
                    success: false,
                    error: { message: 'Apenas administradores podem autorizar a inclusão de licenças adicionais. Por favor, solicite ao administrador da sua clínica.' },
                    code: 'SEAT_LIMIT_ADMIN_ONLY'
                }, { status: 403 })
            }

            return NextResponse.json({
                success: false,
                code: seatCheck.code || 'SEAT_LIMIT_CONFIRMATION_REQUIRED',
                error: { message: seatCheck.error || 'Confirmação de licença adicional necessária.' },
                quote: seatCheck.quote,
            }, { status: 409 })
        }

        const hasPassword = Boolean(data.password && data.password.trim().length >= 6)

        // Generate a secure temporary password if none provided (min 6 chars required by Supabase)
        const tempPassword = data.password && data.password.trim().length >= 6
            ? data.password.trim()
            : crypto.randomBytes(12).toString('base64url').slice(0, 16)

        // Create auth user first (required by FK constraint users_id_fkey -> auth.users)
        const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
            email: data.email.toLowerCase(),
            password: tempPassword,
            email_confirm: true,
            user_metadata: {
                full_name: data.name,
                role: data.role
            }
        })

        if (authError) {
            console.error('[InviteUser] Auth user creation error:', authError)
            return NextResponse.json({
                success: false,
                error: { message: 'Erro ao criar usuário no sistema: ' + authError.message }
            }, { status: 400 })
        }

        const tempUserId = authUser.user.id

        const { error: userError } = await supabaseAdmin
            .from('users')
            .insert({
                id: tempUserId,
                email: data.email.toLowerCase(),
                full_name: data.name,
                role: data.role,
                clinic_id: currentUser.clinic_id,
                is_active: true,
                activation_status: hasPassword ? 'active' : 'pending_activation'
            })

        if (userError) {
            // Rollback: remove auth user if public.users insert fails
            await supabaseAdmin.auth.admin.deleteUser(tempUserId)
            console.error('[InviteUser] User creation error:', userError)
            return NextResponse.json({
                success: false,
                error: { message: 'Erro ao criar usuário: ' + userError.message }
            }, { status: 400 })
        }

        // Se houve aceite formal de licenca adicional, registrar evento probatorio COMMITTED (P3)
        if (seatCheck.quote) {
            try {
                const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip')
                const ua = request.headers.get('user-agent')
                await commitSeatConsent({
                    clinicId: currentUser.clinic_id,
                    actorUserId: user.id,
                    targetUserId: tempUserId,
                    quote: seatCheck.quote,
                    idempotencyKey,
                    ipAddress: ip,
                    userAgent: ua,
                })
                seatQuoteCommitted = true
            } catch (consentError: any) {
        request.log.error('users/invite', { error: consentError instanceof Error ? consentError.message : String(consentError) })
                console.error('[InviteUser] Erro ao gravar consentimento de assento:', consentError)
            }
        }


        // Se o perfil for DOCTOR / Terapeuta, assegurar registro inicial na tabela doctors
        if (data.role === 'DOCTOR') {
            const { data: existingDoctor } = await supabaseAdmin
                .from('doctors')
                .select('id')
                .eq('user_id', tempUserId)
                .maybeSingle()

            if (!existingDoctor) {
                await supabaseAdmin
                    .from('doctors')
                    .insert({
                        user_id: tempUserId,
                        clinic_id: currentUser.clinic_id,
                        specialty: 'Geral',
                        is_active: true,
                        is_accepting_appointments: true
                    })
            }
        }

        const roleTranslates: Record<string, string> = {
            'CLINIC_ADMIN': 'Administrador',
            'RECEPTIONIST': 'Recepção',
            'DOCTOR': 'Profissional de Saúde',
            'FINANCIAL': 'Financeiro',
            'READONLY': 'Apenas Leitura'
        }

        const { sendMail } = await import('@/lib/services/mail-service')

        if (hasPassword) {
            // Usuário já possui senha cadastrada pela administração
            const loginUrl = data.role === 'DOCTOR' 
                ? `${process.env.NEXT_PUBLIC_APP_URL || 'https://clinigo.app'}/medico`
                : `${process.env.NEXT_PUBLIC_APP_URL || 'https://clinigo.app'}/clinica`

            await sendMail({
                to: data.email,
                subject: `Acesso ao CliniGo - ${clinic.name}`,
                html: `
                    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f8fafc;">
                        <div style="background: #0f766e; padding: 25px; border-radius: 12px 12px 0 0; text-align: center;">
                            <h1 style="color: white; margin: 0; font-size: 24px;">Bem-vindo ao CliniGo</h1>
                        </div>
                        <div style="background: white; padding: 30px; border-radius: 0 0 12px 12px; border: 1px solid #e2e8f0;">
                            <p style="font-size: 18px; color: #1e293b;">Olá, <strong>${data.name}</strong>!</p>
                            <p style="color: #475569; line-height: 1.6;">
                                Seu acesso foi cadastrado pela clínica <strong>${clinic.name}</strong> com o perfil de <strong>${roleTranslates[data.role] || data.role}</strong>.
                            </p>
                            <p style="color: #475569; line-height: 1.6;">
                                Sua conta já se encontra ativa. Você pode acessar o sistema utilizando seu e-mail e a senha informada pela administração da sua clínica.
                            </p>
                            
                            <div style="text-align: center; margin: 30px 0;">
                                <a href="${loginUrl}" style="background: #0f766e; color: white; padding: 14px 36px; text-decoration: none; border-radius: 10px; font-weight: 600; font-size: 15px; display: inline-block;">
                                    Acessar o Sistema
                                </a>
                            </div>
                            
                            <p style="color: #64748b; font-size: 13px; line-height: 1.5; border-top: 1px solid #e2e8f0; padding-top: 20px; margin-top: 25px;">
                                <strong>E-mail de acesso:</strong> ${data.email}<br>
                                Caso precise redefinir sua senha no futuro, utilize o link "Esqueci minha senha" na tela de login.
                            </p>
                        </div>
                    </div>
                `
            })
        } else {
            // Gerar token de ativação (7 dias)
            const activationToken = crypto.randomBytes(32).toString('hex')
            const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

            const { error: tokenError } = await supabaseAdmin
                .from('activation_tokens')
                .insert({
                    user_id: tempUserId,
                    clinic_id: currentUser.clinic_id,
                    email: data.email.toLowerCase(),
                    token: activationToken,
                    type: 'team_invite',
                    expires_at: expiresAt.toISOString()
                })

            if (tokenError) {
                // Rollback user
                if (seatQuoteCommitted) {
                    await voidSeatEvent(idempotencyKey, 'Falha ao gerar token de ativação')
                }
                await supabaseAdmin.from('users').delete().eq('id', tempUserId)
                await supabaseAdmin.auth.admin.deleteUser(tempUserId)
                console.error('[InviteUser] Token creation error:', tokenError)
                return NextResponse.json({
                    success: false,
                    error: { message: 'Erro ao gerar link de convite: ' + tokenError.message }
                }, { status: 400 })
            }

            const activationLink = `${process.env.NEXT_PUBLIC_APP_URL || 'https://clinigo.app'}/ativar-conta/${activationToken}`

            await sendMail({
                to: data.email,
                subject: `Convite CliniGo - ${clinic.name}`,
                html: `
                    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f8fafc;">
                        <div style="background: #0f766e; padding: 25px; border-radius: 12px 12px 0 0; text-align: center;">
                            <h1 style="color: white; margin: 0; font-size: 24px;">Bem-vindo ao CliniGo</h1>
                        </div>
                        <div style="background: white; padding: 30px; border-radius: 0 0 12px 12px; border: 1px solid #e2e8f0;">
                            <p style="font-size: 18px; color: #1e293b;">Olá, <strong>${data.name}</strong>!</p>
                            <p style="color: #475569; line-height: 1.6;">
                                Você foi convidado pela clínica <strong>${clinic.name}</strong> para acessar o sistema com o perfil de <strong>${roleTranslates[data.role] || data.role}</strong>.
                            </p>
                            
                            <div style="text-align: center; margin: 30px 0;">
                                <a href="${activationLink}" style="background: #0f766e; color: white; padding: 14px 36px; text-decoration: none; border-radius: 10px; font-weight: 600; font-size: 15px; display: inline-block;">
                                    Criar Senha e Acessar
                                </a>
                            </div>
                            
                            <div style="background: #f8fafc; border-left: 3px solid #0f766e; padding: 12px 16px; margin: 20px 0;">
                                <p style="margin: 0; color: #334155; font-size: 13px;">
                                    Este link é válido por 7 dias.
                                </p>
                            </div>
                            
                            <p style="color: #64748b; font-size: 13px;">
                                <strong>E-mail de login:</strong> ${data.email}
                            </p>
                        </div>
                    </div>
                `
            })
        }

        // Log email
        await supabaseAdmin
            .from('email_logs')
            .insert({
                recipient: data.email,
                subject: hasPassword ? `Acesso CliniGo - ${clinic.name}` : `Convite CliniGo - ${clinic.name}`,
                template_used: hasPassword ? 'USER_ACTIVE_ACCESS' : 'USER_INVITE',
                status: 'sent',
                sent_at: new Date().toISOString(),
                clinic_id: currentUser.clinic_id,
                user_id: tempUserId
            })

        return NextResponse.json({
            success: true,
            message: hasPassword 
                ? `Usuário ${data.name} cadastrado e ativado com sucesso!` 
                : `Convite enviado para ${data.email}!`
        })

    } catch (error) {
        request.log.error('users/invite', { error: error instanceof Error ? error.message : String(error) })
        if (seatQuoteCommitted) {
            await voidSeatEvent(idempotencyKey, (error as any)?.message || 'Erro inesperado')
        }
        if (error instanceof z.ZodError) {
            return NextResponse.json({ success: false, error: { message: error.errors[0].message } }, { status: 400 })
        }
        console.error('[InviteUser] Unexpected error:', error)
        return NextResponse.json({ success: false, error: { message: 'Erro interno no servidor' } }, { status: 500 })
    }
})
