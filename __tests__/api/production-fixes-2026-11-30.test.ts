/**
 * @jest-environment node
 */
import fs from 'fs'
import path from 'path'
import { diagnoseRailwayFailure } from '@/lib/whatsapp/clin-sentinel'

const mockSendMail = jest.fn()
const mockClose = jest.fn()
const mockCreateTransport = jest.fn(() => ({
    sendMail: mockSendMail,
    close: mockClose,
}))

jest.mock('nodemailer', () => ({
    __esModule: true,
    default: {
        createTransport: (...args: any[]) => mockCreateTransport(...args),
    },
    createTransport: (...args: any[]) => mockCreateTransport(...args),
}))

describe('Correções cirúrgicas 30/11/2026 — Comissões, /api/send-email e Bot Clin/Sentinela', () => {
    beforeEach(() => {
        jest.clearAllMocks()
    })

    describe('1. Comissões e Parceiros (remoção de clinics.subscription_status inexistente)', () => {
        it('commission.service.ts não seleciona mais subscription_status em clinics', () => {
            const content = fs.readFileSync(
                path.join(process.cwd(), 'lib/services/commission.service.ts'),
                'utf-8'
            )
            expect(content).not.toContain('subscription_status')
            expect(content).toContain('payment_status')
            expect(content).toContain('is_active')
        })

        it('partner.service.ts consulta payment_status/is_active e mantém mapeamento retrocompatível', () => {
            const content = fs.readFileSync(
                path.join(process.cwd(), 'lib/services/partner.service.ts'),
                'utf-8'
            )
            const fnStart = content.indexOf('export async function getPartnerClinics')
            const queryStart = content.indexOf("from('clinic_referrals')", fnStart)
            const queryEnd = content.indexOf(".eq('partner_id'", queryStart)
            const queryBlock = content.slice(queryStart, queryEnd)
            expect(queryBlock).not.toContain('subscription_status')
            expect(queryBlock).toContain('payment_status')
            expect(queryBlock).toContain('is_active')
        })
    })

    describe('2. Resiliência SMTP em POST /api/send-email (ECONNECTION + fallback 465)', () => {
        const originalEnv = { ...process.env }

        beforeEach(() => {
            process.env.SMTP_HOST = 'smtp.hostinger.com'
            process.env.SMTP_PORT = '587'
            process.env.SMTP_USER = 'contato@clinigo.app'
            process.env.SMTP_PASSWORD = 'test-password'
            process.env.N8N_API_KEY = 'test-n8n-key'
        })

        afterEach(() => {
            process.env = { ...originalEnv }
        })

        it('faz retry automático da porta 587 para 465 (SSL) quando ocorre ECONNECTION', async () => {
            const connErr: any = new Error('Connection closed unexpectedly')
            connErr.code = 'ECONNECTION'
            connErr.command = 'CONN'

            mockSendMail
                .mockRejectedValueOnce(connErr)
                .mockResolvedValueOnce({ messageId: '<ok-465@clinigo.app>', response: '250 OK' })

            const { POST } = await import('@/app/api/send-email/route')

            const req = new Request('https://clinigo.app/api/send-email', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-api-key': 'test-n8n-key',
                },
                body: JSON.stringify({
                    to: 'teste@exemplo.com',
                    subject: 'Teste resiliência SMTP',
                    html: '<p>Mensagem de teste</p>',
                }),
            })

            const res = await POST(req as any)
            const body = await res.json()

            expect(res.status).toBe(200)
            expect(body.success).toBe(true)
            expect(body.port).toBe(465)
            expect(mockCreateTransport).toHaveBeenCalledTimes(2)
            expect(mockCreateTransport).toHaveBeenNthCalledWith(
                1,
                expect.objectContaining({ port: 587, secure: false, requireTLS: true })
            )
            expect(mockCreateTransport).toHaveBeenNthCalledWith(
                2,
                expect.objectContaining({ port: 465, secure: true, requireTLS: false })
            )
            expect(mockClose).toHaveBeenCalledTimes(2)
        })
    })

    describe('3. Bot Clin & Sentinela 24/7 (preserveAuth + diagnóstico de last_connection_error)', () => {
        it('diagnoseRailwayFailure inclui last_connection_error (ex.: code=405)', () => {
            const msg = diagnoseRailwayFailure(200, {
                status: 'connecting',
                last_connection_error: 'code=405, msg=Connection Failure',
            })
            expect(msg).toContain('code=405, msg=Connection Failure')
            expect(msg).toContain('connecting')
        })

        it('auto-cura do Sentinela envia preserveAuth=true para não apagar .clin-auth', () => {
            const sentinelContent = fs.readFileSync(
                path.join(process.cwd(), 'lib/whatsapp/clin-sentinel.ts'),
                'utf-8'
            )
            expect(sentinelContent).toContain('/clin/connect?preserveAuth=true')
            expect(sentinelContent).toContain('{ preserveAuth: true }')
        })

        it('connect/route.ts retorna HTTP 502 com detalhe real quando Railway devolve last_error sem QR', () => {
            const connectContent = fs.readFileSync(
                path.join(process.cwd(), 'app/api/clin-whatsapp/connect/route.ts'),
                'utf-8'
            )
            expect(connectContent).toContain('res.last_error')
            expect(connectContent).toContain('status: 502')
        })

        it('cron restart-whatsapp-bot nunca chama /clin/disconnect (evita logout automático) e usa /clin/soft-restart', () => {
            const cronContent = fs.readFileSync(
                path.join(process.cwd(), 'app/api/cron/restart-whatsapp-bot/route.ts'),
                'utf-8'
            )
            expect(cronContent).not.toContain('/clin/disconnect')
            expect(cronContent).toContain('/clin/soft-restart')
        })

        it('Sentinela 24/7 não interrompe QR Code em andamento nem martela /clin/connect sem sessão salva', () => {
            const sentinelContent = fs.readFileSync(
                path.join(process.cwd(), 'lib/whatsapp/clin-sentinel.ts'),
                'utf-8'
            )
            expect(sentinelContent).toContain('has_qr_code')
            expect(sentinelContent).toContain('has_saved_auth')
        })
    })
})
