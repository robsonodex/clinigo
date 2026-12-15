import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(__dirname, '..', '..')

function readRepoFile(relPath: string): string {
    return fs.readFileSync(path.join(ROOT, relPath), 'utf8')
}

describe('Dashboard Radar Operacional e Meu Dia Clínico — Padrão Editorial CliniGo', () => {
    const radarSource = readRepoFile('components/dashboard/ClinicOperationalRadar.tsx')
    const dashboardPageSource = readRepoFile('app/dashboard/page.tsx')
    const myDayPageSource = readRepoFile('app/dashboard/(clinic)/meu-dia/page.tsx')
    const myDayPanelSource = readRepoFile('components/dashboard/TherapistClinicalDayPanel.tsx')
    const myDayApiSource = readRepoFile('app/api/doctor/my-day/route.ts')

    it('deve exibir "Evoluções para Assinar" sem "(30d)" no Radar Operacional', () => {
        expect(radarSource).toContain('<span>Evoluções para Assinar</span>')
        expect(radarSource).not.toContain('Evoluções para Assinar (30d)')
        expect(radarSource).not.toContain('shadow-xs')
    })

    it('deve exibir botão de acesso ao Meu Dia Clínico no Dashboard respeitando RBAC', () => {
        expect(dashboardPageSource).toContain('href="/dashboard/meu-dia"')
        expect(dashboardPageSource).toContain('Meu Dia Clínico')
        expect(dashboardPageSource).toContain(
            '(isClinicAdmin || isDoctor || (isSuperAdmin && isImpersonating))'
        )
    })

    it('deve remover o wrapper de botão flutuante antigo da página /dashboard/meu-dia', () => {
        expect(myDayPageSource).toContain('<TherapistClinicalDayPanel />')
        expect(myDayPageSource).not.toContain('Voltar ao Painel')
    })

    it('deve estruturar o Meu Dia Clínico com navegação de data, turnos, busca, filtro por profissional e fechamento clínico', () => {
        expect(myDayPanelSource).toContain('/api/doctor/my-day?date=')
        expect(myDayPanelSource).toContain('aria-label="Dia anterior"')
        expect(myDayPanelSource).toContain('aria-label="Próximo dia"')
        expect(myDayPanelSource).toContain("label: 'Manhã'")
        expect(myDayPanelSource).toContain("label: 'Tarde'")
        expect(myDayPanelSource).toContain("label: 'Noite'")
        expect(myDayPanelSource).toContain('Fechamento clínico')
        expect(myDayPanelSource).toContain('role="progressbar"')
        expect(myDayPanelSource).toContain('aria-label="Buscar paciente ou profissional"')
        expect(myDayPanelSource).toContain('aria-label="Filtrar por profissional"')
        expect(myDayPanelSource).toContain('?tab=plans')
        expect(myDayPanelSource).not.toContain('?tab=evolutions')
        expect(myDayPanelSource).not.toContain('HeartHandshake')
    })

    it('deve cumprir 100% do Padrão Premium CliniGo e PWA/Mobile no Meu Dia Clínico', () => {
        expect(myDayPanelSource).not.toContain('font-mono')
        expect(myDayPanelSource).not.toContain('shadow-xs')
        expect(myDayPanelSource).not.toContain('bg-gradient-to-')
        expect(myDayPanelSource).not.toContain('Sparkles')
        expect(myDayPanelSource).not.toContain('PartyPopper')
        expect(myDayPanelSource).not.toContain('window.confirm')
        expect(myDayPanelSource).toContain('min-h-[44px]')
        expect(myDayPanelSource).toContain('text-base sm:text-xs')
        expect(myDayPanelSource).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u)
    })

    it('deve manter isolamento multi-tenant, RBAC estrito e metadados de profissional na API /api/doctor/my-day', () => {
        expect(myDayApiSource).toContain(
            "const ALLOWED_ROLES = new Set(['DOCTOR', 'CLINIC_ADMIN', 'SUPER_ADMIN'])"
        )
        expect(myDayApiSource).toContain("cookieStore.get('impersonation_clinic_id')")
        expect(myDayApiSource).toContain(".eq('clinic_id', clinicId)")
        expect(myDayApiSource).toContain(".not('patient_id', 'is', null)")
        expect(myDayApiSource).toContain('isClinicWideView')
        expect(myDayApiSource).toContain('doctorName:')
        expect(myDayApiSource).toContain('doctorSpecialty:')
        expect(myDayApiSource).toContain('therapyModality:')
        expect(myDayApiSource).toContain("eq('co_doctor_id', doctorRow.id)")
    })
})
