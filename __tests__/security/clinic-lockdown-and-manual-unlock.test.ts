import fs from 'fs'
import path from 'path'
import {
    buildClinicBlockedErrorPayload,
    fetchClinicLockdownByUserEmail,
    formatScheduledBlockBrt,
    getClinicBlockedRedirectPath,
    hasPendingScheduledBlock,
    isClinicEffectivelyBlocked,
    isClinicTerminated,
} from '@/lib/auth/clinic-lockdown'
import { extractClinicUf, formatClinicAuditLabel } from '@/lib/utils/clinic-location'

const ROOT = process.cwd()

describe('Bloqueio Definitivo/Agendado de Clínica (LGPD) e Desbloqueio Manual Exclusivo', () => {
    describe('Regras puras de lib/auth/clinic-lockdown.ts', () => {
        const block21hBrt = '2026-11-25T21:00:00-03:00'
        const before21h = new Date('2026-11-25T20:59:59-03:00').getTime()
        const exact21h = new Date('2026-11-25T21:00:00-03:00').getTime()
        const after21h = new Date('2026-11-25T21:00:01-03:00').getTime()

        it('mantém acesso liberado com aviso pendente até 20:59:59 BRT e bloqueia exatamente às 21:00:00 BRT', () => {
            const worldSensoryScheduled = {
                id: '4c13e586-5390-4393-a180-2c9dd7ed81c7',
                name: 'WorldSensory Terapias Multidisciplinares',
                is_active: true,
                scheduled_block_at: block21hBrt,
                block_type: 'TERMINATED_LGPD',
                manual_unlock_only: true,
            }

            expect(isClinicEffectivelyBlocked(worldSensoryScheduled, before21h)).toBe(false)
            expect(hasPendingScheduledBlock(worldSensoryScheduled, before21h)).toBe(true)

            expect(isClinicEffectivelyBlocked(worldSensoryScheduled, exact21h)).toBe(true)
            expect(hasPendingScheduledBlock(worldSensoryScheduled, exact21h)).toBe(false)

            expect(isClinicEffectivelyBlocked(worldSensoryScheduled, after21h)).toBe(true)
            expect(isClinicTerminated(worldSensoryScheduled)).toBe(true)
            expect(getClinicBlockedRedirectPath(worldSensoryScheduled)).toBe('/conta-bloqueada?type=terminated')
        })

        it('nunca afeta clínicas ativas sem agendamento de bloqueio', () => {
            const activeClinic = {
                id: 'active-clinic',
                name: 'Clínica Ativa',
                is_active: true,
                scheduled_block_at: null,
                block_type: null,
                manual_unlock_only: false,
            }

            expect(isClinicEffectivelyBlocked(activeClinic, after21h)).toBe(false)
            expect(hasPendingScheduledBlock(activeClinic, before21h)).toBe(false)
            expect(isClinicTerminated(activeClinic)).toBe(false)
        })

        it('diferencia conta encerrada definitivamente (LGPD) de suspensão por cobrança', () => {
            const billingSuspended = {
                is_active: false,
                block_type: 'SUSPENDED_BILLING',
                manual_unlock_only: false,
                blocked_reason: 'Mensalidade pendente',
            }
            const lgpdTerminated = {
                is_active: false,
                block_type: 'TERMINATED_LGPD',
                manual_unlock_only: true,
                blocked_reason: 'Encerramento LGPD',
            }

            expect(getClinicBlockedRedirectPath(billingSuspended)).toBe('/conta-bloqueada')
            expect(getClinicBlockedRedirectPath(lgpdTerminated)).toBe('/conta-bloqueada?type=terminated')

            const payload = buildClinicBlockedErrorPayload(lgpdTerminated)
            expect(payload.error.code).toBe('CLINIC_INACTIVE')
            expect(payload.error.block_type).toBe('TERMINATED_LGPD')
            expect(payload.error.manual_unlock_only).toBe(true)
            expect(payload.error.redirect_url).toBe('/conta-bloqueada?type=terminated')
        })

        it('formata o horário de encerramento no fuso de Brasília', () => {
            expect(formatScheduledBlockBrt('2026-11-26T00:00:00Z')).toBe('25/11/2026 às 21h00')
        })

        it('retorna fullName, userId, role e clinic ao consultar fetchClinicLockdownByUserEmail', async () => {
            const mockSupabase = {
                from: (table: string) => ({
                    select: () => ({
                        ilike: () => ({
                            maybeSingle: async () => ({
                                data:
                                    table === 'users'
                                        ? {
                                              id: 'user-ficticio-1',
                                              full_name: 'Dra. Exemplo Fictício',
                                              role: 'DOCTOR',
                                              clinic_id: 'clinic-ficticia-1',
                                          }
                                        : null,
                                error: null,
                            }),
                        }),
                        eq: () => ({
                            maybeSingle: async () => ({
                                data:
                                    table === 'clinics'
                                        ? {
                                              id: 'clinic-ficticia-1',
                                              name: 'Clínica Exemplo Encerrada',
                                              is_active: false,
                                              block_type: 'TERMINATED_LGPD',
                                              manual_unlock_only: true,
                                          }
                                        : null,
                                error: null,
                            }),
                        }),
                    }),
                }),
            }

            const result = await fetchClinicLockdownByUserEmail(mockSupabase, 'EXEMPLO@clinica-ficticia.test')
            expect(result.userId).toBe('user-ficticio-1')
            expect(result.fullName).toBe('Dra. Exemplo Fictício')
            expect(result.role).toBe('DOCTOR')
            expect(result.clinicId).toBe('clinic-ficticia-1')
            expect(isClinicEffectivelyBlocked(result.clinic)).toBe(true)

            const emptyResult = await fetchClinicLockdownByUserEmail(mockSupabase, '')
            expect(emptyResult).toEqual({
                userId: null,
                fullName: null,
                role: null,
                clinicId: null,
                clinic: null,
            })
        })
    })

    describe('Cobertura anti-bypass em todas as rotas críticas de autenticação e desbloqueio', () => {
        const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

        it('bloqueia login, esqueci minha senha, redefinir senha, ativar conta, portal do paciente, totem/TV e sessão', () => {
            expect(read('app/api/auth/login/route.ts')).toContain('fetchClinicLockdownByUserEmail')
            expect(read('app/api/auth/forgot-password/route.ts')).toContain('isClinicEffectivelyBlocked')
            expect(read('app/api/auth/reset-password/route.ts')).toContain('isClinicEffectivelyBlocked')
            expect(read('app/api/auth/activate-account/route.ts')).toContain('isClinicEffectivelyBlocked')
            expect(read('app/api/patient/auth/login/route.ts')).toContain('isClinicEffectivelyBlocked')
            expect(read('app/api/auth/session/validate/route.ts')).toContain('isClinicEffectivelyBlocked')
            expect(read('middleware.ts')).toContain('isClinicEffectivelyBlocked')
            expect(read('middleware.ts')).toContain('totem|painel-tv')
            expect(read('app/dashboard/layout.tsx')).toContain('isClinicEffectivelyBlocked')
            expect(read('app/dashboard/layout.tsx')).not.toContain('ScheduledShutdownBanner')
        })

        it('impede desbloqueio automático ou via mark_paid/activate_plan/PATCH genérico', () => {
            const superAdminRoute = read('app/api/super-admin/clinics/[id]/route.ts')
            expect(superAdminRoute).toContain('MANUAL_UNLOCK_REQUIRED')
            expect(superAdminRoute).toContain("action === 'manual_unlock_terminated'")
            expect(superAdminRoute).toContain('super_admin_manual_unlock_clinic')

            const clinicsDetailRoute = read('app/api/clinics-detail/route.ts')
            expect(clinicsDetailRoute).toContain('MANUAL_UNLOCK_REQUIRED')

            const masterHub = read('app/system-master-hub/page.tsx')
            expect(masterHub).toContain('NOVO CONTRATO')
            expect(masterHub).toContain('manual_unlock_terminated')
        })

        it('identifica quem tentou acessar clínica bloqueada nos logs do login sem expor senha', () => {
            const loginRoute = read('app/api/auth/login/route.ts')
            expect(loginRoute).toContain('sanitizeLogField')
            expect(loginRoute).toContain('WARN [LOGIN] Pre-auth blocked for inactive/terminated clinic:')
            expect(loginRoute).toContain('user="${sanitizeLogField(preCheck.fullName)}"')
            expect(loginRoute).toContain('email="${sanitizeLogField(normalizedEmail)}"')
            expect(loginRoute).toContain('role="${sanitizeLogField(preCheck.role)}"')
            expect(loginRoute).toContain('userId="${sanitizeLogField(preCheck.userId)}"')
            expect(loginRoute).toContain('WARN [LOGIN] Blocked login for inactive/terminated clinic:')
            const warnMatches = loginRoute.match(/console\.warn\([\s\S]*?\)/g) || []
            expect(warnMatches.length).toBeGreaterThanOrEqual(2)
            for (const warnCall of warnMatches) {
                expect(warnCall).not.toContain('password')
            }
        })

        it('garante extração local de UF da clínica e logs 1-linha [LOGIN]/[ACESSO] + single-session via serviceRole', () => {
            expect(extractClinicUf('Rua Exemplo, 54\nBairro Centro - São Caetano do Sul - SP\nCep: 09541-450')).toBe('SP')
            expect(extractClinicUf('Rua Exemplo, 179, Itapetininga, São Paulo, CEP 18213-560')).toBe('SP')
            expect(extractClinicUf({ city: 'Rio de Janeiro', state: 'rj' })).toBe('RJ')
            expect(extractClinicUf('Rua Sem Estado')).toBe('')
            expect(formatClinicAuditLabel('Clínica Exemplo', 'Av. Paulista, São Paulo')).toBe('Clínica Exemplo (SP)')
            expect(formatClinicAuditLabel('Clínica Sem UF', null)).toBe('Clínica Sem UF')

            const loginRoute = read('app/api/auth/login/route.ts')
            expect(loginRoute).toContain('INFO [LOGIN] clinica=')
            expect(loginRoute).toContain('registerSingleSession(\n                serviceSupabase')

            const sessionRegisterRoute = read('app/api/auth/session/register/route.ts')
            expect(sessionRegisterRoute).toContain('createServiceRoleClient()')

            const mw = read('middleware.ts')
            expect(mw).toContain('INFO [ACESSO] clinica=')
            expect(mw).toContain("userRole !== 'SUPER_ADMIN'")
        })

        it('garante tela Acesso Encerrado no Padrão Premium (zero emoji, zero & e contato comercial oficial)', () => {
            const blockedPage = read('app/conta-bloqueada/page.tsx')
            expect(blockedPage).toContain('Acesso ao sistema encerrado')
            expect(blockedPage).toContain('5521975129005')
            expect(blockedPage).toContain('contato@clinigo.app')
            expect(blockedPage).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u)
            // Garante ausência de '&' em textos visíveis ao usuário (ignora operadores JS && e querystring ?type=...)
            const visibleStrings = blockedPage
                .replace(/&&/g, '')
                .replace(/type=terminated&preview=1/g, '')
            expect(visibleStrings).not.toMatch(/\s&\s/)
        })
    })
})

