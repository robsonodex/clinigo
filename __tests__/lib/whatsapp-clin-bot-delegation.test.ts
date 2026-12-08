import fs from 'fs'
import path from 'path'

jest.unmock('@/lib/whatsapp/service')

const mockMakeWASocket = jest.fn()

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
  makeWASocket: (...args: any[]) => mockMakeWASocket(...args),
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

jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({
    from: jest.fn(() => ({
      insert: jest.fn(async () => ({ error: null })),
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          single: jest.fn(async () => ({ data: null })),
          maybeSingle: jest.fn(async () => ({ data: null })),
        })),
      })),
    })),
    storage: {
      from: jest.fn(() => ({
        download: jest.fn(async () => ({ data: null, error: new Error('not found') })),
      })),
    },
  })),
}))

import {
  sendWhatsAppMessage,
  checkInstanceStatus,
  resolveClinBotServiceUrl,
} from '@/lib/whatsapp/service'

describe('Delegacao HTTP do clin-sales-bot e limite de upload Server Actions', () => {
  const originalFetch = global.fetch
  const originalEnv = { ...process.env }

  beforeEach(() => {
    jest.clearAllMocks()
    process.env.CLIN_BOT_URL = 'https://bot.clinigo.app'
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://db.clinigo.app'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key'
  })

  afterEach(() => {
    global.fetch = originalFetch
    process.env = { ...originalEnv }
  })

  it('resolveClinBotServiceUrl nunca aponta para clinigo.app nem localhost', () => {
    process.env.CLIN_BOT_URL = 'https://clinigo.app'
    expect(resolveClinBotServiceUrl()).toBe('https://bot.clinigo.app')

    process.env.CLIN_BOT_URL = 'http://localhost:3000'
    expect(resolveClinBotServiceUrl()).toBe('https://bot.clinigo.app')

    process.env.CLIN_BOT_URL = 'https://bot.clinigo.app/'
    expect(resolveClinBotServiceUrl()).toBe('https://bot.clinigo.app')
  })

  it('sendWhatsAppMessage delega clin-sales-bot via POST /clin/send sem abrir socket Baileys local', async () => {
    const fetchMock = jest.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ success: true }),
    }))
    global.fetch = fetchMock as any

    await sendWhatsAppMessage('clin-sales-bot', '(21) 99999-8888', 'Novo lead teste', 'lead-notification')

    expect(mockMakeWASocket).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith(
      'https://bot.clinigo.app/clin/send',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: '5521999998888', text: 'Novo lead teste' }),
      })
    )
  })

  it('checkInstanceStatus delega clin-sales-bot para GET /clin/status sem abrir socket local', async () => {
    const fetchMock = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ connected: true, phone_number: '5521999990000', status: 'connected' }),
    }))
    global.fetch = fetchMock as any

    const status = await checkInstanceStatus('clin-sales-bot')

    expect(mockMakeWASocket).not.toHaveBeenCalled()
    expect(status).toEqual({
      connected: true,
      phone_number: '5521999990000',
      status: 'connected',
    })
  })

  it('next.config.js e white-label permitem upload de logotipo ate 5MB sem erro 413 de 1MB', () => {
    const nextConfigSrc = fs.readFileSync(path.join(process.cwd(), 'next.config.js'), 'utf8')
    const whiteLabelSrc = fs.readFileSync(path.join(process.cwd(), 'app/actions/white-label.ts'), 'utf8')
    const billingCronSrc = fs.readFileSync(path.join(process.cwd(), '.github/workflows/billing-cron.yml'), 'utf8')

    expect(nextConfigSrc).toMatch(/serverActions\s*:\s*\{[\s\S]*?bodySizeLimit\s*:\s*['"]10mb['"]/)
    expect(whiteLabelSrc).toContain('5 * 1024 * 1024')
    expect(billingCronSrc).not.toMatch(/^\s*schedule:/m)
  })
})
