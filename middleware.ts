/**
 * CliniGo - Consolidated Middleware
 * Tripartite Architecture: Paciente, Médico, Clínica, Super Admin
 * 
 * Uses jose for JWT validation
 */
import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { jwtVerify } from 'jose'
import { ROUTE_MIN_PLAN } from '@/lib/constants/route-features'
import { type PlanType } from '@/lib/constants/plans'
import {
    evaluateDashboardPageAccess,
    isSuperAdminOnlyRoute,
    matchesRoutePrefix,
} from '@/lib/constants/dashboard-rbac'
import { verifySupabaseToken } from '@/lib/auth/verify-token'
import { loggingFetch } from '@/lib/supabase-fetch'
import { isBlockedScannerProbe, isSuspiciousServerActionHeader } from '@/lib/public/clinic-slug-guard'
import { getClinicBlockedRedirectPath, isClinicEffectivelyBlocked, isClinicTerminated, isClinicTrialExpired } from '@/lib/auth/clinic-lockdown'
import { formatClinicAuditLabel, sanitizeAuditField } from '@/lib/utils/clinic-location'

// Route to feature_key mapping for custom permission overrides
const ROUTE_TO_FEATURE_KEY: Record<string, string> = {
    '/dashboard/financial/payroll': 'repasse_medico',
    '/dashboard/financial/dre': 'dre',
    '/dashboard/financial/audit': 'auditoria',
    '/dashboard/crm': 'fluxomed',
    '/dashboard/whatsapp': 'whatsapp',
    '/dashboard/automacao': 'automacao',
    '/dashboard/importacao': 'importacao',
    '/dashboard/tiss': 'faturamento_tiss',
    '/dashboard/grupos': 'minha_clinica',
    '/dashboard/terapia/retencao': 'bi_terapia',
    '/dashboard/terapia/desfechos': 'bi_terapia',
    '/dashboard/terapia/risco-evasao': 'bi_terapia',
    '/dashboard/terapia/aderencia': 'bi_terapia',
    '/dashboard/terapia/carga-trabalho': 'bi_terapia',
    '/dashboard/terapia/supervisao': 'supervisao',
    '/dashboard/terapia/encaminhamentos': 'encaminhamentos',
    '/dashboard/terapia/demografico': 'bi_terapia',
    '/dashboard/terapia/receita-modalidade': 'bi_terapia',
    '/dashboard/terapia/sazonalidade': 'bi_terapia',
    '/dashboard/terapia/nps': 'bi_terapia',
    '/api/payroll': 'repasse_medico',
    '/api/crm': 'fluxomed',
    '/api/whatsapp': 'whatsapp',
    '/api/tiss': 'faturamento_tiss',
    '/api/supervision': 'supervisao',
    '/api/referrals': 'encaminhamentos',
    '/api/reports/retention': 'bi_terapia',
    '/api/reports/discharge': 'bi_terapia',
    '/api/reports/adherence': 'bi_terapia',
    '/api/reports/therapist-workload': 'bi_terapia',
    '/api/reports/demographics': 'bi_terapia',
    '/api/reports/modality-revenue': 'bi_terapia',
    '/api/reports/seasonality': 'bi_terapia',
    '/api/patients/evasion-risk': 'bi_terapia',
    '/api/nps': 'bi_terapia',
    '/api/groups': 'minha_clinica',
    '/api/integrations': 'integracoes',
}

// ============================================
// CONFIGURATION
// ============================================

const JWT_SECRET = new TextEncoder().encode(
    process.env.JWT_SECRET || 'clinigo-patient-portal-secret-key-2026'
)

// Super Admin email whitelist from env
const SUPER_ADMIN_EMAILS = (
    process.env.SUPER_ADMIN_EMAILS || 'robsonfenriz@gmail.com,contato@clinigo.app'
).split(',').map(e => e.trim().toLowerCase())

// Legacy single email support
const MASTER_ADMIN_EMAIL = SUPER_ADMIN_EMAILS[0]

// Headers internos injetados exclusivamente pelo middleware — nunca confiar em valores enviados pelo cliente
const INTERNAL_AUTH_HEADERS = [
    'x-user-id',
    'x-user-role',
    'x-user-email',
    'x-clinic-id',
    'x-plan-type',
    'x-clinic-profile',
    'x-impersonation-active',
    'x-impersonation-clinic-name',
    'x-patient-id',
    'x-patient-name',
    'x-middleware-full',
] as const

function createSanitizedHeaders(request: NextRequest): Headers {
    const cleanHeaders = new Headers(request.headers)
    for (const headerName of INTERNAL_AUTH_HEADERS) {
        cleanHeaders.delete(headerName)
    }
    return cleanHeaders
}

function nextSanitized(request: NextRequest): NextResponse {
    return NextResponse.next({
        request: {
            headers: createSanitizedHeaders(request),
        },
    })
}

function maskEmailForAuditLog(email?: string | null): string {
    if (!email || !email.includes('@')) return 'redacted'
    const [local, domain] = email.split('@')
    if (!local) return `***@${domain}`
    return `${local.slice(0, 2)}***@${domain}`
}

// Rotas de diagnóstico/debug — bloqueadas com 404 em produção
const DEBUG_PROBE_PREFIXES = [
    '/api/debug/',
    '/api/debug-appt',
    '/api/debug-doctor',
    '/api/debug-appointment',
    '/api/debug-user',
    '/api/debug-clinic',
    '/api/probe',
    '/api/doctors/probe',
    '/api/doctors/static-test',
    '/api/appointments/test/',
    '/api/appointments/test-static',
    '/api/partners/test-dashboard',
    '/api/ops/test-log',
    '/apitest',
]

