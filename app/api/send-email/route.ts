import { NextRequest, NextResponse } from 'next/server'
import nodemailer from 'nodemailer'

export const dynamic = 'force-dynamic'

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

        const host = process.env.SMTP_HOST || 'smtp.hostinger.com'
        const port = parseInt(process.env.SMTP_PORT || '587', 10)
        const user = process.env.SMTP_USER || 'contato@clinigo.app'
        const pass = process.env.SMTP_PASSWORD
        const isSecure = port === 465

        const transporter = nodemailer.createTransport({
            host,
            port,
            secure: isSecure,
            auth: {
                user,
                pass,
            },
            tls: {
                rejectUnauthorized: false
            }
        })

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

        const info = await transporter.sendMail(mailOptions)

        return NextResponse.json({
            success: true,
            message: 'E-mail enviado com sucesso via Hostinger SMTP.',
            messageId: info.messageId,
            response: info.response,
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
