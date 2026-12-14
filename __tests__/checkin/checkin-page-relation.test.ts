import fs from 'node:fs'
import path from 'node:path'

describe('Pre-Check-in public page (/checkin/[appointmentId]) PostgREST relation guard', () => {
    const filePath = path.join(process.cwd(), 'app', 'checkin', '[appointmentId]', 'page.tsx')
    const source = fs.readFileSync(filePath, 'utf8')

    it('disambiguates appointments -> doctors with explicit appointments_doctor_id_fkey hint (prevents PGRST201)', () => {
        expect(source).toContain('doctors!appointments_doctor_id_fkey')
        const appointmentsBlockStart = source.indexOf(".from('appointments')")
        const walkInBlockStart = source.indexOf(".from('walk_in_registrations')")
        expect(appointmentsBlockStart).toBeGreaterThan(-1)
        expect(walkInBlockStart).toBeGreaterThan(appointmentsBlockStart)
        const appointmentsQuery = source.slice(appointmentsBlockStart, walkInBlockStart)
        expect(appointmentsQuery).toContain('doctors!appointments_doctor_id_fkey')
        expect(appointmentsQuery).not.toMatch(/(?:^|\s)doctors\s*\(/m)

        const walkInQuery = source.slice(walkInBlockStart, walkInBlockStart + 600)
        expect(walkInQuery).not.toContain('appointments_doctor_id_fkey')
    })

    it('resolves doctor name from nested user.full_name and accepts SCHEDULED appointments', () => {
        expect(source).toContain('?.user?.full_name')
        expect(source).toContain("'SCHEDULED'")
    })

    it('parses YYYY-MM-DD dates with midday anchor to avoid BRT off-by-one shift', () => {
        expect(source).toContain('T12:00:00')
    })
})
