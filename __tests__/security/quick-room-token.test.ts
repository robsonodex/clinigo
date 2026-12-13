import { issueQuickRoomTokens, verifyQuickRoomToken } from '@/lib/video/quick-room-token'

describe('Teleconsulta Instantânea — Tokens Assinados HMAC-SHA256 (quick-room-token)', () => {
    const originalSecret = process.env.VIDEO_ROOM_SECRET

    beforeAll(() => {
        process.env.VIDEO_ROOM_SECRET = 'test-hmac-secret-clinigo-2026'
    })

    afterAll(() => {
        if (originalSecret === undefined) delete process.env.VIDEO_ROOM_SECRET
        else process.env.VIDEO_ROOM_SECRET = originalSecret
    })

    it('deve emitir e validar tokens legítimos de paciente e profissional para sala instantânea', () => {
        const issued = issueQuickRoomTokens({
            clinicId: '11111111-1111-4111-8111-111111111111',
            clinicName: 'Clínica Exemplo',
            clinicSlug: 'clinica-exemplo',
            patientName: 'Paciente Fictício',
            doctorName: 'Dra. Teste',
            ttlHours: 2,
        })

        expect(issued.roomId.startsWith('quick_')).toBe(true)
        expect(issued.patientToken.startsWith('patient_')).toBe(true)
        expect(issued.doctorToken.startsWith('doctor_')).toBe(true)

        const patientVerified = verifyQuickRoomToken(issued.roomId, issued.patientToken, 'patient')
        expect(patientVerified).not.toBeNull()
        expect(patientVerified?.c).toBe('11111111-1111-4111-8111-111111111111')
        expect(patientVerified?.cn).toBe('Clínica Exemplo')
        expect(patientVerified?.dn).toBe('Dra. Teste')

        const doctorVerified = verifyQuickRoomToken(issued.roomId, issued.doctorToken, 'doctor')
        expect(doctorVerified).not.toBeNull()
        expect(doctorVerified?.role).toBe('doctor')
    })

    it('deve rejeitar tokens antigos previsíveis (patient_123), troca de papel, troca de sala ou assinatura adulterada', () => {
        const issued = issueQuickRoomTokens({
            clinicId: '11111111-1111-4111-8111-111111111111',
            clinicName: 'Clínica Exemplo',
            clinicSlug: 'clinica-exemplo',
        })

        expect(verifyQuickRoomToken(issued.roomId, 'patient_12345', 'patient')).toBeNull()
        expect(verifyQuickRoomToken(issued.roomId, issued.patientToken, 'doctor')).toBeNull()
        expect(verifyQuickRoomToken('quick_outra_sala', issued.patientToken, 'patient')).toBeNull()
        expect(verifyQuickRoomToken(issued.roomId, issued.patientToken + 'x', 'patient')).toBeNull()
        expect(verifyQuickRoomToken(issued.roomId, '', 'patient')).toBeNull()
    })

    it('deve rejeitar tokens expirados', () => {
        const expired = issueQuickRoomTokens({
            clinicId: '11111111-1111-4111-8111-111111111111',
            clinicName: 'Clínica Exemplo',
            clinicSlug: 'clinica-exemplo',
            ttlHours: -1,
        })

        expect(verifyQuickRoomToken(expired.roomId, expired.patientToken, 'patient')).toBeNull()
    })
})
