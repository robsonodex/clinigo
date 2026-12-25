import fs from 'node:fs'
import path from 'node:path'
import {
    buildGuardErrorMessage,
    checkRegistrationGuard,
    evaluateGuardMatches,
    hashGuardIdentifier,
    maskDocumentForGuard,
    maskEmailForGuard,
    maskPhoneForGuard,
    normalizeDocumentForGuard,
    normalizeEmailForGuard,
    normalizePhoneForGuard,
    recordClinicIdentifiersInGuard,
    resolveLiveClinicGuardStatus,
} from '@/lib/auth/registration-guard'

const ROOT = process.cwd()

describe('Trava Permanente Anti-Recadastro (account_registration_guard — SHA-256 + LGPD)', () => {
    it('normaliza e-mail contra caixa alta, espaços, +alias e pontos no Gmail', () => {
        expect(normalizeEmailForGuard('  Usuario.Teste+promo@GMAIL.com ')).toBe('usuarioteste@gmail.com')
        expect(normalizeEmailForGuard('usuario+teste2@googlemail.com')).toBe('usuario@gmail.com')
        expect(normalizeEmailForGuard('Contato+trial@ClinicaExemplo.com.br')).toBe('contato@clinicaexemplo.com.br')
        expect(normalizeEmailForGuard('invalido')).toBeNull()
    })

    it('gera o mesmo hash SHA-256 para e-mail com +alias e para telefone com ou sem +55', () => {
        const h1 = hashGuardIdentifier('EMAIL', normalizeEmailForGuard('pessoa@dominio.com.br')!)
        const h2 = hashGuardIdentifier('EMAIL', normalizeEmailForGuard('PESSOA+segundo@dominio.com.br')!)
        expect(h1).toBe(h2)
        expect(h1).toHaveLength(64)

        const p1 = normalizePhoneForGuard('(21) 99999-8888')!
        const p2 = normalizePhoneForGuard('+55 21 99999-8888')!
        expect(p1).toBe('21999998888')
        expect(p2).toBe('21999998888')
        expect(hashGuardIdentifier('PHONE', p1)).toBe(hashGuardIdentifier('PHONE', p2))

        const d1 = normalizeDocumentForGuard('12.345.678/0001-90')
        const d2 = normalizeDocumentForGuard('12345678000190')
        expect(d1).toBe(d2)
        expect(normalizeDocumentForGuard('111.111.111-11')).toBeNull()
    })

    it('mascara identificadores para auditoria sem reter dados brutos (LGPD)', () => {
        expect(maskEmailForGuard('exemplo@dominio.com.br')).toBe('e***@dominio.com.br')
        expect(maskDocumentForGuard('12345678901')).toBe('***.***.*8901')
        expect(maskPhoneForGuard('21999998888')).toBe('(21) *****-8888')
    })

    it('exibe mensagens específicas e sóbrias para conta ativa/trial, suspensa e excluída/encerrada', () => {
        const active = buildGuardErrorMessage('TRIAL_USED', 'EMAIL')
        expect(active.code).toBe('TRIAL_ALREADY_USED')
        expect(active.message).toContain('Uma conta já foi registrada com este e-mail')
        expect(active.message).toContain('contato@clinigo.app')

        const suspended = buildGuardErrorMessage('SUSPENDED', 'EMAIL')
        expect(suspended.code).toBe('ACCOUNT_SUSPENDED')
        expect(suspended.message).toContain('temporariamente suspenso')
        expect(suspended.message).toContain('contato@clinigo.app')

        const deleted = buildGuardErrorMessage('DELETED', 'EMAIL')
        expect(deleted.code).toBe('ACCOUNT_PREVIOUSLY_DELETED')
        expect(deleted.message).toContain('encontra-se encerrada')
        expect(deleted.message).toContain('novo cadastro automático')
        expect(deleted.message).toContain('contato@clinigo.app')

        const deletedByDoc = buildGuardErrorMessage('DELETED', 'DOCUMENT')
        expect(deletedByDoc.message).toContain('com estes dados')
    })

    it('prioriza severidade (DELETED/TERMINATED > SUSPENDED > TRIAL_USED > ACTIVE) e respeita liberação manual', () => {
        const resDeletedOverTrial = evaluateGuardMatches(
            [
                { identifier_type: 'PHONE', identifier_hash: 'h1', status: 'TRIAL_USED', allow_reregistration: false },
                { identifier_type: 'EMAIL', identifier_hash: 'h2', status: 'DELETED', allow_reregistration: false },
            ],
            'trial'
        )
        expect(resDeletedOverTrial.blocked).toBe(true)
        expect(resDeletedOverTrial.status).toBe('DELETED')
        expect(resDeletedOverTrial.matchedType).toBe('EMAIL')

        const resReleased = evaluateGuardMatches(
            [{ identifier_type: 'EMAIL', identifier_hash: 'h3', status: 'DELETED', allow_reregistration: true }],
            'trial'
        )
        expect(resReleased.blocked).toBe(false)

        const resPaidSuspended = evaluateGuardMatches(
            [{ identifier_type: 'EMAIL', identifier_hash: 'h4', status: 'SUSPENDED', allow_reregistration: false }],
            'paid'
        )
        expect(resPaidSuspended.blocked).toBe(true)
        expect(resPaidSuspended.code).toBe('ACCOUNT_SUSPENDED')

        const resPaidTrialUsed = evaluateGuardMatches(
            [{ identifier_type: 'EMAIL', identifier_hash: 'h5', status: 'TRIAL_USED', allow_reregistration: false }],
            'paid'
        )
        expect(resPaidTrialUsed.blocked).toBe(false)
    })

    it('classifica corretamente status ao vivo de clínicas (ativa, trial, suspensa, encerrada)', () => {
        expect(resolveLiveClinicGuardStatus({ is_active: true, approval_status: 'active' })).toBe('ACTIVE')
        expect(resolveLiveClinicGuardStatus({ is_active: true, approval_status: 'trial' })).toBe('TRIAL_USED')
        expect(resolveLiveClinicGuardStatus({ is_active: false, block_type: 'TRIAL_EXPIRED', approval_status: 'expired' })).toBe('TRIAL_USED')
        expect(resolveLiveClinicGuardStatus({ is_active: false, block_type: null, approval_status: 'trial' })).toBe('SUSPENDED')
        expect(resolveLiveClinicGuardStatus({ is_active: false, block_type: 'TERMINATED_LGPD', approval_status: 'suspended' })).toBe('TERMINATED')
    })

    it('grava hashes (nunca e-mail/CPF/telefone em texto plano) e bloqueia recadastro via checkRegistrationGuard', async () => {
        const upsertedRows: Record<string, unknown>[] = []
        const mockSupabase = {
            from: (table: string) => {
                expect(table).toBe('account_registration_guard')
                return {
                    upsert: async (rows: Record<string, unknown>[]) => {
                        upsertedRows.push(...rows)
                        return { error: null }
                    },
                    select: () => ({
                        or: async () => ({
                            data: upsertedRows.map((r) => ({
                                identifier_type: r.identifier_type,
                                identifier_hash: r.identifier_hash,
                                status: r.status,
                                allow_reregistration: r.allow_reregistration,
                            })),
                            error: null,
                        }),
                    }),
                }
            },
        }

        const count = await recordClinicIdentifiersInGuard(mockSupabase, {
            clinicId: '00000000-0000-0000-0000-000000000001',
            status: 'DELETED',
            reason: 'Clínica excluída pelo Super Admin',
            source: 'super_admin_delete',
            emails: ['clinica.ficticia@exemplo.com'],
            document: '12.345.678/0001-90',
            phones: ['(21) 98888-7777'],
        })

        expect(count).toBe(3)
        expect(JSON.stringify(upsertedRows)).not.toContain('clinica.ficticia@exemplo.com')
        expect(JSON.stringify(upsertedRows)).not.toContain('12345678000190')
        expect(JSON.stringify(upsertedRows)).not.toContain('21988887777')

        const check = await checkRegistrationGuard(mockSupabase, {
            email: 'clinica.ficticia+novo@exemplo.com',
            mode: 'trial',
        })
        expect(check.blocked).toBe(true)
        expect(check.code).toBe('ACCOUNT_PREVIOUSLY_DELETED')
    })

    it('garante integração da trava antes da exclusão física nas duas rotas DELETE e nas rotas de cadastro', () => {
        const registerSrc = fs.readFileSync(path.join(ROOT, 'app/api/auth/register/route.ts'), 'utf8')
        expect(registerSrc).toContain('checkRegistrationGuard')
        expect(registerSrc).toContain('recordClinicIdentifiersInGuard')

        const preRegisterSrc = fs.readFileSync(path.join(ROOT, 'app/api/auth/pre-register/route.ts'), 'utf8')
        expect(preRegisterSrc).toContain('checkRegistrationGuard')

        const deleteMainSrc = fs
            .readFileSync(path.join(ROOT, 'app/api/super-admin/clinics/[id]/route.ts'), 'utf8')
            .replace(/\r\n/g, '\n')
        const idxGuardMain = deleteMainSrc.indexOf("source: 'super_admin_delete'")
        const idxDeleteMain = deleteMainSrc.search(/from\('clinics'\)\s*\.delete\(\)/)
        expect(idxGuardMain).toBeGreaterThan(-1)
        expect(idxDeleteMain).toBeGreaterThan(idxGuardMain)

        const deleteAltSrc = fs
            .readFileSync(path.join(ROOT, 'app/api/super-admin/clinics/delete/route.ts'), 'utf8')
            .replace(/\r\n/g, '\n')
        const idxGuardAlt = deleteAltSrc.indexOf("source: 'super_admin_delete_alt'")
        const idxDeleteAlt = deleteAltSrc.search(/from\('clinics'\)\s*\.delete\(\)/)
        expect(idxGuardAlt).toBeGreaterThan(-1)
        expect(idxDeleteAlt).toBeGreaterThan(idxGuardAlt)
    })
})
