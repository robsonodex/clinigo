/**
 * @jest-environment node
 */
import fs from 'fs'
import path from 'path'

jest.unmock('@/lib/whatsapp/service')

jest.mock('qrcode', () => ({
    toDataURL: jest.fn(async () => 'data:image/png;base64,test'),
}))

jest.mock('pino', () => () => ({
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
    trace: jest.fn(),
    child: jest.fn(),
}))

jest.mock('@whiskeysockets/baileys', () => ({
    makeWASocket: jest.fn(),
    DisconnectReason: {
        loggedOut: 401,
        connectionReplaced: 440,
        timedOut: 408,
        restartRequired: 515,
        badSession: 500,
    },
    fetchLatestBaileysVersion: jest.fn(async () => ({ version: [2, 3000, 1] })),
    makeCacheableSignalKeyStore: jest.fn((keys: any) => keys),
    initAuthCreds: jest.fn(() => ({})),
    BufferJSON: { reviver: undefined, replacer: undefined },
    proto: {},
}))

const mockGetUser = jest.fn()
const mockUsersSingle = jest.fn()
const mockStorageUpload = jest.fn()
const mockStorageGetPublicUrl = jest.fn()
const mockClinicsEq = jest.fn()

jest.mock('@/lib/supabase/server', () => ({
    createClient: jest.fn(async () => ({
        auth: { getUser: mockGetUser },
    })),
    createServiceRoleClient: jest.fn(() => ({
        from: jest.fn((table: string) => {
            if (table === 'users') {
                return {
                    select: jest.fn(() => ({
                        eq: jest.fn(() => ({
                            single: mockUsersSingle,
                        })),
                    })),
                }
            }
            if (table === 'clinics') {
                return {
                    update: jest.fn(() => ({
                        eq: mockClinicsEq,
                    })),
                }
            }
            return {}
        }),
        storage: {
            from: jest.fn(() => ({
                upload: mockStorageUpload,
                getPublicUrl: mockStorageGetPublicUrl,
            })),
        },
    })),
}))

import { shouldIgnoreWhatsAppJid } from '@/lib/whatsapp/service'
import { processClinicLogoUpload } from '@/lib/services/clinic-logo-upload'

