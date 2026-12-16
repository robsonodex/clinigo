import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(__dirname, '..', '..')

function readRepoFile(relPath: string): string {
    return fs.readFileSync(path.join(ROOT, relPath), 'utf8')
}

describe('Paridade de Esquema Real — system_logs (target_clinic_id), Exclusão de Clínica e 4 Rotas Financeiras', () => {
    const deleteAltRoute = readRepoFile('app/api/super-admin/clinics/delete/route.ts')
    const deleteIdRoute = readRepoFile('app/api/super-admin/clinics/[id]/route.ts')
    const entriesRoute = readRepoFile('app/api/financial/entries/route.ts')
    const entryByIdRoute = readRepoFile('app/api/financial/entries/[id]/route.ts')
    const payRoute = readRepoFile('app/api/financial/entries/[id]/pay/route.ts')
    const summaryRoute = readRepoFile('app/api/financial/summary/route.ts')

    const GHOST_CHILD_TABLES = [
        "'tasks'",
        "'contracts'",
        "'patient_intakes'",
        "'exams'",
        "'treatment_plans'",
        "'financial_transactions'",
        "'clinic_services'",
        "'crm_deals'",
        "'system_logs'",
    ]

    it('deve desvincular system_logs por target_clinic_id e remover 8 tabelas inexistentes nas 2 rotas de exclusão de clínica', () => {
        for (const src of [deleteAltRoute, deleteIdRoute]) {
            expect(src).toContain(
                ".from('system_logs').update({ target_clinic_id: null }).eq('target_clinic_id', clinicId)"
            )
            const childBlock = src.match(/const childTables = \[[\s\S]*?\]/)?.[0] || ''
            expect(childBlock.length).toBeGreaterThan(20)
            for (const ghost of GHOST_CHILD_TABLES) {
                expect(childBlock).not.toContain(ghost)
            }
        }
    })

    it('deve gravar audit_logs apenas com entity_type, entity_id e severity válidos em clinics/[id]', () => {
        expect(deleteIdRoute).not.toContain('resource_type:')
        expect(deleteIdRoute).not.toContain('resource_id:')
        expect(deleteIdRoute).toContain("entity_type: 'clinics'")
        expect(deleteIdRoute).toContain("severity: 'critical'")
        expect(deleteIdRoute).toContain("severity: 'warning'")
        expect(deleteIdRoute).toContain("severity: 'info'")
    })

    it('deve usar somente colunas reais de financial_entries em /api/financial/entries', () => {
        const insertBlock = entriesRoute.match(/\.insert\(\{[\s\S]*?\}\)/)?.[0] || ''
        expect(insertBlock.length).toBeGreaterThan(20)
        expect(insertBlock).not.toContain('competence_date')
        expect(insertBlock).not.toContain('discount')
        expect(insertBlock).not.toContain('notes')
        expect(insertBlock).not.toContain('recurrence')
        expect(insertBlock).not.toContain('document_number')
        expect(insertBlock).not.toContain('tags')
        expect(entriesRoute).not.toContain('recurrence_parent_id')
        expect(entriesRoute).not.toContain(".eq('patient_id'")
        expect(entriesRoute).not.toContain(".eq('doctor_id'")
        expect(entriesRoute).not.toContain('account_id')
        expect(entriesRoute).toContain("reference_type: 'RECURRENCE'")
        expect(entriesRoute).toContain('reference_id: parentEntry.id')
        expect(entriesRoute).toContain('type: entry_type')
    })

    it('deve eliminar colunas fantasmas e tabela inexistente financial_entry_payments em /api/financial/entries/[id]', () => {
        expect(entryByIdRoute).not.toContain('financial_entry_payments')
        expect(entryByIdRoute).not.toContain('updatePayload.paid_date')
        expect(entryByIdRoute).not.toContain('updatePayload.amount_paid')
        expect(entryByIdRoute).not.toContain('updatePayload.discount')
        expect(entryByIdRoute).not.toContain('updatePayload.competence_date')
        expect(entryByIdRoute).not.toContain('updatePayload.notes')
        expect(entryByIdRoute).not.toContain('updatePayload.supplier')
        expect(entryByIdRoute).not.toContain('updatePayload.document_number')
        expect(entryByIdRoute).toContain('updatePayload.payment_date')
        expect(entryByIdRoute).toContain('updatePayload.paid_at')
    })

    it('deve liquidar pagamento direto nas colunas reais de financial_entries em /api/financial/entries/[id]/pay', () => {
        expect(payRoute).not.toContain('financial_entry_payments')
        expect(payRoute).not.toContain('amount_paid')
        expect(payRoute).not.toContain('discount')
        expect(payRoute).not.toContain('interest')
        expect(payRoute).toContain('payment_date: paymentDateStr')
        expect(payRoute).toContain('paid_at: paidAtIso')
    })

    it('deve eliminar RPCs inexistentes, colunas fantasmas e aplicar RBAC em /api/financial/summary', () => {
        expect(summaryRoute).not.toContain("rpc('get_financial_summary'")
        expect(summaryRoute).not.toContain("rpc('get_cash_flow'")
        expect(summaryRoute).not.toContain("rpc('get_expenses_by_category'")
        expect(summaryRoute).not.toContain('amount_paid')
        expect(summaryRoute).not.toContain('paid_date')
        expect(summaryRoute).not.toContain('account_id')
        expect(summaryRoute).toContain("['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL']")
        expect(summaryRoute).toContain('resolveClinicId')
    })
})
