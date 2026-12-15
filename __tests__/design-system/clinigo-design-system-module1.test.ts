import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(__dirname, '..', '..')

function readProjectFile(relPath: string): string {
    return fs.readFileSync(path.join(ROOT, relPath), 'utf8')
}

describe('CliniGO Design System — Regressão Módulo 0 e Módulo 1', () => {
    test('globals.css aplica border-radius 8px inclusive para [role="combobox"] (SelectTrigger)', () => {
        const css = readProjectFile('app/globals.css')
        expect(css).toContain('[role="combobox"]:not(.rounded-full)')
        expect(css).not.toContain(':not([role="combobox"])')
    })

    test('Pacientes não usa font-mono nem header Ações Rápidas cortado nem banner gigante de LGPD', () => {
        const src = readProjectFile('app/dashboard/(clinic)/pacientes/page.tsx')
        expect(src).not.toContain('font-mono')
        expect(src).not.toContain('LGPD Security Banner - Extremely Sophisticated')
        expect(src).not.toContain('bg-slate-900 hover:bg-slate-800')
        expect(src).toContain('tabular-nums whitespace-nowrap')
    })

    test('Prontuários remove gradientes arco-íris, rounded-xs quadrado e botão Psicomotricidade hardcoded', () => {
        const src = readProjectFile('app/dashboard/(clinic)/prontuarios/page.tsx')
        expect(src).not.toContain('linear-gradient(')
        expect(src).not.toContain('rounded-xs')
        expect(src).not.toContain('Abrir Ficha de Psicomotricidade deste paciente')
    })

    test('Ficha 360º promove Evoluções, Avaliações e Planos de Sessão para abas de 1º nível preservando ?tab=clinical', () => {
        const src = readProjectFile('app/dashboard/(clinic)/pacientes/[id]/page.tsx')
        expect(src).toContain("value=\"evolutions\"")
        expect(src).toContain("value=\"assessments\"")
        expect(src).toContain("value=\"plans\"")
        expect(src).toContain("case 'clinical':")
    })

    test('PatientEvolutions possui botão Nova Evolução e integra sessões de planos_sessao', () => {
        const src = readProjectFile('components/patients/PatientEvolutions.tsx')
        expect(src).toContain('Nova Evolução')
        expect(src).toContain("from('planos_sessao')")
        expect(src).not.toContain('Jornada em Branco')
    })

    test('PatientSessionPlansHub corrige slug ABA, rota terapia-ocupacional e rota /dashboard/manual-evolucao', () => {
        const src = readProjectFile('components/patients/PatientSessionPlansHub.tsx')
        expect(src).toContain("slug: 'intervencao_precoce_aba'")
        expect(src).toContain('/planos-sessao/intervencao-precoce-aba')
        expect(src).toContain('/planos-sessao/terapia-ocupacional')
        expect(src).toContain('href="/dashboard/manual-evolucao"')
        expect(src).not.toContain('terapia_aba')
        expect(src).not.toContain('/planos-sessao/terapia_ocupacional')
        expect(src).not.toContain('/manual-evolucao`')
    })

    test('Boletim da Família exibe logo da clínica e logo oficial CliniGo em tela e impressão', () => {
        const src = readProjectFile('components/family-portal/FamilyPortalPublicView.tsx')
        expect(src).toContain('initialData.clinicLogoUrl')
        expect(src).toContain('src="/logo_white.svg"')
        expect(src).toContain('src="/logo_black.svg"')
        expect(src).not.toContain('font-mono')
    })

    test('Novo Agendamento fecha o modal principal quando AppointmentSuccessModal abre e remove gradiente azul', () => {
        const manualModal = readProjectFile('components/appointments/ManualAppointmentModal.tsx')
        const successModal = readProjectFile('components/dashboard/AppointmentSuccessModal.tsx')
        expect(manualModal).toContain('open={open && !showSuccessModal}')
        expect(successModal).not.toContain('bg-gradient-to-br')
    })

    test('Recepção aplica atualização otimista em Exibir Funções sem travar switches', () => {
        const src = readProjectFile('app/dashboard/(clinic)/recepcao/page.tsx')
        expect(src).not.toContain('disabled={savingModules}')
        expect(src).toContain('modulesSaveTimerRef')
    })

    test('Middleware ignora prefetches RSC no log [ACESSO], sanitiza headers internos e libera check-in por capture_token', () => {
        const src = readProjectFile('middleware.ts')
        expect(src).toContain('next-router-prefetch')
        expect(src).toContain('!isPrefetchRequest')
        expect(src).toContain('INTERNAL_AUTH_HEADERS')
        expect(src).toContain('createSanitizedHeaders')
        expect(src).toContain('/^\\/api\\/checkin\\/[A-Za-z0-9_-]{8,}\\/(confirm|escalate|signature)$/')
    })

    test('Relatórios não repassa MouseEvent como AbortSignal em onClick', () => {
        const src = readProjectFile('app/dashboard/(clinic)/relatorios/page.tsx')
        expect(src).not.toContain('onClick={fetchData}')
        expect(src).toContain('onClick={() => fetchData()}')
    })

    test('Agendamentos do Paciente permite cancelar SCHEDULED e alinha ações em largura consistente', () => {
        const src = readProjectFile('app/dashboard/(clinic)/pacientes/[id]/page.tsx')
        expect(src).toContain("['SCHEDULED', 'CONFIRMED', 'PENDING_PAYMENT']")
        expect(src).toContain('sm:w-[124px]')
    })
})