// Public routes that don't require any authentication
const PUBLIC_ROUTES = [
    '/api/health', // Health check público para monitores externos (UptimeRobot, Sentry, etc.)
    '/api/appointments-list', // Moved list/create endpoint (POST public, GET auth)
    '/api/appointments', // Agendamento público (somente POST na raiz; subrotas exigem autenticação)
    '/api/appointments/available-slots',
    '/api/payments/webhook',
    '/api/billing/webhook', // Mercado Pago webhook - CRITICAL for payment confirmation
    '/api/billing/create-preference', // Create payment preference
    '/api/billing/create-subscription', // Create subscription
    '/api/auth/login',
    '/api/auth/register',
    '/api/auth/pre-register', // Self-registration with Banco Inter boleto - public for new clinics
    '/api/auth/boleto-pdf', // Boleto PDF download for registration - public
    '/api/auth/forgot-password', // Recuperação de senha pública
    '/api/auth/reset-password', // Redefinição de senha pública via token
    '/api/auth/activate-account', // Ativação pública de conta via token
    '/api/webhooks/bancointer', // Banco Inter webhook - CRITICAL for payment confirmation
    '/api/doctors', // Apenas GET liberado na verificação abaixo (nunca POST/PATCH/DELETE)
    '/api/clinics/by-slug/', // Public clinic lookup by slug for booking pages
    '/api/patient/auth',
    '/api/marketplace',
    '/api/aia/triage',
    '/api/plans', // New public plans API
    '/api/video/validate-token', // Patient video room access via token link
    '/api/partners/register', // Partner registration - public for new affiliates
    '/api/qr/', // QR Code images for email - dynamic route (legacy)
    '/api/qr', // QR Code images for email - query parameter route
    '/api/checkin/pre-checkin', // Pre-checkin submission (public)
    '/api/checkin/ocr', // OCR processing for documents (public)
    '/api/checkin/validate', // QR Code validation (public)
    '/api/checkin/verify', // QR Code verification (public)
    '/api/checkin/face-recognize', // Totem facial check-in (public)
    '/api/checkin/face-confirm', // Totem facial confirmation (public)
    '/partners/login', // Partner login page
    '/partners/register', // Partner registration page
    '/m/login', // PWA mobile login page
    '/api/chatbot', // Chatbot API - chamado pelo bot Railway sem auth cookies (tem rate limiting próprio)
    '/api/cron/', // Cron jobs - chamados pelo pg_cron do Supabase sem auth cookies (autenticação própria via CRON_SECRET)
    '/api/totem/', // Totem public APIs - gate de plano feito internamente na rota
    '/api/consulting-rooms', // Public TV panel access (controlled by clinicId param)
    '/api/reception/queue', // Public TV panel access (PII oculto quando não autenticado)
    '/api/device/', // Dispositivos pareados - autenticacao via header x-clinigo-device-token
    '/api/reception/pin-login', // Login temporario por PIN no terminal da recepcao (exige device_token)
    '/api/public/intake/', // Pre-cadastro public APIs (sem login para pacientes)
]


// Patient portal routes (JWT auth, separate from Supabase)
const PATIENT_PORTAL_ROUTES = [
    '/paciente/meu-painel',
    '/paciente/historico',
    '/paciente/agendar',
    '/api/patient/profile',
    '/api/patient/appointments',
    '/api/patient/history',
    '/api/patient/evolutions',
    '/api/patient/documents',
]

