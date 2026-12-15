import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(__dirname, '..', '..')

function readProjectFile(relPath: string): string {
    return fs.readFileSync(path.join(ROOT, relPath), 'utf8')
}

function countOccurrences(haystack: string, needle: string): number {
    return haystack.split(needle).length - 1
}

describe('Agenda CliniGo — Proposta A Editorial, Zero Redundância e Dia/Semana Instantâneo', () => {
    const agendaSrc = readProjectFile('components/ui/agenda-view.tsx')
    const roomQrSrc = readProjectFile('components/appointments/RoomQrModal.tsx')

    test('separa sem duplicação criação/bloqueio em + Novo e gestão em Ferramentas da agenda', () => {
        // + Novo (criação e bloqueio)
        expect(agendaSrc).toContain('Novo agendamento')
        expect(agendaSrc).toContain('Encaixe rápido')
        expect(agendaSrc).toContain('setIsEncaixeMode(true)')
        expect(agendaSrc).toContain('Nova série recorrente')
        expect(agendaSrc).toContain('setRecurringAppointmentOpen(true)')
        expect(agendaSrc).toContain('Bloquear horário')
        expect(agendaSrc).toContain('setBlockModalOpen(true)')

        // Ferramentas da agenda (gestão e utilidades)
        expect(agendaSrc).toContain('Gerenciar séries recorrentes')
        expect(agendaSrc).toContain('setRecurringSeriesListOpen(true)')
        expect(agendaSrc).toContain('Sugerir horário livre')
        expect(agendaSrc).toContain('setSuggestionModalOpen(true)')
        expect(agendaSrc).toContain('Registrar ausência')
        expect(agendaSrc).toContain('setAbsenceModalOpen(true)')
        expect(agendaSrc).toContain('QR Code da Sala')
        expect(agendaSrc).toContain('setQrModalOpen(true)')

        // Zero redundância entre os dois menus
        expect(countOccurrences(agendaSrc, '>Gerenciar séries recorrentes<')).toBe(1)
        expect(countOccurrences(agendaSrc, '>Nova série recorrente<')).toBe(1)
        expect(countOccurrences(agendaSrc, '>Sugerir horário livre<')).toBe(1)
        expect(countOccurrences(agendaSrc, '>Registrar ausência<')).toBe(1)
    })

    test('mantém cache semanal e placeholderData para Dia <-> Semana instantâneo sem sumir pacientes', () => {
        expect(agendaSrc).toContain("queryKey: ['appointments', weekFromStr, weekToStr]")
        expect(agendaSrc).toContain('placeholderData: (previousData) => previousData')
        expect(agendaSrc).toContain("grid-cols-[88px_1fr]")
        expect(agendaSrc).toContain('const isWeekTimeline = view === \'week\'')
    })

    test('preserva 100% dos filtros da agenda em popover flutuante com chips removíveis e trava RBAC do perfil médico', () => {
        expect(agendaSrc).toContain('filtersPopoverOpen')
        expect(agendaSrc).toContain('Buscar paciente...')
        expect(agendaSrc).toContain('Confirmados')
        expect(agendaSrc).toContain('A Confirmar')
        expect(agendaSrc).toContain('Horários livres')
        expect(agendaSrc).toContain('Ocultar cancelados')
        expect(agendaSrc).toContain('Cancelados ocultos')
        expect(agendaSrc).toContain('setBatchCleaningOpen(true)')
        expect(agendaSrc).toContain('disabled={isDoctor && !isCoordinator}')
        expect(agendaSrc).toContain('Filtros ativos:')
        // Filtro de profissionais exibe nome completo em linha própria sem esmagar com especialidade shrink-0
        expect(agendaSrc).toContain('w-[350px]')
        expect(agendaSrc).toContain('text-xs font-semibold leading-snug break-words')
        expect(agendaSrc).not.toContain('({doctor.specialty || \'Geral\'})')
    })

    test('oferece os 3 modos de visualização da grade (Cards, Paralelo e Timeline por Terapeuta) com persistência por usuário', () => {
        expect(agendaSrc).toContain("'clinigo_agenda_calendar_style'")
        expect(agendaSrc).toContain("handleChangeCalendarStyle('standard')")
        expect(agendaSrc).toContain("handleChangeCalendarStyle('timeline')")
        expect(agendaSrc).toContain("handleChangeCalendarStyle('therapist_timeline')")
        expect(agendaSrc).toContain('Cards Completos — tudo visível sem passar o mouse')
        expect(agendaSrc).toContain('Paralelo Compacto — múltiplos atendimentos lado a lado')
        expect(agendaSrc).toContain('Timeline por Terapeuta — cada profissional em sua faixa')
    })

    test('cumpre padrão premium sem window.confirm, sem gradientes e sem animações ruidosas', () => {
        expect(roomQrSrc).toContain('open?: boolean')
        expect(roomQrSrc).toContain('onOpenChange?: (open: boolean) => void')
        expect(roomQrSrc).toContain('hideTrigger?: boolean')
        expect(agendaSrc).not.toContain('window.confirm')
        expect(agendaSrc).not.toContain('bg-gradient-to-')
        expect(agendaSrc).not.toContain('animate-bounce')
        expect(agendaSrc).not.toContain('animate-pulse')
        expect(agendaSrc).not.toContain('Sparkles')
        expect(agendaSrc).toContain('min-h-[44px]')
        expect(agendaSrc).toContain('text-base sm:text-xs')
    })

    test('RecurringSeriesListModal remove o X redundante via hideCloseButton e usa prefetch + fast-path no GET', () => {
        const dialogSrc = readProjectFile('components/ui/dialog.tsx')
        const appDialogSrc = readProjectFile('app/components/ui/dialog.tsx')
        const recurringModalSrc = readProjectFile('components/appointments/RecurringSeriesListModal.tsx')
        const recurringApiSrc = readProjectFile('app/api/appointments/recurring/route.ts')
        expect(dialogSrc).toContain('hideCloseButton?: boolean')
        expect(appDialogSrc).toContain('hideCloseButton?: boolean')
        expect(recurringModalSrc).toContain('hideCloseButton')
        expect(recurringModalSrc).toContain('placeholderData: (previousData) => previousData')
        expect(agendaSrc).toContain('prefetchRecurringSeries')
        expect(recurringApiSrc).toContain('headerUserId && headerRole && headerClinicId')
        expect(recurringApiSrc).toContain(".eq('clinic_id', effectiveClinicId)")
    })
})
