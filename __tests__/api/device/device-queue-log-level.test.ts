import fs from 'node:fs'
import path from 'node:path'
import { formatNextAxiomConsoleCall } from '@/lib/utils/compact-log-formatter'

function httpReport(reqPath: string, statusCode: number) {
    return formatNextAxiomConsoleCall([
        '\x1b[32m%s\x1b[0m - %s %o',
        'info',
        `GET ${reqPath} ${statusCode} in 1ms`,
        {
            path: reqPath,
            method: 'GET',
            host: 'clinigo.app',
            ip: '203.0.113.10',
            statusCode,
            durationMs: 1,
        },
    ])
}

describe('Nivel de log do 401 sem credencial em /api/device/queue', () => {
    test('rebaixa 401 de /api/device/queue para INFO (varredura externa esperada)', () => {
        expect(httpReport('/api/device/queue', 401)).toEqual({
            level: 'INFO',
            line: 'INFO GET /api/device/queue 401 (1ms) | host=clinigo.app | ip=203.0.113.10',
        })
    })

    test('mantem WARN para outros status 4xx em /api/device/queue', () => {
        expect(httpReport('/api/device/queue', 403)?.level).toBe('WARN')
        expect(httpReport('/api/device/queue', 429)?.level).toBe('WARN')
    })

    test('mantem WARN para 401 em outras rotas, inclusive prefixos semelhantes', () => {
        expect(httpReport('/api/auth/login', 401)?.level).toBe('WARN')
        expect(httpReport('/api/device/checkin/start', 401)?.level).toBe('WARN')
        expect(httpReport('/api/device/queue-admin', 401)?.level).toBe('WARN')
    })

    test('mantem ERROR para 5xx em /api/device/queue', () => {
        expect(httpReport('/api/device/queue', 500)?.level).toBe('ERROR')
    })

    test('rota emite WARN proprio para token invalido ou revogado sem registrar o token', () => {
        const source = fs.readFileSync(path.join(process.cwd(), 'app/api/device/queue/route.ts'), 'utf8')
        expect(source).toContain('WARN [DEVICE_QUEUE] 401')
        expect(source).toContain('INVALID_OR_REVOKED_TOKEN')
        const warnLines = source.split(/\r?\n/).filter((line) => line.includes('[DEVICE_QUEUE]'))
        for (const line of warnLines) {
            expect(line).not.toContain('deviceToken')
        }
    })

    test('nao duplica linha HTTP quando evento request.log.error tambem carrega objeto request do next-axiom', () => {
        const childErr = formatNextAxiomConsoleCall([
            '\x1b[31m%s\x1b[0m - %s %o %o',
            'error',
            'health-insurances',
            { error: 'Não autorizado' },
            {
                path: '/api/health-insurances',
                method: 'GET',
                host: 'clinigo.app',
                ip: '203.0.113.10',
                statusCode: 401,
                durationMs: 11,
            },
        ])

        expect(childErr).toEqual({
            level: 'ERROR',
            line: 'ERROR [health-insurances] | error=Não autorizado',
        })
    })
})
