import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(__dirname, '..', '..')

function readRepoFile(relPath: string): string {
    return fs.readFileSync(path.join(ROOT, relPath), 'utf8')
}

describe('Cancelamento de Assinatura Auditado e Blindagem 42703 do Financeiro', () => {
    const migrationSql = readRepoFile(
        'supabase/migrations/20261216143000_add_clinic_subscription_cancellation_columns.sql'
    )
    const cancelApi = readRepoFile('app/api/billing/cancel-subscription/route.ts')
    const assinaturaPage = readRepoFile('app/dashboard/(clinic)/configuracoes/assinatura/page.tsx')
    const executiveApi = readRepoFile('app/api/financial/dashboard/executive/route.ts')
    const dreApi = readRepoFile('app/api/financial/dre/route.ts')
    const revenueMixApi = readRepoFile('app/api/financial/revenue-mix/route.ts')
    const productionSummaryApi = readRepoFile('app/api/financial/production-summary/route.ts')

    it('deve conter migração aditiva segura com reload de schema e script de rollback para clinics', () => {
        expect(migrationSql).toContain('ADD COLUMN IF NOT EXISTS subscription_status TEXT')
        expect(migrationSql).toContain('ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ')
        expect(migrationSql).toContain('ADD COLUMN IF NOT EXISTS cancellation_reason TEXT')
        expect(migrationSql).toContain("NOTIFY pgrst, 'reload schema'")
        expect(migrationSql).toContain('ROLLBACK SCRIPT')
    })

    it('deve exigir RBAC estrito, resolveClinicId e auditoria info em POST /api/billing/cancel-subscription', () => {
        expect(cancelApi).toContain("const ALLOWED_ROLES = new Set(['CLINIC_ADMIN', 'SUPER_ADMIN'])")
        expect(cancelApi).toContain('resolveClinicId')
        expect(cancelApi).toContain("action: 'SUBSCRIPTION_CANCELLED'")
        expect(cancelApi).toContain("severity: 'info'")
        expect(cancelApi).toContain("subscription_status: 'cancelled'")
        expect(cancelApi).toContain('already_cancelled: true')
    })

    it('deve usar a API server-side na tela de assinatura sem update direto no navegador nem erro cru em inglês', () => {
        expect(assinaturaPage).toContain("fetch('/api/billing/cancel-subscription'")
        expect(assinaturaPage).not.toMatch(/\.from\(['"]clinics['"]\)[\s\S]{0,120}\.update\(/)
        expect(assinaturaPage).toContain('schema cache|PGRST|column|does not exist')
        expect(assinaturaPage).toContain('min-h-[44px]')
        expect(assinaturaPage).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u)
    })

    it('deve eliminar consultas a colunas inexistentes (42703) em financial/dashboard/executive', () => {
        expect(executiveApi).not.toContain('health_insurance_id')
        expect(executiveApi).toContain('appointment:appointments(health_insurance_plan_id, payment_type)')
    })

    it('deve eliminar colunas inexistentes (42703) em financial/dre usando colunas reais do PostgreSQL', () => {
        expect(dreApi).not.toContain('health_insurance_id')
        expect(dreApi).not.toContain('competence_date')
        expect(dreApi).not.toContain('paid_date')
        expect(dreApi).not.toMatch(/\be\.discount\b/)
        expect(dreApi).toContain('payment_date, paid_at')
        expect(dreApi).toContain('appointment:appointments(health_insurance_plan_id, payment_type)')
    })

    it('deve eliminar colunas inexistentes (42703) e ambiguidade de FK (PGRST201) em financial/revenue-mix', () => {
        expect(revenueMixApi).not.toContain(".eq('type', 'receivable')")
        expect(revenueMixApi).not.toContain(".select('amount, health_insurance_id')")
        expect(revenueMixApi).not.toContain(".select('price, health_insurance_id')")
        expect(revenueMixApi).toContain(".eq('entry_type', 'INCOME')")
        expect(revenueMixApi).toContain('doctor:doctors!appointments_doctor_id_fkey(consultation_price)')
        expect(revenueMixApi).toContain('plan:health_insurance_plans(health_insurance_id)')
    })

    it('deve usar health_insurance_plan_id real de appointments em financial/production-summary', () => {
        expect(productionSummaryApi).not.toContain('health_insurance_id')
        expect(productionSummaryApi).toContain('health_insurance_plan_id')
    })
})