// Role-protected API routes
const ROLE_PROTECTED_ROUTES: Record<string, string[]> = {
    '/api/clinics': ['SUPER_ADMIN', 'CLINIC_ADMIN', 'RECEPTIONIST'], // CLINIC_ADMIN e RECEPTIONIST podem ver/atualizar dados da própria clínica
    '/api/crm/pipelines': ['SUPER_ADMIN', 'CLINIC_ADMIN'], // Gestão de múltiplos funis (criar, editar, arquivar, duplicar)
    '/api/crm/pipeline-cards': ['SUPER_ADMIN', 'CLINIC_ADMIN', 'RECEPTIONIST', 'DOCTOR'], // Movimentação e interação com cards do Kanban
    '/api/crm': ['SUPER_ADMIN', 'CLINIC_ADMIN'], // FluxoMed CRM e Pipeline exclusivo de Administradores
    '/api/admin': ['SUPER_ADMIN'],
    '/api/ai/predict-diagnosis': ['DOCTOR', 'CLINIC_ADMIN', 'SUPER_ADMIN'],
    '/api/tiss/settings': ['SUPER_ADMIN', 'CLINIC_ADMIN'],
    '/api/tiss': ['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL', 'RECEPTIONIST'],
    '/api/health-insurances': ['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL', 'RECEPTIONIST'],
    '/api/health-insurance-plans': ['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL', 'RECEPTIONIST'],
    '/api/insurance': ['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL', 'RECEPTIONIST'],
    '/api/intake': ['SUPER_ADMIN', 'CLINIC_ADMIN', 'RECEPTIONIST'], // Pré-cadastros: apenas admin e recepção
    '/api/tasks': ['SUPER_ADMIN', 'CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'STAFF'], // Módulo de tarefas e projetos
}

// ============================================
// JWT VERIFICATION FOR PATIENTS
// ============================================

async function verifyPatientToken(request: NextRequest) {
    try {
        const token = request.cookies.get('patient_token')?.value
        if (!token) return null

        const { payload } = await jwtVerify(token, JWT_SECRET)
        if (payload.type !== 'patient') return null

        return payload as { sub: string; cpf: string; name: string; type: 'patient' }
    } catch {
        return null
    }
}

// ============================================
// SUPABASE CLIENT FOR AUTH
// ============================================

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://db.clinigo.app'
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''

// Silencia ruído de falsos positivos do SDK GoTrue/Supabase quando sessões antigas são rotacionadas
if (typeof console !== 'undefined' && !(globalThis as any).__clinigo_auth_logger_patched) {
    ; (globalThis as any).__clinigo_auth_logger_patched = true
    const originalConsoleError = console.error.bind(console)
    console.error = (...args: any[]) => {
        const firstArg = args[0]
        const isAuthNoise =
            firstArg?.code === 'refresh_token_not_found' ||
            firstArg?.code === 'refresh_token_already_used' ||
            (typeof firstArg === 'object' && firstArg?.__isAuthError && (firstArg?.code === 'refresh_token_not_found' || firstArg?.code === 'refresh_token_already_used')) ||
            (typeof firstArg === 'string' && (firstArg.includes('Refresh Token Not Found') || firstArg.includes('refresh_token_not_found') || firstArg.includes('Already Used'))) ||
            (firstArg instanceof Error && (firstArg.message.includes('Refresh Token Not Found') || firstArg.message.includes('refresh_token_not_found') || firstArg.message.includes('Already Used')))

        if (isAuthNoise) {
            return
        }
        originalConsoleError(...args)
    }
}

function createSupabaseClient(request: NextRequest) {
    const response = nextSanitized(request)

    const supabase = createServerClient(
        SUPABASE_URL,
        SUPABASE_ANON_KEY,
        {
            global: { fetch: loggingFetch },
            cookies: {
                getAll() {
                    return request.cookies.getAll().map((cookie: { name: string; value: string }) => ({
                        name: cookie.name,
                        value: cookie.value,
                    }))
                },
                setAll(cookies: Array<{ name: string; value: string; options?: Record<string, unknown> }>) {
                    cookies.forEach(({ name, value, options }) => {
                        request.cookies.set(name, value)
                        response.cookies.set(name, value, options)
                    })
                },
            },
        }
    )

    return { supabase, response }
}

// ============================================
// MAINTENANCE MODE — in-memory cache (300s TTL)
// ============================================

let _maintenanceCache: { value: boolean; expiresAt: number } | null = null

// ============================================
// SESSION VALIDATION CACHE (60s TTL)
// Prevents race conditions of Supabase auth token rotation in rapid API/polling requests
// ============================================

const _sessionCache = new Map<string, {
    user: any;
    expiresAt: number;
    cookiesToSet: Array<{ name: string; value: string; options?: any }>;
}>()

// ============================================
// RBAC & CLINIC STATUS CACHES (60s TTL)
// Reduces PostgREST requests to users and clinics tables by > 90%
// ============================================
const _userProfileCache = new Map<string, { role: string; clinic_id?: string; is_coordinator?: boolean; full_name?: string | null; expiresAt: number }>()
const _clinicStatusCache = new Map<string, { data: any; expiresAt: number }>()
const _activityLogThrottle = new Map<string, number>()

async function checkMaintenanceMode(request: NextRequest): Promise<boolean> {
    // Modo de manutenção controlado estritamente via variável de ambiente no edge middleware
    // Nunca realiza chamadas de rede externas para evitar timeouts de 25s (504 MIDDLEWARE_INVOCATION_TIMEOUT)
    return process.env.MAINTENANCE_MODE === 'true'
}

// ============================================
// MAIN MIDDLEWARE
// ============================================

export async function middleware(request: NextRequest) {
    const { pathname, hostname } = request.nextUrl

    // ----------------------------------------
    // WWW REDIRECT (Fix CORS)
    // ----------------------------------------
    if (hostname.startsWith('www.')) {
        const newUrl = new URL(request.url)
        newUrl.hostname = hostname.replace('www.', '')
        return NextResponse.redirect(newUrl)
    }

    // ----------------------------------------
    // DEBUG & PROBE SHIELD IN PRODUCTION (Zero exposure of diagnostic routes)
    // ----------------------------------------
    if (
        process.env.NODE_ENV === 'production' &&
        DEBUG_PROBE_PREFIXES.some(prefix => pathname === prefix || pathname.startsWith(prefix))
    ) {
        return new NextResponse('Not Found', { status: 404 })
    }

    // ----------------------------------------
    // PREFETCH & OPTIONS IGNORE (Segurança: nunca bypassar /api, /dashboard, /system-master-hub ou métodos mutáveis)
    // ----------------------------------------
    if (request.method === 'OPTIONS') {
        return nextSanitized(request)
    }

    const isProtectedPrefetchTarget =
        pathname.startsWith('/api') ||
        pathname.startsWith('/api-v2') ||
        pathname.startsWith('/dashboard') ||
        pathname.startsWith('/system-master-hub') ||
        pathname.startsWith('/partners')

    if (
        request.method === 'GET' &&
        !isProtectedPrefetchTarget &&
        (
            request.headers.get('purpose') === 'prefetch' ||
            request.headers.get('x-purpose') === 'prefetch' ||
            request.headers.get('next-router-prefetch') !== null
        )
    ) {
        return nextSanitized(request)
    }

    // ----------------------------------------
    // BOT & VULNERABILITY SCANNER SHIELD (Zero Supabase / Zero Function CPU)
    // Bloqueia sondas automatizadas (.env, .php, .sql, wp-admin, xmlrpc, nuclei, etc.)
    // diretamente na borda com 404 cacheável.
    // ----------------------------------------
    if (isBlockedScannerProbe(pathname) || isSuspiciousServerActionHeader(request.headers.get('next-action'))) {
        return new NextResponse('Not Found', {
            status: 404,
            headers: {
                'Cache-Control': 'public, max-age=86400',
            },
        })
    }

    // ----------------------------------------
    // OPTIMIZATION: BYPASS AUTH & FAST ROUTES (sempre sanitizando headers internos x-*)
    // ----------------------------------------
    const AUTH_API_ROUTES = [
        '/api/auth/login',
        '/api/auth/register',
        '/api/auth/reset-password',
        '/api/auth/callback',
        '/api/auth/session/validate'
    ]

    const FAST_BYPASS_ROUTES = [
        '/api/health',
        '/api/payments/webhook',
        '/api/billing/webhook',
        '/api/webhooks',
        '/api/chatbot',
        '/api/cron/',
        '/api/send-email',
    ]

    if (
        AUTH_API_ROUTES.some(route => matchesRoutePrefix(pathname, route)) ||
        FAST_BYPASS_ROUTES.some(route => matchesRoutePrefix(pathname, route))
    ) {
        return nextSanitized(request)
    }

    const STATIC_PUBLIC_ROUTES = [
        '/',
        '/site',
        '/sobre',
        '/planos',
        '/comparativo',
        '/ferramentas',
        '/termos',
        '/privacidade',
        '/public-templates',
        '/contato',
        '/trial',
        '/registro',
        '/terminal',
        '/clinica',
        '/medico',
        '/cadastro',
        '/recuperar-senha',
        '/redefinir-senha',
        '/ativar-conta',
        '/login',
        '/entrar',
        '/conta-bloqueada',
        '/paciente',
        '/paciente/entrar',
        '/paciente/registro',
        '/buscar',
        '/pagamento-pendente',
        '/pagamento-expirado',
        '/m/login',
        '/partners/login',
        '/partners/register',
    ]

    const isPublicPage =
        STATIC_PUBLIC_ROUTES.includes(pathname) ||
        pathname.startsWith('/solucoes/') ||
        pathname.startsWith('/comparativo/') ||
        pathname.startsWith('/ferramentas/') ||
        pathname.startsWith('/blog/') ||
        pathname.startsWith('/totem') ||
        pathname.startsWith('/painel-tv') ||
        pathname.startsWith('/video/') ||
        pathname.startsWith('/assinar/') ||
        pathname.startsWith('/familia/') ||
        pathname.startsWith('/pre-cadastro/') ||
        pathname.startsWith('/apresentacao/') ||
        pathname.startsWith('/paciente/entrar') ||
        pathname.startsWith('/paciente/registro') ||
        pathname.startsWith('/recuperar-senha') ||
        pathname.startsWith('/redefinir-senha') ||
        pathname.startsWith('/ativar-conta') ||
        pathname.match(/^\/[^/]+\/agendar/)

    // Proteção de Totem e Painel TV por clinicId: bloqueia clínicas encerradas/desativadas
    const publicClinicSurfaceMatch = pathname.match(/^\/(totem|painel-tv)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i)
    if (publicClinicSurfaceMatch) {
        const surfaceClinicId = publicClinicSurfaceMatch[2]
        const nowSurface = Date.now()
        let surfaceClinic: any = null
        const cachedSurface = _clinicStatusCache.get(surfaceClinicId)
        if (cachedSurface && nowSurface < cachedSurface.expiresAt) {
            surfaceClinic = cachedSurface.data
        } else {
            const { supabase: surfaceSb } = createSupabaseClient(request)
            const surfaceRes: any = await surfaceSb
                .from('clinics')
                .select('is_active, scheduled_block_at, block_type, manual_unlock_only')
                .eq('id', surfaceClinicId)
                .maybeSingle()
            if (surfaceRes?.data) {
                surfaceClinic = surfaceRes.data
                _clinicStatusCache.set(surfaceClinicId, {
                    data: surfaceClinic,
                    expiresAt: nowSurface + 60_000,
                })
            }
        }
        if (surfaceClinic && isClinicEffectivelyBlocked(surfaceClinic, nowSurface)) {
            return NextResponse.redirect(new URL(getClinicBlockedRedirectPath(surfaceClinic), request.url))
        }
    }

    // Bypass imediato para qualquer rota pública (zero chamadas de rede ou DB, sempre com headers sanitizados)
    if (isPublicPage) {
        return nextSanitized(request)
    }

    if (
        pathname.startsWith('/_next') ||
        pathname.startsWith('/api/public') ||
        pathname.startsWith('/pre-cadastro/') ||
        (!pathname.startsWith('/api') && !pathname.startsWith('/api-v2') && !pathname.startsWith('/dashboard') && !pathname.startsWith('/system-master-hub') && pathname.includes('.')) ||
        pathname === '/favicon.ico'
    ) {
        return nextSanitized(request)
    }

    // ----------------------------------------
    // SHARED SUPABASE CLIENT (single instance for entire middleware)
    // Prevents duplicate getUser() calls that cause token refresh race conditions.
    // With Supabase refresh token rotation, a second getUser() on a separate client
    // would fail because the first call already consumed the refresh token,
    // but its response (with new cookies) was discarded — causing random logouts
    // on Super Admin pages (e.g., WhatsApp QR Code polling page).
    // Uses a short-lived memory cache to prevent race conditions during rapid concurrent requests.
    // ----------------------------------------
    const { supabase, response } = createSupabaseClient(request)

    const supabaseCookiesKey = request.cookies.getAll()
        .filter(c => c.name.includes('auth-token') || c.name.includes('supabase'))
        .map(c => `${c.name}:${c.value}`)
        .join('|')

    // Helper para prevenir que queries externas no Edge Middleware travem por mais de 2.5s (limite de segurança contra 504)
    async function withTimeout<T>(promise: PromiseLike<T>, ms: number, fallback: T): Promise<T> {
        let timer: any
        const timeoutPromise = new Promise<T>((resolve) => {
            timer = setTimeout(() => resolve(fallback), ms)
        })
        return Promise.race([Promise.resolve(promise), timeoutPromise]).finally(() => {
            if (timer) clearTimeout(timer)
        })
    }

    let user: any = null
    const now = Date.now()

    // OTIMIZAÇÃO CRÍTICA SUPABASE/VERCEL:
    // Se a requisição não possui nenhum cookie de sessão do Supabase, o usuário é ANÔNIMO.
    if (!supabaseCookiesKey) {
        user = null
    } else {
        // 1. Verificação Criptográfica Local de JWT (Zero ida ao servidor de Auth)
        const local = await verifySupabaseToken(request)

        if (local.user && !local.needsRefresh) {
            // Token válido e com mais de 60s de vida: verificado localmente sem rede
            user = local.user
        } else {
            // 2. Token expirando em <= 60s, expirado ou precisa de refresh
            const cachedSession = _sessionCache.get(supabaseCookiesKey)

            if (cachedSession && now < cachedSession.expiresAt) {
                user = cachedSession.user
                cachedSession.cookiesToSet.forEach((cookie) => {
                    response.cookies.set(cookie)
                })
            } else {
                // Timeout de segurança de 2500ms para evitar 504 MIDDLEWARE_INVOCATION_TIMEOUT em caso de instabilidade do Supabase
                const authResult = await withTimeout(
                    supabase.auth.getUser(),
                    2500,
                    { data: { user: (local.user as any) || null } }
                )
                user = authResult?.data?.user || local.user || null

                const cookiesToSet: Array<any> = []
                response.cookies.getAll().forEach((c: any) => {
                    cookiesToSet.push(c)
                })

                if (user) {
                    _sessionCache.set(supabaseCookiesKey, {
                        user,
                        expiresAt: now + 60000, // 60s TTL
                        cookiesToSet
                    })
                }

                // Clean up cache to prevent memory leaks
                if (_sessionCache.size > 500) {
                    for (const [key, val] of _sessionCache.entries()) {
                        if (Date.now() >= val.expiresAt) {
                            _sessionCache.delete(key)
                        }
                    }
                }
            }
        }
    }

    // ----------------------------------------
    // SUPER ADMIN PROTECTION (Hidden routes)
    // ----------------------------------------
    const isSuperAdminRoute = isSuperAdminOnlyRoute(pathname)

    if (isSuperAdminRoute) {
        if (!user) {
            return new NextResponse('Not Found', { status: 404 })
        }

        // Check if email is in whitelist (Master Admin)
        const isWhitelisted = SUPER_ADMIN_EMAILS.includes((user.email || '').toLowerCase())

        if (!isWhitelisted) {
            // If not whitelisted, check DB role
            let profileRole: string | null = null
            const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
            if (serviceKey) {
                try {
                    const res = await withTimeout(
                        fetch(`${SUPABASE_URL}/rest/v1/users?select=role&id=eq.${user.id}`, {
                            headers: {
                                apikey: serviceKey,
                                Authorization: `Bearer ${serviceKey}`,
                            },
                        }),
                        2000,
                        null
                    )
                    if (res && res.ok) {
                        const rows = await res.json()
                        if (Array.isArray(rows) && rows.length > 0) {
                            profileRole = rows[0].role
                        }
                    }
                } catch {
                    profileRole = null
                }
            }

            if (!profileRole) {
                const { data: profile } = await supabase
                    .from('users')
                    .select('role')
                    .eq('id', user.id)
                    .single()
                profileRole = profile?.role || null
            }

            if (profileRole !== 'SUPER_ADMIN') {
                return new NextResponse('Not Found', { status: 404 })
            }
        }
    }

    // ----------------------------------------
    // MAINTENANCE MODE CHECK (cached, 60s TTL)
    // ----------------------------------------
    // Skip: Super Admin routes, public API routes, auth routes, static, /manutencao itself
    const MAINTENANCE_EXEMPT = [
        '/manutencao',
        '/login',
        '/api/auth',
        '/api/public',
        '/api/super-admin',
        '/system-master-hub',
        '/api/webhooks',
        '/api/billing/webhook',
        '/api/payments/webhook',
    ]

    const isMaintenanceExempt = isSuperAdminRoute ||
        MAINTENANCE_EXEMPT.some(route => pathname.startsWith(route))

    if (!isMaintenanceExempt) {
        const isMaintenanceActive = await checkMaintenanceMode(request)
        if (isMaintenanceActive) {
            // API routes get 503
            if (pathname.startsWith('/api/')) {
                return NextResponse.json(
                    { error: 'Sistema em manutenção', code: 'MAINTENANCE_MODE' },
                    { status: 503 }
                )
            }
            // Pages redirect to /manutencao
            return NextResponse.redirect(new URL('/manutencao', request.url))
        }
    }

    // ----------------------------------------
    // PATIENT PORTAL (JWT Auth)
    // ----------------------------------------
    const isPatientRoute = PATIENT_PORTAL_ROUTES.some(route => pathname.startsWith(route))
    const isPatientAuthRoute = pathname.startsWith('/api/patient/auth')
    const isPatientPublicPage = pathname === '/paciente/entrar' || pathname === '/paciente/registro'

    if (isPatientRoute && !isPatientAuthRoute && !isPatientPublicPage) {
        const patient = await verifyPatientToken(request)

        if (!patient) {
            if (!pathname.startsWith('/api')) {
                return NextResponse.redirect(new URL('/paciente/entrar', request.url))
            }
            return NextResponse.json(
                { error: 'Não autorizado', code: 'PATIENT_UNAUTHORIZED' },
                { status: 401 }
            )
        }

        // Check clinic status and trial expiration for patients
        const { supabase: patientSupabase } = createSupabaseClient(request)
        const { data: patientData, error: patientError } = await patientSupabase
            .from('patients')
            .select('clinic_id, clinics(is_active, approval_status, trial_ends_at)')
            .eq('id', patient.sub)
            .single()

        if (patientError || !patientData) {
            console.error('[MIDDLEWARE:PATIENT] Erro ao buscar dados da clínica do paciente:', patientError)
            return NextResponse.json(
                { error: 'Não autorizado ou clínica não encontrada', code: 'CLINIC_NOT_FOUND' },
                { status: 401 }
            )
        }

        const clinic = Array.isArray(patientData.clinics)
            ? patientData.clinics[0]
            : patientData.clinics

        if (!clinic || !clinic.is_active) {
            if (!pathname.startsWith('/api')) {
                return NextResponse.redirect(new URL('/conta-bloqueada', request.url))
            }
            return NextResponse.json(
                { error: 'Clínica inativa', code: 'CLINIC_INACTIVE' },
                { status: 403 }
            )
        }

        // TRIAL EXPIRATION CHECK FOR PATIENTS (corte automático na virada do dia BRT)
        if (isClinicTrialExpired(clinic)) {
            if (!pathname.startsWith('/api')) {
                return NextResponse.redirect(new URL('/paciente/entrar?error=trial_expired', request.url))
            }
            return NextResponse.json(
                {
                    error: 'Período de teste expirado',
                    code: 'TRIAL_EXPIRED',
                    redirect_url: '/paciente/entrar?error=trial_expired'
                },
                { status: 402 }
            )
        }

        // Set patient headers apenas nos request headers downstream (nunca expor na response pública)
        const patientHeaders = createSanitizedHeaders(request)
        patientHeaders.set('x-patient-id', patient.sub)
        patientHeaders.set('x-patient-name', patient.name)
        return NextResponse.next({
            request: {
                headers: patientHeaders,
            },
        })
    }

    // ----------------------------------------
    // PARTNER ROUTES (PARTNER role bypass)
    // Parceiros não têm registro na tabela 'users',
    // então bypass da verificação de perfil/role padrão
    // ----------------------------------------
    const isPartnerDashboardRoute = pathname.startsWith('/partners/') && !pathname.startsWith('/partners/login') && !pathname.startsWith('/partners/register')
    const isPartnerApiRoute = pathname.startsWith('/api/partners/') && !pathname.startsWith('/api/partners/register') && !pathname.startsWith('/api/partners/validate-code')

    if (isPartnerDashboardRoute || isPartnerApiRoute) {
        const { supabase: partnerSupabase, response: partnerResponse } = createSupabaseClient(request)
        const { data: { user: partnerUser }, error: authError } = await partnerSupabase.auth.getUser()

        console.log('[MIDDLEWARE:PARTNER] Path:', pathname, 'User:', partnerUser?.id, 'Role:', partnerUser?.user_metadata?.role, 'AppRole:', partnerUser?.app_metadata?.role, 'AuthError:', authError?.message)

        if (partnerUser) {
            const userRole = partnerUser.user_metadata?.role || partnerUser.app_metadata?.role
            if (userRole === 'PARTNER') {
                // Partner authenticated - allow access without users table lookup
                console.log('[MIDDLEWARE:PARTNER] Access granted for partner:', partnerUser.id)
                return partnerResponse
            }
            // User exists but is not a PARTNER - fall through to general auth
            console.log('[MIDDLEWARE:PARTNER] User is not PARTNER, falling through to general auth')
        }

        if (!partnerUser) {
            if (isPartnerApiRoute) {
                return NextResponse.json(
                    { error: 'Não autorizado', code: 'PARTNER_UNAUTHORIZED' },
                    { status: 401 }
                )
            }
            return NextResponse.redirect(new URL('/partners/login', request.url))
        }
    }

    // ----------------------------------------
    // SUPABASE AUTH (Clinic/Doctor/Admin)
    // Uses shared supabase client and user resolved above (before Super Admin check).
    // ----------------------------------------

    // Public routes that don't require any authentication
    const isPublicRoute = PUBLIC_ROUTES.some((route) => {
        if (route === '/api/appointments-list') {
            return pathname === '/api/appointments-list' && request.method === 'POST'
        }
        if (route === '/api/appointments') {
            return pathname === '/api/appointments' && request.method === 'POST'
        }
        if (route === '/api/appointments/available-slots') {
            return pathname === '/api/appointments/available-slots' && request.method === 'GET'
        }
        if (route === '/api/doctors') {
            // GET /api/doctors (list) and GET /api/doctors/[id] are public for marketplace
            // Also allow /api/doctors/[id]/health-insurances and schedules for public booking
            if (request.method === 'GET') {
                return (
                    pathname === '/api/doctors' ||
                    /^\/api\/doctors\/[0-9a-f-]{36}$/i.test(pathname) ||
                    /^\/api\/doctors\/[0-9a-f-]{36}\/(health-insurances|schedules)$/i.test(pathname)
                )
            }
            return false
        }
        return matchesRoutePrefix(pathname, route)
    }) || (
        // Check-in por capture_token efêmero (celular do paciente /c/[token] e terminal pareado):
        // a própria rota valida o token de uso único em checkin_capture_tokens.
        request.method === 'POST' &&
        /^\/api\/checkin\/[A-Za-z0-9_-]{8,}\/(confirm|escalate|signature)$/.test(pathname)
    )

    // Public API routes without user = allow
    if (isPublicRoute && !user) {
        return response
    }



    // Protected API without user = 401
    if (pathname.startsWith('/api') && !user) {
        return NextResponse.json(
            { error: 'Não autorizado', code: 'UNAUTHORIZED' },
            { status: 401 }
        )
    }

    // Protected dashboard without user = redirect
    if (pathname.startsWith('/dashboard') && !user) {
        return NextResponse.redirect(new URL('/clinica', request.url))
    }

    // ----------------------------------------
    // ROLE-BASED ACCESS CONTROL
    // ----------------------------------------
    if (user) {
        // SEGURANÇA: nunca confiar em user.user_metadata (editável pelo próprio usuário no Supabase Auth)
        // para autorização (role, clinic_id, is_coordinator). Resolver sempre via tabela public.users com cache 60s.
        let userRole: string | undefined = undefined
        let userClinicId: string | undefined = undefined
        let userFullName = (user.user_metadata?.full_name as string | undefined) || undefined
        let userIsCoordinator = false
        let userPlanType: PlanType = 'BASICO'
        let userClinicProfile = 'CLINICA_GERAL'
        let activeClinic: any = null

        const isCoordinatorSensitiveRoute =
            pathname === '/dashboard/agenda' ||
            pathname.startsWith('/dashboard/agenda/') ||
            pathname === '/dashboard/terapia/conformidade-evolucao' ||
            pathname.startsWith('/dashboard/terapia/conformidade-evolucao/')

        const cachedProfile = _userProfileCache.get(user.id)
        const shouldRefreshCoordinator =
            cachedProfile?.role === 'DOCTOR' &&
            !cachedProfile.is_coordinator &&
            isCoordinatorSensitiveRoute

        if (cachedProfile && now < cachedProfile.expiresAt && !shouldRefreshCoordinator) {
            userRole = cachedProfile.role
            userClinicId = cachedProfile.clinic_id
            userIsCoordinator = Boolean(cachedProfile.is_coordinator)
            if (cachedProfile.full_name) userFullName = cachedProfile.full_name
        } else {
            let profile: any = null
            const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
            if (serviceKey) {
                try {
                    const res = await withTimeout(
                        fetch(`${SUPABASE_URL}/rest/v1/users?select=role,clinic_id,is_coordinator,full_name&id=eq.${user.id}`, {
                            headers: {
                                apikey: serviceKey,
                                Authorization: `Bearer ${serviceKey}`,
                            },
                        }),
                        2000,
                        null
                    )
                    if (res && res.ok) {
                        const rows = await res.json()
                        if (Array.isArray(rows) && rows.length > 0) {
                            profile = rows[0]
                        }
                    }
                } catch {
                    profile = null
                }
            }

            if (!profile) {
                const profileRes = await withTimeout(
                    supabase
                        .from('users')
                        .select('role, clinic_id, is_coordinator, full_name')
                        .eq('id', user.id)
                        .single(),
                    2000,
                    { data: null }
                )
                profile = profileRes?.data
            }

            if (profile) {
                userRole = profile.role as string
                userClinicId = profile.clinic_id as string
                userIsCoordinator = Boolean(profile.is_coordinator)
                if (profile.full_name) userFullName = profile.full_name as string
                _userProfileCache.set(user.id, {
                    role: profile.role,
                    clinic_id: profile.clinic_id,
                    is_coordinator: Boolean(profile.is_coordinator),
                    full_name: profile.full_name || null,
                    expiresAt: now + 120_000, // 120s TTL
                })
            }
        }

        // Super Admin whitelist check
        const isSuperAdminEmail = SUPER_ADMIN_EMAILS.includes(
            (user.email || '').toLowerCase()
        )

        if (isSuperAdminEmail) {
            userRole = 'SUPER_ADMIN'
            userPlanType = 'ENTERPRISE' // Super admin has all access
            userClinicId = undefined
        }

        // Get clinic plan type (for non-super admins com cache de 60s TTL e timeout de segurança)
        if (userRole !== 'SUPER_ADMIN' && userClinicId) {
            let clinic: any = null
            const cachedClinic = _clinicStatusCache.get(userClinicId)

            if (cachedClinic && now < cachedClinic.expiresAt) {
                clinic = cachedClinic.data
            } else {
                let clinicRes: any = await withTimeout(
                    supabase
                        .from('clinics')
                        .select('name, address, is_active, plan_type, payment_confirmed, is_demo, approval_status, trial_ends_at, clinic_profile, scheduled_block_at, block_type, manual_unlock_only')
                        .eq('id', userClinicId)
                        .single(),
                    2000,
                    { data: null, error: null }
                )

                if (clinicRes?.error && !clinicRes?.data) {
                    clinicRes = await withTimeout(
                        supabase
                            .from('clinics')
                            .select('name, address, is_active, plan_type, payment_confirmed, is_demo, approval_status, trial_ends_at, clinic_profile')
                            .eq('id', userClinicId)
                            .single(),
                        2000,
                        { data: null }
                    )
                }

                if (clinicRes?.data) {
                    clinic = clinicRes.data
                    _clinicStatusCache.set(userClinicId, {
                        data: clinic,
                        expiresAt: now + 120_000, // 120s TTL
                    })
                }
            }

            if (clinic) {
                activeClinic = clinic
                // Check if clinic is active, trial expired (virada 00:00 BRT) or reached scheduled_block_at
                if (isClinicEffectivelyBlocked(clinic, now)) {
                    const isTrialExp = !isClinicTerminated(clinic) && isClinicTrialExpired(clinic, now)
                    const isBillingCheckoutAllowed =
                        isTrialExp &&
                        userRole === 'CLINIC_ADMIN' &&
                        (pathname.startsWith('/api/billing') || pathname.startsWith('/api/auth/logout') || pathname.startsWith('/api/auth/session'))

                    if (!isBillingCheckoutAllowed) {
                        const blockedPath = getClinicBlockedRedirectPath(clinic, {
                            isStaff: userRole !== 'CLINIC_ADMIN',
                            nowMs: now,
                        })
                        if (pathname.startsWith('/api')) {
                            return NextResponse.json(
                                {
                                    error: isTrialExp ? 'Período de teste expirado' : 'Acesso à clínica encerrado',
                                    code: isTrialExp ? 'TRIAL_EXPIRED' : 'CLINIC_INACTIVE',
                                    redirect_url: blockedPath,
                                },
                                { status: isTrialExp ? 402 : 403 }
                            )
                        }
                        return NextResponse.redirect(new URL(blockedPath, request.url))
                    }
                }

                // PAYMENT REQUIRED CHECK (v3.3.0)
                // Block access if payment is not confirmed
                // EXCEPTION: Demo accounts, trial accounts, and manually activated accounts bypass this check
                const isTrial = clinic.approval_status === 'trial'
                const isManuallyApproved = clinic.approval_status === 'active'

                if (clinic.payment_confirmed === false && !clinic.is_demo && !isTrial && !isManuallyApproved) {
                    // Allow billing-related API routes
                    if (pathname.startsWith('/api/billing')) {
                        // Allow through for payment processing
                    } else if (pathname.startsWith('/api')) {
                        return NextResponse.json(
                            {
                                error: 'Pagamento pendente',
                                code: 'PAYMENT_REQUIRED',
                                redirect_url: '/pagamento-pendente'
                            },
                            { status: 402 }
                        )
                    } else if (pathname.startsWith('/dashboard')) {
                        return NextResponse.redirect(new URL('/pagamento-pendente', request.url))
                    }
                }

                // Capture plan type (with legacy migration)
                const dbPlanType = (clinic.plan_type || 'BASICO') as string
                // Migrate legacy plan names to new nomenclature
                const planMapping: Record<string, PlanType> = {
                    // New names
                    'BASICO': 'BASICO',
                    'AVANCADO': 'AVANCADO',
                    'PROFESSIONAL': 'PROFESSIONAL',
                    'ENTERPRISE': 'ENTERPRISE',
                    'NETWORK': 'ENTERPRISE',
                    // Legacy names migration
                    'STARTER': 'BASICO',
                    'BASIC': 'AVANCADO',
                    'PRO': 'PROFESSIONAL',
                }
                userPlanType = planMapping[dbPlanType] || 'BASICO'
                userClinicProfile = (clinic as any).clinic_profile || 'CLINICA_GERAL'
            }
        }

        // ----------------------------------------
        // 1. ROLE-BASED PAGE PROTECTION (Server-side Hard Gate ANTES do Plan Gate)
        // Garante que nenhum perfil sem permissão consiga abrir páginas de outro perfil
        // mesmo digitando o caminho diretamente na barra de endereço.
        // Rotas base universais (/dashboard, /dashboard/perfil, /dashboard/help, /dashboard/upgrade-required)
        // são sempre permitidas para usuários autenticados (evita loop de redirect).
        // ----------------------------------------
        const isBaseDashboardRoute =
            pathname === '/dashboard' ||
            pathname === '/dashboard/perfil' ||
            pathname === '/dashboard/help' ||
            pathname === '/dashboard/upgrade-required'

        if (pathname.startsWith('/dashboard') && !isBaseDashboardRoute && userRole !== 'SUPER_ADMIN') {
            const pageAccess = evaluateDashboardPageAccess({
                pathname,
                role: userRole,
                isCoordinator: userIsCoordinator,
                clinicId: userClinicId,
                userId: user.id,
                userEmail: user.email,
            })

            if (!pageAccess.allowed) {
                if (pageAccess.reason === 'super_admin_only') {
                    return new NextResponse('Not Found', { status: 404 })
                }
                const redirectUrl = new URL('/dashboard', request.url)
                redirectUrl.searchParams.set('error', 'unauthorized_role')
                return NextResponse.redirect(redirectUrl)
            }
        }

        // ----------------------------------------
        // 2. PLAN-BASED ROUTE PROTECTION (4-Tier Hard Gate)
        // Executado somente após confirmar que o perfil do usuário tem permissão na rota.
        // ----------------------------------------
        const PLAN_ORDER: Record<PlanType, number> = {
            'BASICO': 1,
            'AVANCADO': 2,
            'PROFESSIONAL': 3,
            'ENTERPRISE': 4,
            'NETWORK': 5
        }

        // Routes that require minimum plan (5-tier RJ market)
        // Imported from @/lib/constants/route-features

        // Skip plan check for upgrade-related routes (prevent loops)
        const isUpgradeRoute = pathname === '/dashboard/upgrade-required' ||
            pathname.startsWith('/dashboard/configuracoes/plano')

        // Only check plan for non-super-admins on dashboard routes
        if (!isUpgradeRoute && userRole !== 'SUPER_ADMIN') {
            // Check if route requires a higher plan
            for (const [route, minPlan] of Object.entries(ROUTE_MIN_PLAN)) {
                if (matchesRoutePrefix(pathname, route)) {
                    const currentPlanLevel = PLAN_ORDER[userPlanType]
                    const requiredPlanLevel = PLAN_ORDER[minPlan]

                    if (currentPlanLevel < requiredPlanLevel) {
                        // Before blocking, check for custom permission override
                        let hasCustomOverride = false
                        if (userClinicId) {
                            const featureKey = ROUTE_TO_FEATURE_KEY[route]
                            if (featureKey) {
                                const overrideRes = await withTimeout(
                                    supabase
                                        .from('clinic_custom_permissions')
                                        .select('is_enabled')
                                        .eq('clinic_id', userClinicId)
                                        .eq('feature_key', featureKey)
                                        .eq('is_enabled', true)
                                        .maybeSingle(),
                                    1500,
                                    { data: null }
                                )
                                hasCustomOverride = !!overrideRes?.data
                            }
                        }

                        if (!hasCustomOverride) {
                            // Extract feature name from route
                            const featureName = route.split('/').pop() || 'recurso'
                            const featureLabel = featureName.charAt(0).toUpperCase() + featureName.slice(1)

                            if (pathname.startsWith('/api')) {
                                return NextResponse.json(
                                    {
                                        error: `Recurso "${featureLabel}" requer plano ${minPlan}`,
                                        code: 'PLAN_REQUIRED',
                                        current_plan: userPlanType,
                                        required_plan: minPlan,
                                        upgrade_url: '/dashboard/configuracoes/plano'
                                    },
                                    { status: 403 }
                                )
                            }

                            // Redirect to upgrade page with feature info
                            const upgradeUrl = new URL('/dashboard/upgrade-required', request.url)
                            upgradeUrl.searchParams.set('feature', featureLabel)
                            upgradeUrl.searchParams.set('plan', minPlan)
                            return NextResponse.redirect(upgradeUrl)
                        }
                    }
                    break // Route matched, no need to continue
                }
            }
        }

        // Check role permissions for API routes (ordenado por especificidade)
        const sortedApiRoutes = Object.entries(ROLE_PROTECTED_ROUTES).sort(([a], [b]) => b.length - a.length)
        for (const [route, allowedRoles] of sortedApiRoutes) {
            if (matchesRoutePrefix(pathname, route)) {
                // Allow if user has an allowed role OR if no role requirement specified
                if (userRole && allowedRoles.includes(userRole)) {
                    // Role is allowed, continue
                    break
                } else if (!userRole) {
                    // No role assigned, block
                    return NextResponse.json(
                        { error: 'Acesso negado - sem role', code: 'NO_ROLE' },
                        { status: 403 }
                    )
                } else {
                    // Has role but not allowed
                    return NextResponse.json(
                        { error: 'Acesso negado - role não permitida', code: 'FORBIDDEN', role: userRole, allowed: allowedRoles },
                        { status: 403 }
                    )
                }
            }
        }

        // Set headers for downstream use (sempre partindo de headers sanitizados)
        const requestHeaders = createSanitizedHeaders(request)
        requestHeaders.set('x-pathname', pathname)
        requestHeaders.set('x-method', request.method)
        requestHeaders.set('x-user-id', user.id)
        if (userRole) requestHeaders.set('x-user-role', userRole)
        if (userClinicId) requestHeaders.set('x-clinic-id', userClinicId)
        requestHeaders.set('x-plan-type', userPlanType)
        requestHeaders.set('x-clinic-profile', userClinicProfile)

        // ----------------------------------------
        // IMPERSONATION CONTEXT (Super Admin only — Multi-Perfil Silencioso)
        // ----------------------------------------
        // Sobrescreve clinic_id e perfil APENAS fora das rotas do Master Hub/Super Admin,
        // garantindo que abas do Master Hub continuem operando como SUPER_ADMIN enquanto
        // a aba da clínica espelha fielmente o usuário/perfil escolhido.
        const isSuperAdminOperator =
            userRole === 'SUPER_ADMIN' || SUPER_ADMIN_EMAILS.includes((user.email || '').toLowerCase())
        const isMasterHubOrSuperApi =
            pathname.startsWith('/system-master-hub') || pathname.startsWith('/api/super-admin')

        if (isSuperAdminOperator && !isMasterHubOrSuperApi) {
            const impersonationClinicId = request.cookies.get('impersonation_clinic_id')?.value
            const impersonationClinicName = request.cookies.get('impersonation_clinic_name')?.value
            const impersonationTargetUserId = request.cookies.get('impersonation_target_user_id')?.value
            const impersonationTargetRole = request.cookies.get('impersonation_target_role')?.value

            if (impersonationClinicId) {
                requestHeaders.set('x-clinic-id', impersonationClinicId)
                requestHeaders.set('x-impersonation-active', 'true')
                if (impersonationClinicName) {
                    requestHeaders.set('x-impersonation-clinic-name', impersonationClinicName)
                }

                // 1º: tentar usuário específico escolhido pelo Super Admin (validando vínculo com a clínica)
                let resolvedTargetUser: { id: string; email: string | null; role: string } | null = null
                if (impersonationTargetUserId) {
                    const { data: specificUser } = await supabase
                        .from('users')
                        .select('id, email, role')
                        .eq('id', impersonationTargetUserId)
                        .eq('clinic_id', impersonationClinicId)
                        .maybeSingle()
                    if (specificUser) {
                        resolvedTargetUser = specificUser as any
                    }
                }

                // 2º: fallback para usuário do perfil escolhido ou CLINIC_ADMIN principal da clínica
                if (!resolvedTargetUser) {
                    const fallbackRole =
                        impersonationTargetRole &&
                            ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'FINANCIAL', 'READONLY'].includes(impersonationTargetRole)
                            ? impersonationTargetRole
                            : 'CLINIC_ADMIN'
                    const { data: roleUser } = await supabase
                        .from('users')
                        .select('id, email, role')
                        .eq('clinic_id', impersonationClinicId)
                        .eq('role', fallbackRole)
                        .limit(1)
                        .maybeSingle()

                    if (roleUser) {
                        resolvedTargetUser = roleUser as any
                    }
                }

                if (resolvedTargetUser) {
                    requestHeaders.set('x-user-id', resolvedTargetUser.id)
                    requestHeaders.set('x-user-role', resolvedTargetUser.role || 'CLINIC_ADMIN')
                    if (resolvedTargetUser.email) {
                        requestHeaders.set('x-user-email', resolvedTargetUser.email)
                    }
                } else {
                    const safeRole =
                        impersonationTargetRole &&
                            ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'FINANCIAL', 'READONLY'].includes(impersonationTargetRole)
                            ? impersonationTargetRole
                            : 'CLINIC_ADMIN'
                    requestHeaders.set('x-user-role', safeRole)
                }

                // Sobrescrever plan type da clínica impersonada
                const { data: impClinic } = await supabase
                    .from('clinics')
                    .select('plan_type')
                    .eq('id', impersonationClinicId)
                    .single()
                if (impClinic?.plan_type) {
                    const impPlanMapping: Record<string, PlanType> = {
                        'BASICO': 'BASICO',
                        'AVANCADO': 'AVANCADO',
                        'PROFESSIONAL': 'PROFESSIONAL',
                        'ENTERPRISE': 'ENTERPRISE',
                        'NETWORK': 'ENTERPRISE',
                        'STARTER': 'BASICO',
                        'BASIC': 'AVANCADO',
                        'PRO': 'PROFESSIONAL',
                    }
                    requestHeaders.set('x-plan-type', impPlanMapping[impClinic.plan_type] || 'BASICO')
                }
            }
        }

        // DEBUG: Tagging traffic as processed by full middleware
        requestHeaders.set('x-middleware-full', 'true')

        // Sincroniza cookies rotacionados pelo middleware no header 'cookie' repassado aos Server Components
        const updatedCookies = request.cookies.getAll()
        if (updatedCookies.length > 0) {
            requestHeaders.set('cookie', updatedCookies.map(c => `${c.name}=${c.value}`).join('; '))
        }

        const finalResponse = NextResponse.next({
            request: {
                headers: requestHeaders,
            },
        })

        // DEBUG: Expose middleware path to client response
        finalResponse.headers.set('x-debug-mw-path', pathname)
        finalResponse.headers.set('x-debug-mw-matched', 'true')
        finalResponse.headers.set('x-debug-mw-ts', Date.now().toString())

        // Log de atividade limpo em 1 linha (Dozzle) apenas para navegações reais (ignora prefetches automáticos de <Link>/Next 16)
        const isPrefetchRequest =
            request.headers.get('next-router-prefetch') !== null ||
            request.headers.get('next-router-segment-prefetch') !== null ||
            request.headers.get('purpose') === 'prefetch' ||
            request.headers.get('sec-purpose') === 'prefetch'

        if (!isPrefetchRequest && userRole !== 'SUPER_ADMIN' && request.method === 'GET' && pathname.startsWith('/dashboard')) {
            const throttleKey = `${user.id}:${pathname}`
            const lastLogged = _activityLogThrottle.get(throttleKey) || 0
            if (now - lastLogged >= 5_000) {
                if (_activityLogThrottle.size > 500) _activityLogThrottle.clear()
                _activityLogThrottle.set(throttleKey, now)
                const clinicLabel = formatClinicAuditLabel(activeClinic?.name || userClinicId, activeClinic?.address)
                const clientIp = sanitizeAuditField((request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || '').split(',')[0])
                console.log(
                    `INFO [ACESSO] clinica="${clinicLabel}" | userId="${user.id}" email="${maskEmailForAuditLog(user.email)}" role="${sanitizeAuditField(userRole)}" | tela="${sanitizeAuditField(pathname)}" | ip=${clientIp}`
                )
            }
        }

        // Copy cookies from Supabase response to maintain session
        response.cookies.getAll().forEach((cookie: any) => {
            finalResponse.cookies.set(cookie)
        })

        return finalResponse
    }

    return response
}

export const config = {
    matcher: [
        /*
         * Match all request paths except for:
         * - _next/static, _next/image, favicon.ico, icons/*, public/*, arquivos estáticos de mídia/fonte/estilo
         * - Rotas 100% públicas/estáticas que já retornam NextResponse.next() sem auth
         *   (reduz >60% das invocações de Middleware / Fluid Active CPU na Vercel)
         * - Mantém /, /dashboard/*, /api/* (exceto /api/health e /api/auth/session/validate),
         *   /system-master-hub/*, /paciente/* e sondas de scanner 100% cobertos pelo middleware.
         */
        '/((?!_next/static|_next/image|favicon\\.ico|icons/|public/|robots\\.txt$|sitemap\\.xml$|llms(?:-full)?\\.txt$|api/health(?:/|$)|api/auth/session/validate(?:/|$)|(?:planos|solucoes|comparativo|ferramentas|blog|sobre|contato|termos|privacidade|lgpd|trial|site|help|login|entrar|cadastro|recuperar-senha|redefinir-senha|ativar-conta|clinica|medico)(?:/|$)|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|json|webmanifest|js|css|woff|woff2|ttf|eot)$).*)',
    ],
}
