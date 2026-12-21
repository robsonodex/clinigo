import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()

function readProjectFile(relPath: string): string {
    return fs.readFileSync(path.join(ROOT, relPath), 'utf8')
}

describe('Hardening de agendamento manual (observabilidade, LGPD e UX OUTSIDE_SCHEDULE)', () => {
    describe('POST /api/appointments/manual', () => {
        const routeSource = readProjectFile('app/api/appointments/manual/route.ts')

        test('seleciona a coluna email ao buscar o perfil do usuario em users', () => {
            expect(routeSource).toContain(".select('id, role, clinic_id, is_coordinator, email')")
        })

        test('registra WARN estruturado sem PII para todos os motivos de recusa 400 e 409', () => {
            expect(routeSource).toContain('WARN [APPOINTMENTS_MANUAL]')
            const expectedCodes = [
                'MISSING_REQUIRED_FIELDS',
                'INVALID_MODALITY',
                'MISSING_STUDENT',
                'MISSING_PATIENT',
                'MISSING_QUICK_REGISTRATION_FIELDS',
                'PATIENT_CLINIC_MISMATCH',
                'LOCK_MISMATCH',
                'OUTSIDE_SCHEDULE',
                'CONFLICT_APPOINTMENT',
                'CONFLICT_BLOCK',
                'CONFLICT_CO_DOCTOR',
                'CONFLICT_UNIQUE_23505',
            ]
            for (const code of expectedCodes) {
                expect(routeSource).toContain(`'${code}'`)
            }
        })

        test('nao expoe patient.email nem patient.phone em chamadas de console (LGPD)', () => {
            const consoleLines = routeSource
                .split(/\r?\n/)
                .filter((line) => /\bconsole\.(log|info|warn|error)\b/.test(line))

            for (const line of consoleLines) {
                expect(line).not.toContain('patient.email')
                expect(line).not.toContain('patient.phone')
                expect(line).not.toContain('patient?.email')
                expect(line).not.toContain('patient?.phone')
            }
        })

        test('trata violacao 23505 como WARN 409 em vez de console.error', () => {
            expect(routeSource).toMatch(/if\s*\(isUniqueViolation\)\s*\{\s*logManualRejection\(409,\s*'CONFLICT_UNIQUE_23505'/)
        })
    })

    describe('ManualAppointmentModal (fluxo OUTSIDE_SCHEDULE e encaixe autorizado)', () => {
        const modalSource = readProjectFile('components/appointments/ManualAppointmentModal.tsx')

        test('aciona setShowScheduleWarning e alerta persistente quando a API devolve 400 OUTSIDE_SCHEDULE', () => {
            expect(modalSource).toContain("response.status === 400 && errorBody.code === 'OUTSIDE_SCHEDULE'")
            expect(modalSource).toContain('setShowScheduleWarning(true)')
            expect(modalSource).toContain("type: 'OUTSIDE_SCHEDULE'")
        })

        test('oferece acao direta de encaixe autorizado para BLOCK e OUTSIDE_SCHEDULE com padrao de botao e toque mobile', () => {
            expect(modalSource).toContain("manualConflict.type === 'BLOCK' || manualConflict.type === 'OUTSIDE_SCHEDULE'")
            expect(modalSource).toContain('Confirmar como encaixe autorizado')
            expect(modalSource).toContain('min-h-[44px]')
            expect(modalSource).toContain('rounded-md')
        })

        test('limpa showScheduleWarning e scheduleWarningMessage ao alterar selecao ou fechar o modal', () => {
            const resetMatches = modalSource.match(/setShowScheduleWarning\(false\)/g) || []
            expect(resetMatches.length).toBeGreaterThanOrEqual(3)
        })
    })

    describe('booking-form-premium (alinhamento de payload e Padrao Premium)', () => {
        const bookingSource = readProjectFile('components/agenda/booking-form-premium.tsx')

        test('envia appointment_date, appointment_time e duration_minutes para /api/appointments/manual', () => {
            expect(bookingSource).toContain('appointment_date: appointmentDate')
            expect(bookingSource).toContain('appointment_time: appointmentTime')
            expect(bookingSource).toContain('duration_minutes: duration')
            expect(bookingSource).not.toContain("date: selectedDateTime.split('T')[0]")
        })

        test('preserva renderizacao durante confirmacao sem confetti, emojis ou animate-pulse', () => {
            expect(bookingSource).toContain("state.status === 'locked' || state.status === 'confirming'")
            expect(bookingSource).not.toContain('canvas-confetti')
            expect(bookingSource).not.toContain('animate-pulse')
            expect(bookingSource).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u)
        })
    })
})
