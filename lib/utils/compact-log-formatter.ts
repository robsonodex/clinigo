/**
 * Formatador compacto de logs de servidor (1 linha por evento) para leitura limpa no Dozzle.
 * Intercepta exclusivamente a assinatura de saída do next-axiom (`prettyPrint`),
 * preservando todos os demais logs da aplicação intactos.
 */

export type CompactLogLevel = 'INFO' | 'WARN' | 'ERROR'

export interface CompactLogOutput {
    level: CompactLogLevel
    line: string
}

const NEXT_AXIOM_PREFIX_REGEX = /^\x1b\[\d+m%s\x1b\[0m - %s/
const HTTP_REPORT_MESSAGE_REGEX = /^(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+\S+\s+\d{3}\b/

function isAxiomHttpReportObject(obj: Record<string, unknown>): boolean {
    return typeof obj.path === 'string' && typeof obj.method === 'string' && typeof obj.statusCode === 'number'
}

function cleanInlineText(value: unknown, maxLen = 180): string {
    const cleaned = String(value ?? '')
        .replace(/[\r\n\t]+/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim()
    if (!cleaned) return ''
    return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 3)}...` : cleaned
}

function stripUrlOrigin(rawUrl: unknown): string {
    const str = cleanInlineText(rawUrl, 220)
    if (!str) return ''
    return str.replace(/^https?:\/\/[^/]+/, '')
}

// Rotas públicas cujo 401 sem credencial é tráfego esperado de varredura externa (sem custo de banco).
// Recusas com credencial inválida continuam visíveis via WARN emitido pela própria rota.
const EXPECTED_UNAUTHENTICATED_PATHS = ['/api/device/queue']

function isExpectedUnauthenticatedProbe(path: string, statusCode: number): boolean {
    if (statusCode !== 401) return false
    return EXPECTED_UNAUTHENTICATED_PATHS.some((prefix) => path === prefix || path.startsWith(`${prefix}?`))
}

function mapRawLevel(raw: string): CompactLogLevel {
    const lower = raw.trim().toLowerCase()
    if (lower === 'error' || lower === 'fatal') return 'ERROR'
    if (lower === 'warn' || lower === 'warning') return 'WARN'
    return 'INFO'
}

/**
 * Identifica o probe esperado de fallback Supabase Storage -> Cloudflare R2 em patient-documents,
 * evitando falso alarme vermelho (NoSuchKey) quando o arquivo legado reside no R2.
 */
export function isExpectedStorageFallbackNoise(
    endpoint: string,
    status: number,
    code?: string,
    message?: string
): boolean {
    if (status !== 400) return false
    if (!endpoint.includes('/storage/v1/object/sign/patient-documents/')) return false
    return code === 'NoSuchKey' || message === 'Object not found'
}

/**
 * Converte chamadas `prettyPrint` do next-axiom em 1 única linha concisa e colorível no Dozzle.
 * Retorna `null` para qualquer chamada comum de `console.log`.
 */
export function formatNextAxiomConsoleCall(args: unknown[]): CompactLogOutput | null {
    if (args.length < 3) return null
    if (typeof args[0] !== 'string' || typeof args[1] !== 'string' || typeof args[2] !== 'string') {
        return null
    }
    if (!NEXT_AXIOM_PREFIX_REGEX.test(args[0])) {
        return null
    }

    const rawLevel = args[1]
    const rawMessage = cleanInlineText(args[2], 180)
    const objArgs = args
        .slice(3)
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object' && !Array.isArray(item)))

    const httpReport = objArgs.find(isAxiomHttpReportObject)
    const fieldObjects = objArgs.filter((obj) => !isAxiomHttpReportObject(obj))

    // Caso 1: Relatório HTTP puro do withAxiomRouteHandler (sem ev.fields próprio)
    // Eventos filhos de request.log.* também carregam ev.request anexado pelo next-axiom;
    // exigir ausência de fieldObjects e assinatura de mensagem HTTP evita duplicar a linha HTTP
    // e preserva a mensagem real de erro/aviso no Caso 3.
    if (httpReport && fieldObjects.length === 0 && HTTP_REPORT_MESSAGE_REGEX.test(rawMessage)) {
        const statusCode = Number(httpReport.statusCode)
        const method = cleanInlineText(httpReport.method, 12).toUpperCase()
        const path = cleanInlineText(httpReport.path, 140)
        const level: CompactLogLevel =
            statusCode >= 500
                ? 'ERROR'
                : statusCode >= 400 && !isExpectedUnauthenticatedProbe(path, statusCode)
                    ? 'WARN'
                    : 'INFO'
        const duration =
            typeof httpReport.durationMs === 'number' ? `${Math.round(httpReport.durationMs)}ms` : '-'
        const host = cleanInlineText(httpReport.host || 'clinigo.app', 60)
        const ip = cleanInlineText(String(httpReport.ip || '').split(',')[0] || '-', 45)

        return {
            level,
            line: `${level} ${method} ${path} ${statusCode} (${duration}) | host=${host} | ip=${ip}`,
        }
    }

    // Caso 2: Erro estruturado do wrapper Supabase (`supabase_error`)
    if (rawMessage === 'supabase_error' && fieldObjects[0]) {
        const payload = fieldObjects[0]
        const status = Number(payload.status || 500)
        const level: CompactLogLevel = status >= 500 ? 'ERROR' : 'WARN'
        const code = cleanInlineText(payload.code || 'unknown', 40)
        const endpoint = stripUrlOrigin(payload.endpoint)
        const msg = cleanInlineText(payload.message || 'erro sem detalhe', 160)
        return {
            level,
            line: `${level} [SUPABASE] ${status} | code=${code} | ${endpoint} | ${msg}`,
        }
    }

    // Caso 3: Outros logs estruturados do next-axiom (`request.log.error('rota', { error })`)
    const level = mapRawLevel(rawLevel)
    if (fieldObjects.length === 0) {
        return {
            level,
            line: `${level} ${rawMessage}`,
        }
    }

    const parts: string[] = []
    for (const obj of fieldObjects) {
        for (const [key, val] of Object.entries(obj)) {
            if (val === undefined || val === null || val === '') continue
            if (key === 'startTime' || key === 'endTime' || key === 'userAgent' || key === 'region' || key === 'scheme') {
                continue
            }
            const formattedVal =
                typeof val === 'object'
                    ? cleanInlineText(JSON.stringify(val), 120)
                    : cleanInlineText(val, 140)
            if (formattedVal) {
                parts.push(`${key}=${formattedVal}`)
            }
        }
    }

    const suffix = parts.length > 0 ? ` | ${parts.join(' | ')}` : ''
    return {
        level,
        line: `${level} [${rawMessage}]${suffix}`,
    }
}

/**
 * Instala o formatador compacto 1-linha no ambiente servidor (idempotente).
 */
export function installCompactLogFormatter(): void {
    if (typeof window !== 'undefined' || typeof console === 'undefined') {
        return
    }
    const g = globalThis as Record<string, unknown>
    if (g.__clinigo_compact_logger_installed) {
        return
    }
    g.__clinigo_compact_logger_installed = true

    const originalLog = console.log.bind(console)
    const originalWarn = console.warn.bind(console)
    const originalError = console.error.bind(console)

    console.log = (...args: unknown[]) => {
        try {
            const formatted = formatNextAxiomConsoleCall(args)
            if (formatted) {
                if (formatted.level === 'ERROR') {
                    originalError(formatted.line)
                } else if (formatted.level === 'WARN') {
                    originalWarn(formatted.line)
                } else {
                    originalLog(formatted.line)
                }
                return
            }
        } catch {
            // Nunca interrompe logs caso ocorra entrada inesperada
        }
        originalLog(...args)
    }
}
