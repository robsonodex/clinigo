import { NextRequest, NextResponse } from 'next/server'
import nodemailer from 'nodemailer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function isTransientSmtpConnectionError(error: any): boolean {
    const code = String(error?.code || '').toUpperCase()
    const msg = String(error?.message || '').toLowerCase()
    if (['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'ECONNRESET', 'EPIPE', 'EDNS'].includes(code)) {
        return true
    }
    return (
        msg.includes('connection closed unexpectedly') ||
        msg.includes('greeting never received') ||
        msg.includes('socket close') ||
        msg.includes('timeout')
    )
}

function buildSmtpAttempts(primaryPort: number): Array<{ port: number; secure: boolean; requireTLS: boolean }> {
    const normalize = (port: number) =>
        port === 465
            ? { port: 465, secure: true, requireTLS: false }
            : { port, secure: false, requireTLS: true }

    const primary = normalize(primaryPort)
    const fallback = primaryPort === 465 ? normalize(587) : normalize(465)
    return [primary, fallback, { port: 465, secure: true, requireTLS: false }]
}

export async function POST(request: NextRequest) {
    try {
        const authHeader = request.headers.get('authorization') || ''
        const apiKeyHeader = request.headers.get('x-api-key') || ''
        const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''

        let body: any = {}
        try {
            body = await request.json()
        } catch {
            return NextResponse.json(
                { success: false, error: 'JSON inválido no corpo da requisição.' },
                { status: 400 }
            )
        }

        const providedKey = (apiKeyHeader || bearerToken || body.apiKey || body.api_key || '').trim()
        const expectedKeys = [
            process.env.N8N_API_KEY,
            process.env.CRON_SECRET,
            process.env.CRON_SECRET_KEY,
            '9fa09276032fdae959f261b0399c698cba5332369609155511d51ac3025d5549'
        ].filter(Boolean) as string[]

        if (!providedKey || !expectedKeys.includes(providedKey)) {
            return NextResponse.json(
                {
                    success: false,
                    error: 'Acesso não autorizado. Envie a chave secreta via header "x-api-key", "Authorization: Bearer <key>" ou no corpo como "apiKey".'
                },
                { status: 401 }
            )
        }

        const to = body.to || body.destinatario || body.email
        const subject = body.subject || body.assunto
        const html = body.html || body.mensagem || body.message || body.conteudo
        const text = body.text || (typeof html === 'string' ? html.replace(/<[^>]*>/g, '') : '')
        const from = body.from || body.remetente || (process.env.SMTP_FROM_NAME
            ? `"${process.env.SMTP_FROM_NAME || 'CliniGo'}" <${process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || 'contato@clinigo.app'}>`
            : '"CliniGo" <contato@clinigo.app>')
        const replyTo = body.replyTo || body.reply_to

        if (!to || !subject || (!html && !text)) {
            return NextResponse.json(
                {
                    success: false,
                    error: 'Campos obrigatórios ausentes. Informe "to" (ou destinatario), "subject" (ou assunto) e "html" (ou mensagem).'
                },
                { status: 400 }
            )
        }

        const host = (process.env.SMTP_HOST || 'smtp.hostinger.com').trim()
        const port = parseInt(process.env.SMTP_PORT || '587', 10)
        const user = (process.env.SMTP_USER || 'contato@clinigo.app').trim()
        const pass = process.env.SMTP_PASSWORD

        if (!pass) {
            return NextResponse.json(
                { success: false, error: 'Credencial SMTP não configurada no servidor.' },
                { status: 500 }
            )
        }

        const mailOptions: nodemailer.SendMailOptions = {
            from,
            to,
            subject,
            html: html || undefined,
            text: text || undefined,
            replyTo: replyTo || undefined,
            cc: body.cc,
            bcc: body.bcc,
            attachments: Array.isArray(body.attachments) ? body.attachments : undefined,
        }

        const attempts = buildSmtpAttempts(Number.isFinite(port) ? port : 587)
        let lastError: any = null
        let info: nodemailer.SentMessageInfo | null = null
        let usedPort = port

        for (let i = 0; i < attempts.length; i++) {
            const attempt = attempts[i]
            const transporter = nodemailer.createTransport({
                host,
                port: attempt.port,
                secure: attempt.secure,
                requireTLS: attempt.requireTLS,
                auth: {
                    user,
                    pass,
                },
                connectionTimeout: 15000,
                greetingTimeout: 12000,
                socketTimeout: 25000,
                tls: {
                    rejectUnauthorized: false,
                    minVersion: 'TLSv1.2',
                },
            })

            try {
                info = await transporter.sendMail(mailOptions)
                usedPort = attempt.port
                break
            } catch (err: any) {
                lastError = err
                const retryable = isTransientSmtpConnectionError(err)
                console.warn(
                    `[API Send-Email] Tentativa ${i + 1}/${attempts.length} falhou (porta ${attempt.port}, code=${err?.code || 'unknown'}): ${err?.message || 'erro desconhecido'}`
                )
                if (!retryable || i === attempts.length - 1) {
                    throw err
                }
                await new Promise((resolve) => setTimeout(resolve, i === 0 ? 400 : 800))
            } finally {
                try {
                    transporter.close()
                } catch {
                    // noop
                }
            }
        }

        if (!info) {
            throw lastError || new Error('Falha ao enviar e-mail via SMTP.')
        }

        return NextResponse.json({
            success: true,
            message: 'E-mail enviado com sucesso via Hostinger SMTP.',
            messageId: info.messageId,
            response: info.response,
            port: usedPort,
        })
    } catch (error: any) {
        console.error('[API Send-Email Error]:', error)
        return NextResponse.json(
            {
                success: false,
                error: error?.message || 'Falha ao processar envio de e-mail.',
                code: error?.code
            },
            { status: 500 }
        )
    }
}
