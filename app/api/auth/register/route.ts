import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { NextRequest, NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { z } from 'zod'
import { isValidCPF } from '@/lib/utils/cpf'
import {
    evaluatePasswordStrength,
    translateSupabaseAuthError,
} from '@/lib/auth/password-policy'
import {
    buildGuardErrorMessage,
    checkRegistrationGuard,
    recordClinicIdentifiersInGuard,
    resolveLiveClinicGuardStatus,
} from '@/lib/auth/registration-guard'

// Validation schema for clinic registration
const registerSchema = z.object({
    email: z.string().email('Informe um e-mail válido.'),
    password: z
        .string()
        .min(8, 'A senha deve ter no mínimo 8 caracteres, misturando letras e números.'),
    full_name: z.string().min(3, 'Nome completo é obrigatório.'),
    clinic_name: z.string().min(3, 'Nome da clínica é obrigatório.'),
    cnpj: z.string().optional(),
    phone: z.string().optional(),
    responsible_phone: z.string().optional(),
    address: z.object({
        street: z.string().optional(),
        number: z.string().optional(),
        complement: z.string().optional(),
        neighborhood: z.string().optional(),
        city: z.string().optional(),
        state: z.string().optional(),
        zip: z.string().optional(),
    }).optional(),
    plan_type: z.enum(['BASICO', 'AVANCADO', 'PROFESSIONAL', 'ENTERPRISE']).optional(),
})

const TRIAL_ALREADY_EXISTS_ERROR =
    'Uma conta já foi registrada com este e-mail. Acesse o sistema pelo login ou fale com nossa equipe em contato@clinigo.app.'

/**
 * Dispara alerta push instantâneo no celular do Super Admin (ntfy.sh) sem bloquear
 * a resposta HTTP e sem incluir dados sensíveis (LGPD: nunca inclui senha nem CPF/CNPJ).
 */
async function notifySuperAdminTrialPush(
    supabaseAdmin: any,
    params: {
        title: string
        body: string
        priority?: 'default' | 'high' | 'urgent'
        tags?: string
        phone?: string
    }
): Promise<void> {
    try {
        const { getOrInitSentinelState } = await import('@/lib/whatsapp/clin-sentinel')
        const state = await getOrInitSentinelState(supabaseAdmin)
        if (!state?.ntfy_enabled || !state?.ntfy_topic || state.ntfy_topic.trim().length < 6) {
            return
        }

        const cleanPhone = (params.phone || '').replace(/\D/g, '')
        const waDigits = cleanPhone.length >= 10
            ? (cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`)
            : ''
        const clickUrl = waDigits
            ? `https://wa.me/${waDigits}`
            : 'https://clinigo.app/system-master-hub'

        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 3500)

        await fetch(`https://ntfy.sh/${encodeURIComponent(state.ntfy_topic.trim())}`, {
            method: 'POST',
            headers: {
                Title: params.title.replace(/[^\x20-\x7E]/g, ''),
                Priority: params.priority || 'high',
                Tags: params.tags || 'bell',
                Click: clickUrl,
            },
            body: params.body,
            signal: controller.signal,
        })
        clearTimeout(timer)
    } catch {
        // Non-fatal: nunca interrompe o cadastro do cliente
    }
}

// Validate CNPJ format
function validateCNPJ(cnpj: string): boolean {
    const cleaned = cnpj.replace(/\D/g, '')
    if (cleaned.length !== 14) return false
    if (/^(\d)\1+$/.test(cleaned)) return false
    return true
}

// Validate CPF or CNPJ format
function validateCPForCNPJ(value: string): boolean {
    const cleaned = value.replace(/\D/g, '')
    if (cleaned.length === 11) {
        return isValidCPF(cleaned)
    } else if (cleaned.length === 14) {
        return validateCNPJ(cleaned)
    }
    return false
}

export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        const body = await request.json()
        const data = registerSchema.parse(body)

        const supabaseAdmin = createServiceRoleClient()

        // ============================================
        // 0. PERMANENT REGISTRATION GUARD CHECK (HASH SHA-256)
        // ============================================
        const guardResult = await checkRegistrationGuard(supabaseAdmin, {
            email: data.email,
            document: data.cnpj,
            phone: data.phone,
            responsiblePhone: data.responsible_phone,
            mode: 'trial',
        })

        if (guardResult.blocked) {
            return NextResponse.json(
                {
                    success: false,
                    error: {
                        message: guardResult.message || TRIAL_ALREADY_EXISTS_ERROR,
                        code: guardResult.code || 'REGISTRATION_BLOCKED',
                    },
                },
                { status: 409 }
            )
        }

        // ============================================
        // 1. EMAIL UNIQUENESS CHECK
        // ============================================
        const { data: existingUser } = await (supabaseAdmin as any)
            .from('users')
            .select('id, clinic_id')
            .eq('email', data.email.toLowerCase())
            .maybeSingle()

        if (existingUser) {
            let statusMessage = TRIAL_ALREADY_EXISTS_ERROR
            let statusCode = 'ACCOUNT_ALREADY_EXISTS'
            if (existingUser.clinic_id) {
                const { data: userClinic } = await (supabaseAdmin as any)
                    .from('clinics')
                    .select('is_active, block_type, approval_status')
                    .eq('id', existingUser.clinic_id)
                    .maybeSingle()
                if (userClinic) {
                    const liveStatus = resolveLiveClinicGuardStatus(userClinic)
                    const built = buildGuardErrorMessage(liveStatus, 'EMAIL')
                    statusMessage = built.message
                    statusCode = built.code
                }
            }
            return NextResponse.json(
                { success: false, error: { message: statusMessage, code: statusCode } },
                { status: 409 }
            )
        }

        const { data: existingClinic } = await (supabaseAdmin as any)
            .from('clinics')
            .select('id, is_active, block_type, approval_status')
            .eq('email', data.email.toLowerCase())
            .maybeSingle()

        if (existingClinic) {
            const liveStatus = resolveLiveClinicGuardStatus(existingClinic)
            const built = buildGuardErrorMessage(liveStatus, 'EMAIL')
            return NextResponse.json(
                { success: false, error: { message: built.message, code: built.code } },
                { status: 409 }
            )
        }

        // ============================================
        // 2. CPF/CNPJ MANDATORY & UNIQUENESS CHECK
        // ============================================
        if (!data.cnpj) {
            return NextResponse.json(
                { success: false, error: { message: 'CPF ou CNPJ é obrigatório para iniciar o teste grátis.' } },
                { status: 400 }
            )
        }

        const cleanCNPJ = data.cnpj.replace(/\D/g, '')

        if (!validateCPForCNPJ(data.cnpj)) {
            return NextResponse.json(
                { success: false, error: { message: 'CPF ou CNPJ inválido.' } },
                { status: 400 }
            )
        }

        const { data: existingCNPJ } = await (supabaseAdmin as any)
            .from('clinics')
            .select('id, is_active, block_type, approval_status')
            .eq('cnpj', cleanCNPJ)
            .maybeSingle()

        if (existingCNPJ) {
            const liveStatus = resolveLiveClinicGuardStatus(existingCNPJ)
            const built = buildGuardErrorMessage(liveStatus, 'DOCUMENT')
            return NextResponse.json(
                { success: false, error: { message: built.message, code: built.code } },
                { status: 409 }
            )
        }

        // ============================================
        // 3. PHONE UNIQUENESS CHECK
        // ============================================
        if (data.phone) {
            const cleanPhone = data.phone.replace(/\D/g, '')
            if (cleanPhone.length >= 8) {
                const formattedPhone1 = cleanPhone.length === 11
                    ? `(${cleanPhone.slice(0, 2)}) ${cleanPhone.slice(2, 7)}-${cleanPhone.slice(7)}`
                    : `(${cleanPhone.slice(0, 2)}) ${cleanPhone.slice(2, 6)}-${cleanPhone.slice(6)}`;

                const { data: existingPhoneClinic } = await (supabaseAdmin as any)
                    .from('clinics')
                    .select('id, is_active, block_type, approval_status')
                    .or(`phone.eq.${cleanPhone},phone.eq.${formattedPhone1}`)
                    .maybeSingle()

                if (existingPhoneClinic) {
                    const liveStatus = resolveLiveClinicGuardStatus(existingPhoneClinic)
                    const built = buildGuardErrorMessage(liveStatus, 'PHONE')
                    return NextResponse.json(
                        { success: false, error: { message: built.message, code: built.code } },
                        { status: 409 }
                    )
                }
            }
        }

        // ============================================
        // 3.5 PASSWORD STRENGTH PRE-CHECK (AVOID CRYPTIC SUPABASE ERRORS)
        // ============================================
        const passwordEvaluation = evaluatePasswordStrength(data.password)
        if (passwordEvaluation.isCommonWeak || !passwordEvaluation.isAcceptable) {
            const weakMessage =
                passwordEvaluation.weakReason ||
                'A senha escolhida é muito fraca. Use pelo menos 8 caracteres, misturando letras maiúsculas, minúsculas, números e um símbolo (como @ ou #).'

            void notifySuperAdminTrialPush(supabaseAdmin, {
                title: 'Lead ajustando senha no /trial',
                body: `Nome: ${data.full_name} | Clinica: ${data.clinic_name} | E-mail: ${data.email} | Tel: ${data.phone || 'nao informado'}. Motivo: senha comum/fraca orientada na tela.`,
                priority: 'default',
                tags: 'warning,key',
                phone: data.phone,
            })

            return NextResponse.json(
                {
                    success: false,
                    error: {
                        message: weakMessage,
                        code: 'WEAK_PASSWORD',
                    },
                },
                { status: 422 }
            )
        }

        // ============================================
        // CREATE AUTH USER (auto-confirmed for trial access)
        // ============================================
        const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
            email: data.email,
            password: data.password,
            email_confirm: true, // Auto-confirm for trial - user can login immediately
            user_metadata: { full_name: data.full_name }
        })

        if (authError) {
            const translated = translateSupabaseAuthError(authError, {
                duplicateMessage: TRIAL_ALREADY_EXISTS_ERROR,
                fallbackMessage:
                    'Não foi possível criar seu acesso agora. Verifique o e-mail e tente escolher uma senha forte com letras, números e um símbolo (como @ ou #).',
            })

            console.error('[Register] Auth create error:', {
                code: (authError as any)?.code,
                name: (authError as any)?.name,
                status: (authError as any)?.status,
                translatedCode: translated.code,
            })

            if (translated.code !== 'EMAIL_ALREADY_EXISTS') {
                await notifySuperAdminTrialPush(supabaseAdmin, {
                    title: translated.isPasswordError
                        ? 'Lead bloqueado por senha vazada no /trial'
                        : 'Erro no cadastro /trial - verificar lead',
                    body: `Nome: ${data.full_name} | Clinica: ${data.clinic_name} | E-mail: ${data.email} | Tel: ${data.phone || 'nao informado'}. Codigo: ${translated.code}. Aviso claro exibido ao cliente.`,
                    priority: 'high',
                    tags: 'warning,rotating_light',
                    phone: data.phone,
                })
            }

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
        if (!authUser.user) {
            return NextResponse.json(
                {
                    success: false,
                    error: {
                        message: 'Não foi possível concluir a criação do seu usuário. Tente novamente em instantes.',
                        code: 'USER_CREATION_EMPTY',
                    },
                },
                { status: 500 }
            )
        }

        // ============================================
        // CREATE CLINIC with PENDING_APPROVAL status
        // ============================================
        const slug = data.clinic_name.toLowerCase()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')

        let finalSlug = slug
        for (let i = 0; i < 3; i++) {
            const { data: existing } = await (supabaseAdmin as any).from('clinics').select('id').eq('slug', finalSlug).single()
            if (!existing) break
            finalSlug = `${slug}-${Math.floor(1000 + Math.random() * 9000)}`
        }

        // Calculate trial end date (7 days from now)
        const trialEndsAt = new Date()
        trialEndsAt.setDate(trialEndsAt.getDate() + 7)

        const { data: clinic, error: clinicError } = await (supabaseAdmin as any)
            .from('clinics')
            .insert({
                name: data.clinic_name,
                slug: finalSlug,
                email: data.email.toLowerCase(),
                cnpj: data.cnpj?.replace(/\D/g, ''),
                phone: data.phone,
                responsible_name: data.full_name,
                responsible_phone: data.responsible_phone || data.phone,
                address: data.address || {},
                plan_type: data.plan_type || 'AVANCADO', // Default to AVANCADO for trial (STARTER is discontinued)
                is_active: true, // Active for trial period!
                trial_ends_at: trialEndsAt.toISOString(), // Trial expiration
                approval_status: 'trial', // Trial status
            })
            .select()
            .single()

        if (clinicError) {
            await supabaseAdmin.auth.admin.deleteUser(authUser.user.id)
            console.error('[Register] Clinic create error:', clinicError)
            return NextResponse.json({ success: false, error: { message: 'Erro ao criar clínica: ' + clinicError.message } }, { status: 400 })
        }

        // ============================================
        // CREATE USER PROFILE
        // ============================================
        const { error: profileError } = await (supabaseAdmin as any)
            .from('users')
            .insert({
                id: authUser.user.id,
                email: data.email.toLowerCase(),
                full_name: data.full_name,
                role: 'CLINIC_ADMIN',
                clinic_id: clinic?.id,
                is_active: true, // Active for trial!
                activation_status: 'active'
            })

        if (profileError) {
            await (supabaseAdmin as any).from('clinics').delete().eq('id', clinic?.id)
            await supabaseAdmin.auth.admin.deleteUser(authUser.user.id)
            console.error('[Register] Profile create error:', profileError)
            return NextResponse.json({ success: false, error: { message: 'Erro ao criar perfil: ' + profileError.message } }, { status: 400 })
        }

        // Registra identificadores em hash SHA-256 para impedir recadastro de novo trial
        try {
            await recordClinicIdentifiersInGuard(supabaseAdmin, {
                clinicId: clinic?.id,
                status: 'TRIAL_USED',
                source: 'register_trial',
                emails: [data.email],
                document: data.cnpj,
                phones: [data.phone, data.responsible_phone],
            })
        } catch {
            // Não interrompe cadastro já concluído
        }

        // ============================================
        // SEND EMAILS
        // ============================================
        const { sendMail } = await import('@/lib/services/mail-service')

        // Email 1: To Super Admin (notificação de novo trial de 7 dias para os e-mails informados)
        const emailsToNotify = ['contato@clinigo.app', 'contato.clinigo@gmail.com']
        const approveLink = `${process.env.NEXT_PUBLIC_APP_URL || 'https://www.clinigo.app'}/dashboard/super/clinicas-pendentes`

        const notificationHtml = `
            <div style="font-family: 'Segoe UI', sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f8fafc;">
                <div style="background: linear-gradient(135deg, #0d9488 0%, #0f766e 100%); padding: 25px; border-radius: 12px 12px 0 0; text-align: center;">
                    <h1 style="color: white; margin: 0; font-size: 24px;">Novo Cliente Trial 7 Dias</h1>
                </div>
                <div style="background: white; padding: 30px; border-radius: 0 0 12px 12px; border: 1px solid #e5e7eb;">
                    <h3 style="color: #1f2937; margin-top: 0;">Dados do Cadastro:</h3>
                    <table style="width: 100%; border-collapse: collapse;">
                        <tr><td style="padding: 8px 0; color: #6b7280;">Responsável:</td><td style="padding: 8px 0; font-weight: bold;">${data.full_name}</td></tr>
                        <tr><td style="padding: 8px 0; color: #6b7280;">Nome da Clínica/Consultório:</td><td style="padding: 8px 0; font-weight: bold;">${data.clinic_name}</td></tr>
                        <tr><td style="padding: 8px 0; color: #6b7280;">E-mail:</td><td style="padding: 8px 0;">${data.email}</td></tr>
                        <tr><td style="padding: 8px 0; color: #6b7280;">WhatsApp/Telefone:</td><td style="padding: 8px 0; font-weight: bold;">${data.phone || 'Não informado'}</td></tr>
                        <tr><td style="padding: 8px 0; color: #6b7280;">Plano:</td><td style="padding: 8px 0; font-weight: bold;">AVANÇADO</td></tr>
                    </table>
                    <div style="text-align: center; margin: 25px 0;">
                        <a href="${approveLink}" style="background: linear-gradient(135deg, #0d9488 0%, #0f766e 100%); color: white; padding: 14px 35px; text-decoration: none; border-radius: 10px; font-weight: bold; display: inline-block;">
                            GERENCIAR NO PAINEL SUPER ADMIN
                        </a>
                    </div>
                </div>
            </div>
        `

        for (const email of emailsToNotify) {
            try {
                await sendMail({
                    to: email,
                    subject: `Novo Cliente Trial 7 Dias - ${data.full_name}`,
                    html: notificationHtml
                })
            } catch (mailErr) {
                request.log.error('auth/register', { error: mailErr instanceof Error ? mailErr.message : String(mailErr) })
                console.error(`[Register] Erro ao enviar e-mail de notificação para ${email}:`, mailErr)
            }
        }

        // ============================================
        // WHATSAPP NOTIFICATION
        // ============================================
        try {
            const { sendWhatsAppToLeadAdmin } = await import('@/lib/whatsapp/service')
            const waMessage = `*Novo Cliente Trial (7 Dias) se cadastrou!*\n\n` +
                `*Nome:* ${data.full_name}\n` +
                `*Clínica/Consultório:* ${data.clinic_name}\n` +
                `*E-mail:* ${data.email}\n` +
                `*WhatsApp do cliente:* ${data.phone || 'Não informado'}\n\n` +
                `_Acesse em segundos. Sem cartão._`

            await sendWhatsAppToLeadAdmin(waMessage, 'trial-notification')
            console.log('[Register] WhatsApp lead notification dispatched to admin.')
        } catch (waError) {
            request.log.error('auth/register', { error: waError instanceof Error ? waError.message : String(waError) })
            console.error('[Register] Failed to send WhatsApp notification:', waError)
        }

        // Email 2: To Clinic (Welcome with trial access and password)
        const loginUrl = `${process.env.NEXT_PUBLIC_APP_URL || 'https://www.clinigo.app'}/clinica`
        const trialEndFormatted = trialEndsAt.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })

        console.log('[Register] Sending welcome email to:', data.email)
        const bccList = ['contato@clinigo.app', 'contato.clinigo@gmail.com']
        const welcomeEmailResult = await sendMail({
            to: data.email,
            bcc: bccList,
            subject: 'Bem-vindo ao CliniGo! Seu teste grátis começou',
            html: `
                <div style="font-family: 'Segoe UI', sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f8fafc;">
                    <div style="background: linear-gradient(135deg, #10b981 0%, #059669 100%); padding: 25px; border-radius: 12px 12px 0 0; text-align: center;">
                        <h1 style="color: white; margin: 0; font-size: 24px;">Bem-vindo ao CliniGo!</h1>
                    </div>
                    <div style="background: white; padding: 30px; border-radius: 0 0 12px 12px; border: 1px solid #e5e7eb;">
                        <p style="font-size: 18px; color: #1f2937;">Olá, <strong>${data.full_name}</strong>!</p>
                        <p style="color: #4b5563; line-height: 1.6;">Sua conta foi criada com sucesso! Você tem <strong>7 dias de teste grátis</strong> para explorar todas as funcionalidades.</p>
                        
                        <div style="background: #dbeafe; border-radius: 10px; padding: 20px; margin: 20px 0; border: 2px solid #3b82f6;">
                            <h3 style="color: #1e40af; margin: 0 0 15px 0;">Seus dados de acesso:</h3>
                            <p style="margin: 5px 0; color: #1f2937;"><strong>E-mail:</strong> ${data.email}</p>
                            <p style="margin: 5px 0; color: #1f2937;"><strong>Senha:</strong> ${data.password}</p>
                            <p style="margin: 5px 0; color: #1f2937;"><strong>Clínica:</strong> ${data.clinic_name}</p>
                        </div>
                        
                        <div style="text-align: center; margin: 25px 0;">
                            <a href="${loginUrl}" style="background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: white; padding: 16px 40px; text-decoration: none; border-radius: 10px; font-weight: bold; display: inline-block; font-size: 16px;">
                                ACESSAR MINHA CLÍNICA
                            </a>
                        </div>
                        
                        <div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 15px; margin: 20px 0;">
                            <p style="margin: 0; color: #92400e;">
                                <strong>Teste válido até:</strong> ${trialEndFormatted}
                            </p>
                            <p style="margin: 5px 0 0 0; color: #92400e; font-size: 14px;">
                                Após esse prazo, escolha um plano para continuar usando.
                            </p>
                        </div>
                        
                        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 25px 0;">
                        <p style="color: #9ca3af; font-size: 12px; text-align: center;">
                            Por segurança, recomendamos que você altere sua senha no primeiro acesso.<br>
                            Dúvidas? Responda este e-mail ou fale conosco no WhatsApp.
                        </p>
                    </div>
                </div>
            `
        })
        console.log('[Register] Welcome email result:', welcomeEmailResult)

        // Log emails
        try {
            await (supabaseAdmin as any)
                .from('email_logs')
                .insert([
                    {
                        recipient: emailsToNotify[0],
                        subject: 'Nova Clínica Aguardando Aprovação',
                        template_used: 'CLINIC_PENDING_ADMIN',
                        status: 'sent',
                        sent_at: new Date().toISOString(),
                        clinic_id: clinic.id
                    },
                    {
                        recipient: data.email,
                        subject: 'Cadastro Recebido',
                        template_used: 'CLINIC_PENDING_USER',
                        status: 'sent',
                        sent_at: new Date().toISOString(),
                        clinic_id: clinic.id,
                        user_id: authUser.user.id
                    }
                ])
        } catch (logError) {
            request.log.error('auth/register', { error: logError instanceof Error ? logError.message : String(logError) })
            console.error('[Register] Email log error:', logError)
        }

        // ============================================
        // INSTANT PUSH ALERT TO SUPER ADMIN (NTFY.SH)
        // ============================================
        await notifySuperAdminTrialPush(supabaseAdmin, {
            title: `Novo Trial 7 dias: ${data.clinic_name}`,
            body: `Responsavel: ${data.full_name} | E-mail: ${data.email} | WhatsApp: ${data.phone || 'nao informado'}. Toque para chamar no WhatsApp.`,
            priority: 'high',
            tags: 'white_check_mark,tada',
            phone: data.phone,
        })

        return NextResponse.json({
            success: true,
            message: 'Conta criada com sucesso! Seu teste grátis de 7 dias começou. Verifique seu e-mail para os dados de acesso.',
            redirectTo: '/login?trial=success'
        })

    } catch (error) {
        request.log.error('auth/register', { error: error instanceof Error ? error.message : String(error) })
        if (error instanceof z.ZodError) {
            return NextResponse.json({ success: false, error: { message: error.errors[0].message } }, { status: 400 })
        }
        console.error('[Register] Unexpected error:', error)
        return NextResponse.json({ success: false, error: { message: 'Erro interno no servidor' } }, { status: 500 })
    }
})