describe('Blindagem dos incidentes de producao (09/12/2026)', () => {
    beforeEach(() => {
        jest.clearAllMocks()
    })

    describe('1. Baileys: filtro de JIDs, opcoes do socket e patch deterministico', () => {
        it('shouldIgnoreWhatsAppJid ignora grupos, broadcasts, status e canais preservando chats individuais', () => {
            expect(shouldIgnoreWhatsAppJid('120363000000000000@g.us')).toBe(true)
            expect(shouldIgnoreWhatsAppJid('status@broadcast')).toBe(true)
            expect(shouldIgnoreWhatsAppJid('12345@broadcast')).toBe(true)
            expect(shouldIgnoreWhatsAppJid('1203630000@newsletter')).toBe(true)
            expect(shouldIgnoreWhatsAppJid('')).toBe(true)
            expect(shouldIgnoreWhatsAppJid(null)).toBe(true)

            expect(shouldIgnoreWhatsAppJid('5521999998888@s.whatsapp.net')).toBe(false)
            expect(shouldIgnoreWhatsAppJid('123456789012345@lid')).toBe(false)
        })

        it('lib/whatsapp/service.ts desativa HistorySync, initQueries e configura shouldIgnoreJid', () => {
            const src = fs.readFileSync(path.join(process.cwd(), 'lib/whatsapp/service.ts'), 'utf8')
            expect(src).toContain('shouldSyncHistoryMessage: () => false')
            expect(src).toContain('shouldIgnoreJid: shouldIgnoreWhatsAppJid')
            expect(src).toContain('fireInitQueries: false')
            expect(src).toContain('markOnlineOnConnect: false')
            expect(src).toContain('emitOwnEvents: false')
        })

        it('package.json e Dockerfile acionam scripts/patch-baileys.mjs no postinstall', () => {
            const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'))
            const dockerfile = fs.readFileSync(path.join(process.cwd(), 'Dockerfile'), 'utf8')
            const patchScript = fs.readFileSync(path.join(process.cwd(), 'scripts/patch-baileys.mjs'), 'utf8')

            expect(pkg.scripts.postinstall).toBe('node scripts/patch-baileys.mjs')
            expect(dockerfile).toContain('COPY scripts/patch-baileys.mjs ./scripts/patch-baileys.mjs')
            expect(dockerfile.indexOf('COPY scripts/patch-baileys.mjs')).toBeLessThan(
                dockerfile.indexOf('RUN npm install --legacy-peer-deps')
            )
            expect(patchScript).toContain('CLINIGO_SAFE_STUB_PARAM_PATCH')
            expect(patchScript).toContain('CLINIGO_SAFE_OFFLINE_PROCESSOR_PATCH')
        })

        it('node_modules/@whiskeysockets/baileys local esta patched contra SyntaxError e trava offline', () => {
            const pmPath = path.join(process.cwd(), 'node_modules/@whiskeysockets/baileys/lib/Utils/process-message.js')
            const mrPath = path.join(process.cwd(), 'node_modules/@whiskeysockets/baileys/lib/Socket/messages-recv.js')
            if (fs.existsSync(pmPath) && fs.existsSync(mrPath)) {
                expect(fs.readFileSync(pmPath, 'utf8')).toContain('CLINIGO_SAFE_STUB_PARAM_PATCH')
                expect(fs.readFileSync(mrPath, 'utf8')).toContain('CLINIGO_SAFE_OFFLINE_PROCESSOR_PATCH')
            }
        })
    })

    describe('2. Eliminacao de Failed to find Server Action no upload de logotipo', () => {
        it('rejeita arquivo nao-imagem e arquivo acima de 5 MB', async () => {
            const invalidTypeForm = new FormData()
            invalidTypeForm.append('clinicId', 'clinic-1')
            invalidTypeForm.append('file', new File(['texto'], 'doc.txt', { type: 'text/plain' }))

            const resType = await processClinicLogoUpload(invalidTypeForm)
            expect(resType.success).toBe(false)
            expect(resType.status).toBe(400)

            const oversizedForm = new FormData()
            oversizedForm.append('clinicId', 'clinic-1')
            const bigBytes = new Uint8Array(5 * 1024 * 1024 + 10)
            oversizedForm.append('file', new File([bigBytes], 'big.png', { type: 'image/png' }))

            const resSize = await processClinicLogoUpload(oversizedForm)
            expect(resSize.success).toBe(false)
            expect(resSize.status).toBe(400)
        })

        it('retorna 401 sem sessao e 403 para admin de outra clinica', async () => {
            const validForm = new FormData()
            validForm.append('clinicId', 'clinic-target')
            validForm.append('file', new File([new Uint8Array([137, 80, 78, 71])], 'logo.png', { type: 'image/png' }))

            mockGetUser.mockResolvedValueOnce({ data: { user: null } })
            const unauth = await processClinicLogoUpload(validForm)
            expect(unauth.success).toBe(false)
            expect(unauth.status).toBe(401)

            mockGetUser.mockResolvedValueOnce({ data: { user: { id: 'user-1' } } })
            mockUsersSingle.mockResolvedValueOnce({ data: { role: 'CLINIC_ADMIN', clinic_id: 'clinic-other' } })
            const forbidden = await processClinicLogoUpload(validForm)
            expect(forbidden.success).toBe(false)
            expect(forbidden.status).toBe(403)
        })

        it('realiza upload com sucesso para CLINIC_ADMIN da propria clinica', async () => {
            const validForm = new FormData()
            validForm.append('clinicId', 'clinic-ok')
            validForm.append('file', new File([new Uint8Array([137, 80, 78, 71])], 'marca.png', { type: 'image/png' }))

            mockGetUser.mockResolvedValueOnce({ data: { user: { id: 'user-admin' } } })
            mockUsersSingle.mockResolvedValueOnce({ data: { role: 'CLINIC_ADMIN', clinic_id: 'clinic-ok' } })
            mockStorageUpload.mockResolvedValueOnce({ error: null })
            mockStorageGetPublicUrl.mockReturnValueOnce({ data: { publicUrl: 'https://db.clinigo.app/storage/v1/object/public/clinic-assets/clinic-ok/logo.png' } })
            mockClinicsEq.mockResolvedValueOnce({ error: null })

            const ok = await processClinicLogoUpload(validForm)
            expect(ok.success).toBe(true)
            expect(ok.status).toBe(200)
            expect(ok.url).toContain('clinic-ok/logo.png')
            expect(mockStorageUpload).toHaveBeenCalledTimes(1)
        })

        it('componentes de logotipo chamam POST /api/clinics/logo e nao importam Server Action', () => {
            const modalSrc = fs.readFileSync(path.join(process.cwd(), 'components/sidebar/clinic-logo-modal.tsx'), 'utf8')
            const pageSrc = fs.readFileSync(path.join(process.cwd(), 'app/dashboard/(clinic)/configuracoes/page.tsx'), 'utf8')

            expect(modalSrc).toContain("fetch('/api/clinics/logo'")
            expect(modalSrc).not.toContain('actions/white-label')
            expect(pageSrc).toContain("fetch('/api/clinics/logo'")
            expect(pageSrc).not.toContain('actions/white-label')
        })
    })

    describe('3. Alinhamento das regras de conflito 409 nas APIs de agendamento', () => {
        it('recurring/route.ts exclui CANCELLED, COMPLETED, NO_SHOW e BLOCK, isola clinic_id e suporta skip_conflicts', () => {
            const src = fs.readFileSync(path.join(process.cwd(), 'app/api/appointments/recurring/route.ts'), 'utf8')
            expect(src).toContain('.not(\'status\', \'in\', \'("CANCELLED","COMPLETED","NO_SHOW")\')')
            expect(src).toContain("appt.appointment_type !== 'BLOCK'")
            expect(src).toContain(".eq('clinic_id', clinicId)")
            expect(src).toContain('skip_conflicts?: boolean')
            expect(src).toContain('available_dates_count')
            // Nao deve encadear dois .or() na query do co_doctor_id
            expect(src).not.toMatch(/\.or\([^)]*co_doctor_id[^)]*\)\s*\.or\(/)
        })

        it('recurring/[id]/route.ts alinha PATCH de serie ao indice unico parcial e isola clinic_id', () => {
            const src = fs.readFileSync(path.join(process.cwd(), 'app/api/appointments/recurring/[id]/route.ts'), 'utf8')
            expect(src).toContain('.not(\'status\', \'in\', \'("CANCELLED","COMPLETED","NO_SHOW")\')')
            expect(src).toContain("c.appointment_type !== 'BLOCK'")
            expect(src).toContain('c.series_id !== seriesId')
            expect(src).toContain(".eq('clinic_id', effectiveClinicId)")
        })

        it('manual/route.ts remove jargao tecnico de 409, normaliza horario e diferencia BLOCK em encaixe', () => {
            const src = fs.readFileSync(path.join(process.cwd(), 'app/api/appointments/manual/route.ts'), 'utf8')
            expect(src).not.toContain('Use /api/appointments/check-availability primeiro')
            expect(src).toContain('buildTimeVariants')
            expect(src).toContain("conflict_type: 'APPOINTMENT'")
            expect(src).toContain("conflict_type: 'BLOCK'")
            expect(src).toContain('!body.overrides?.ignore_schedule_constraints')
        })

        it('modais de agendamento oferecem trava anti-duplo clique e opcao de pular conflitos', () => {
            const recurringModal = fs.readFileSync(path.join(process.cwd(), 'components/appointments/RecurringAppointmentModal.tsx'), 'utf8')
            const manualModal = fs.readFileSync(path.join(process.cwd(), 'components/appointments/ManualAppointmentModal.tsx'), 'utf8')

            expect(recurringModal).toContain('submitLockRef')
            expect(recurringModal).toContain('skip_conflicts')
            expect(recurringModal).toContain('formatIsoDatePtBr')
            expect(manualModal).toContain('submitLockRef')
            expect(manualModal).toContain('manualConflict')
            expect(manualModal).toContain('Confirmar como encaixe autorizado')
        })
    })
})
