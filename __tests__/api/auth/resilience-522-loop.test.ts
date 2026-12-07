/**
 * @jest-environment node
 */

jest.mock('next-axiom', () => ({
    Logger: class MockLogger {
        error = jest.fn()
        warn = jest.fn()
        info = jest.fn()
        flush = jest.fn().mockResolvedValue(undefined)
    },
    withAxiomRouteHandler: (handler: any) => handler,
}))

const mockSignInWithPassword = jest.fn()
const mockCookieStore = {
    getAll: jest.fn(() => []),
    set: jest.fn(),
    delete: jest.fn(),
    get: jest.fn(),
}

jest.mock('next/headers', () => ({
    cookies: jest.fn(async () => mockCookieStore),
}))

jest.mock('@supabase/ssr', () => ({
    createServerClient: jest.fn(() => ({
        auth: {
            signInWithPassword: mockSignInWithPassword,
            signOut: jest.fn(),
        },
        from: jest.fn(),
    })),
}))

jest.mock('@/lib/services/single-session', () => ({
    registerSingleSession: jest.fn().mockResolvedValue({ sessionToken: 'tok-1' }),
    SESSION_COOKIE_NAME: 'clinigo_session',
    SESSION_COOKIE_OPTIONS: {},
}))

import { loggingFetch } from '@/lib/supabase-fetch'
import { POST as loginPOST } from '@/app/api/auth/login/route'
import {
    formatNextAxiomConsoleCall,
    isExpectedStorageFallbackNoise,
} from '@/lib/utils/compact-log-formatter'

