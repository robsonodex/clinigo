import fs from 'node:fs'
import path from 'node:path'
import {
    formatPatientDbError,
    normalizePatientCpf,
    normalizePatientEmail,
    normalizePatientPhone,
} from '@/lib/patients/patient-input'
import { formatCPF, formatPhone } from '@/lib/utils'

const ROOT = process.cwd()

function readProjectFile(relPath: string): string {
    return fs.readFileSync(path.join(ROOT, relPath), 'utf8')
}

describe('Cadastro de pacientes sem CPF/e-mail e sanitização de logs LGPD', () => {
    describe('Normalização de campos opcionais do paciente', () => {
        test('converte CPF ausente, vazio ou sem dígitos em null para evitar colisão em UNIQUE (clinic_id, cpf)', () => {
            expect(normalizePatientCpf(undefined)).toBeNull()
            expect(normalizePatientCpf(null)).toBeNull()
            expect(normalizePatientCpf('')).toBeNull()
            expect(normalizePatientCpf('   ')).toBeNull()
            expect(normalizePatientCpf('---.___-')).toBeNull()
            expect(normalizePatientCpf('123.456.789-01')).toBe('12345678901')
        })

        test('converte e-mail ausente ou em branco em null e normaliza caixa baixa', () => {
            expect(normalizePatientEmail(undefined)).toBeNull()
            expect(normalizePatientEmail(null)).toBeNull()
            expect(normalizePatientEmail('')).toBeNull()
            expect(normalizePatientEmail('   ')).toBeNull()
            expect(normalizePatientEmail('  Exemplo@Dominio.COM  ')).toBe('exemplo@dominio.com')
        })

        test('converte telefone vazio em null e preserva telefone informado', () => {
            expect(normalizePatientPhone(undefined)).toBeNull()
            expect(normalizePatientPhone(null)).toBeNull()
            expect(normalizePatientPhone('   ')).toBeNull()
            expect(normalizePatientPhone(' (11) 99999-8888 ')).toBe('(11) 99999-8888')
        })

        test('traduz erros PostgreSQL 23505, 23502 e 23514 para mensagens claras em português', () => {
            expect(
                formatPatientDbError({
                    code: '23505',
                    message: 'duplicate key value violates unique constraint "patients_clinic_id_cpf_key"',
                })
            ).toContain('CPF')

            expect(
                formatPatientDbError({
                    code: '23502',
                    message: 'null value in column "cpf" of relation "patients" violates not-null constraint',
                })
            ).not.toContain('violates not-null constraint')

            expect(
                formatPatientDbError({
                    code: '23514',
                    message: 'new row for relation "patients" violates check constraint "valid_patient_email"',
                })
            ).toContain('e-mail válido')
        })
    })

    describe('Null-safety dos formatadores de exibição', () => {
        test('formatCPF e formatPhone não lançam exceção com null ou undefined', () => {
            expect(formatCPF(null)).toBe('')
            expect(formatCPF(undefined)).toBe('')
            expect(formatCPF('')).toBe('')
            expect(formatCPF('12345678901')).toBe('123.456.789-01')

            expect(formatPhone(null)).toBe('')
            expect(formatPhone(undefined)).toBe('')
            expect(formatPhone('')).toBe('')
            expect(formatPhone('11999998888')).toBe('(11) 99999-8888')
        })
    })

    describe('Bloqueio contra vazamento de tokens e senhas em logs de API', () => {
        test('POST /api/doctors não registra headers completos, cookies nem corpo com senha', () => {
            const source = readProjectFile('app/api/doctors/route.ts')
            expect(source).not.toContain('request.headers.entries()')
            expect(source).not.toContain('[POST /api/doctors] Auth Debug')
            expect(source).not.toContain('[POST /api/doctors] Body:')
            expect(source).not.toContain('Welcome email sent to:')
        })

        test('POST /api/clinics não registra headers completos com cookie do Super Admin', () => {
            const source = readProjectFile('app/api/clinics/route.ts')
            expect(source).not.toContain('request.headers.entries()')
            expect(source).not.toContain('[POST /api/clinics] All headers:')
            expect(source).not.toContain('Welcome email sent successfully to:')
        })

        test('migração SQL libera NULL em cpf, email e phone preservando validação de e-mail preenchido', () => {
            const migration = readProjectFile(
                'supabase/migrations/20261211140000_allow_nullable_patient_cpf_email_phone.sql'
            )
            expect(migration).toContain('ALTER COLUMN cpf DROP NOT NULL')
            expect(migration).toContain('ALTER COLUMN email DROP NOT NULL')
            expect(migration).toContain('ALTER COLUMN phone DROP NOT NULL')
            expect(migration).toContain('email IS NULL OR email ~*')
        })
    })
})