describe('Resiliência contra 522/HTML do Supabase e falha em /api/auth/login', () => {
    const originalFetch = global.fetch

    beforeEach(() => {
        jest.clearAllMocks()
    })

    afterEach(() => {
        global.fetch = originalFetch
    })

    it('loggingFetch converte resposta Cloudflare 522 HTML (<!DOCTYPE) em JSON válido', async () => {
        global.fetch = jest.fn().mockResolvedValue(
            new Response('<!DOCTYPE html><html><title>522: Connection timed out</title></html>', {
                status: 522,
                statusText: 'Connection Timed Out',
                headers: { 'content-type': 'text/html; charset=UTF-8' },
            })
        ) as any

        const res = await loggingFetch('https://dlxakeejmyzhzdxzjgne.supabase.co/auth/v1/user')
        expect(res.status).toBe(522)
        expect(res.headers.get('content-type')).toContain('application/json')

        const body = await res.json()
        expect(body.code).toBe('supabase_gateway_timeout')
        expect(body.status).toBe(522)
    })

    it('loggingFetch converte HeadersTimeoutError em Response 504 JSON sem crashar', async () => {
        const timeoutErr: any = new TypeError('fetch failed')
        timeoutErr.cause = { code: 'UND_ERR_HEADERS_TIMEOUT' }
        global.fetch = jest.fn().mockRejectedValue(timeoutErr) as any

        const res = await loggingFetch('https://dlxakeejmyzhzdxzjgne.supabase.co/auth/v1/user')
        expect(res.status).toBe(504)
        const body = await res.json()
        expect(body.code).toBe('supabase_gateway_timeout')
    })

    it('POST /api/auth/login retorna 503 DATABASE_UNAVAILABLE quando Supabase retorna AuthUnknownError/522', async () => {
        mockSignInWithPassword.mockResolvedValue({
            data: { user: null, session: null },
            error: {
                name: 'AuthUnknownError',
                message: 'Unexpected token \'<\', "<!DOCTYPE "... is not valid JSON',
                status: undefined,
                __isAuthError: true,
            },
        })

        const req = new Request('https://clinigo.app/api/auth/login', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ email: 'admin@clinica.com', password: 'SecretPassword123' }),
        }) as any

        const res = await loginPOST(req)
        const json = await res.json()

        expect(res.status).toBe(503)
        expect(json.success).toBe(false)
        expect(json.error.code).toBe('DATABASE_UNAVAILABLE')
    })

    it('POST /api/auth/login mantém 401 INVALID_CREDENTIALS quando senha está realmente errada', async () => {
        mockSignInWithPassword.mockResolvedValue({
            data: { user: null, session: null },
            error: {
                name: 'AuthApiError',
                code: 'invalid_credentials',
                message: 'Invalid login credentials',
                status: 400,
            },
        })

        const req = new Request('https://clinigo.app/api/auth/login', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ email: 'admin@clinica.com', password: 'WrongPassword' }),
        }) as any

        const res = await loginPOST(req)
        const json = await res.json()

        expect(res.status).toBe(401)
        expect(json.error.code).toBe('INVALID_CREDENTIALS')
    })

    it('POST /api/auth/login retorna 400 INVALID_JSON (e não 500) quando o body JSON é inválido', async () => {
        const req = new Request('https://clinigo.app/api/auth/login', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: '{invalid json',
        }) as any

        const res = await loginPOST(req)
        const json = await res.json()

        expect(res.status).toBe(400)
        expect(json.success).toBe(false)
        expect(json.error.code).toBe('INVALID_JSON')
    })

    it('compacta logs HTTP do next-axiom em 1 linha com nível INFO/WARN/ERROR por statusCode', () => {
        const okLog = formatNextAxiomConsoleCall([
            '\x1b[32m%s\x1b[0m - %s %o',
            'info',
            'GET /api/documents 200 in 73ms',
            {
                startTime: 1796669057525,
                endTime: 1796669057598,
                path: '/api/documents',
                method: 'GET',
                host: 'clinigo.app',
                userAgent: 'Mozilla/5.0',
                scheme: 'https',
                ip: '179.160.114.21',
                region: '',
                details: undefined,
                statusCode: 200,
                durationMs: 73,
            },
        ])
        expect(okLog).toEqual({
            level: 'INFO',
            line: 'INFO GET /api/documents 200 (73ms) | host=clinigo.app | ip=179.160.114.21',
        })

        const warnLog = formatNextAxiomConsoleCall([
            '\x1b[32m%s\x1b[0m - %s %o',
            'info',
            'POST /api/auth/login 403 in 249ms',
            {
                path: '/api/auth/login',
                method: 'POST',
                host: 'clinigo.app',
                ip: '200.217.28.226',
                statusCode: 403,
                durationMs: 249,
            },
        ])
        expect(warnLog).toEqual({
            level: 'WARN',
            line: 'WARN POST /api/auth/login 403 (249ms) | host=clinigo.app | ip=200.217.28.226',
        })

        const errLog = formatNextAxiomConsoleCall([
            '\x1b[31m%s\x1b[0m - %s %o',
            'error',
            'GET /api/appointments 500 in 812ms',
            {
                path: '/api/appointments',
                method: 'GET',
                host: 'clinigo.app',
                ip: '179.160.114.21',
                statusCode: 500,
                durationMs: 812,
            },
        ])
        expect(errLog).toEqual({
            level: 'ERROR',
            line: 'ERROR GET /api/appointments 500 (812ms) | host=clinigo.app | ip=179.160.114.21',
        })

        const supaErr = formatNextAxiomConsoleCall([
            '\x1b[31m%s\x1b[0m - %s %o',
            'error',
            'supabase_error',
            {
                status: 500,
                endpoint: 'https://db.clinigo.app/rest/v1/appointments',
                code: 'PGRST116',
                message: 'Falha ao consultar',
            },
        ])
        expect(supaErr).toEqual({
            level: 'ERROR',
            line: 'ERROR [SUPABASE] 500 | code=PGRST116 | /rest/v1/appointments | Falha ao consultar',
        })

        // Chamada comum de console.log não é alterada
        expect(formatNextAxiomConsoleCall(['INFO [LOGIN] clinica="Exemplo"'])).toBeNull()
    })

    it('ignora falso alarme NoSuchKey no fallback patient-documents sem ocultar erros reais', () => {
        expect(
            isExpectedStorageFallbackNoise(
                'https://db.clinigo.app/storage/v1/object/sign/patient-documents/clinic/patient/doc.pdf',
                400,
                'NoSuchKey',
                'Object not found'
            )
        ).toBe(true)

        expect(
            isExpectedStorageFallbackNoise(
                'https://db.clinigo.app/rest/v1/patients',
                400,
                'PGRST205',
                'Table not found'
            )
        ).toBe(false)

        expect(
            isExpectedStorageFallbackNoise(
                'https://db.clinigo.app/storage/v1/object/sign/patient-documents/clinic/patient/doc.pdf',
                500,
                'InternalError',
                'Storage down'
            )
        ).toBe(false)
    })
})

