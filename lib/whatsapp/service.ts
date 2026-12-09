/**
 * WhatsApp Service — Baileys In-Process Integration
 *
 * Sessão WebSocket via @whiskeysockets/baileys, rodando dentro do Next.js.
 * Cada clínica tem sessão isolada (Map<clinicId, socket>).
 *
 * Auth state persistido em Supabase Storage + coluna session_data (JSONB).
 * NUNCA grava nada em disco — Railway não persiste filesystem.
 *
 * Funções exportadas (mesma interface pública que a versão Evolution):
 *   createInstanceAndGetQR(clinicId) → { qr_code, status, instance_name }
 *   checkInstanceStatus(clinicId)    → { connected, phone_number, status }
 *   sendWhatsAppMessage(clinicId, phone, message, triggerSource) → void
 *   disconnectInstance(clinicId)     → void
 */

import {
  makeWASocket,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  initAuthCreds,
  BufferJSON,
  proto,
  type ConnectionState,
  type WASocket,
  type AuthenticationState,
  type SignalDataTypeMap,
} from '@whiskeysockets/baileys'
import { createClient } from '@supabase/supabase-js'
import * as QRCode from 'qrcode'
import pino from 'pino'

// ========== LOGGER ==========
const logger = pino({ level: 'warn' })

/**
 * Ignora grupos, broadcasts/status e canais na camada de protocolo do Baileys.
 * O CliniGo opera exclusivamente com chats individuais de pacientes e profissionais,
 * evitando processamento de eventos de grupo e travamentos do buffer offline.
 */
export function shouldIgnoreWhatsAppJid(jid: string | null | undefined): boolean {
  if (!jid) return true
  return (
    jid.endsWith('@g.us') ||
    jid === 'status@broadcast' ||
    jid.endsWith('@broadcast') ||
    jid.endsWith('@newsletter')
  )
}

// ========== SUPABASE ADMIN ==========

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}

const STORAGE_BUCKET = 'whatsapp-sessions'

// ========== CHATBOT CLIN — ID da sessão de vendas ==========
const CLIN_SESSION_ID = 'clin-sales-bot'
const DEFAULT_CLIN_BOT_URL = 'https://bot.clinigo.app'

export function resolveClinBotServiceUrl(): string {
  const candidate = (
    process.env.CLIN_BOT_URL ||
    process.env.WHATSAPP_SERVICE_URL ||
    DEFAULT_CLIN_BOT_URL
  ).trim()

  if (!candidate.startsWith('http') || candidate.includes('localhost')) {
    return DEFAULT_CLIN_BOT_URL
  }

  try {
    const host = new URL(candidate).hostname.toLowerCase()
    if (host === 'clinigo.app' || host === 'www.clinigo.app') {
      return DEFAULT_CLIN_BOT_URL
    }
  } catch {
    return DEFAULT_CLIN_BOT_URL
  }

  return candidate.replace(/\/$/, '')
}

// ========== IN-MEMORY SESSION MAP ==========

const MAX_RECONNECT_ATTEMPTS = 3

interface ClinicSession {
  socket: WASocket | null
  qrCode: string | null       // base64 data URI do QR
  status: 'qr' | 'connecting' | 'open' | 'close'
  phoneNumber: string | null
  connectedAt: string | null
  authState: AuthenticationState | null
  reconnectAttempts: number
  receivedPendingNotifications: boolean
}

const sessions = new Map<string, ClinicSession>()

/** Cache em memória de mensagens enviadas para atender retries do Baileys e evitar "Aguardando mensagem" */
const sentMessagesCache = new Map<string, proto.IMessage>()
const MAX_CACHED_MESSAGES = 1000

function cacheSentMessage(id: string, message: proto.IMessage) {
  if (sentMessagesCache.size >= MAX_CACHED_MESSAGES) {
    const firstKey = sentMessagesCache.keys().next().value
    if (firstKey) sentMessagesCache.delete(firstKey)
  }
  sentMessagesCache.set(id, message)
}

/** Gera chave composta: clinicId__sector */
function sessionKey(clinicId: string, sector: string = 'default'): string {
  return `${clinicId}__${sector}`
}

function getSession(clinicId: string, sector: string = 'default'): ClinicSession {
  const key = sessionKey(clinicId, sector)
  if (!sessions.has(key)) {
    sessions.set(key, {
      socket: null,
      qrCode: null,
      status: 'close',
      phoneNumber: null,
      connectedAt: null,
      authState: null,
      reconnectAttempts: 0,
      receivedPendingNotifications: false,
    })
  }
  return sessions.get(key)!
}

// ========== SUPABASE STORAGE AUTH STATE ==========

/**
 * Carrega o auth state do Supabase Storage.
 * Retorna null se não existir.
 */
async function loadAuthStateFromStorage(clinicId: string, sector: string = 'default'): Promise<any | null> {
  const supabase = getSupabaseAdmin()
  const filePath = `${clinicId}/${sector}_auth_info.json`

  try {
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .download(filePath)

    if (error || !data) return null

    const text = await data.text()
    return JSON.parse(text, BufferJSON.reviver)
  } catch {
    return null
  }
}

/**
 * Salva o auth state no Supabase Storage.
 */
async function saveAuthStateToStorage(clinicId: string, state: any, sector: string = 'default'): Promise<void> {
  const supabase = getSupabaseAdmin()
  const filePath = `${clinicId}/${sector}_auth_info.json`

  try {
    if (state && state.creds && state.creds.me && state.creds.me.id) {
      state.creds.registered = true
    }
    const jsonStr = JSON.stringify(state, BufferJSON.replacer, 2)
    const blob = new Blob([jsonStr], { type: 'application/json' })

    // Upsert: remove e re-cria
    await supabase.storage.from(STORAGE_BUCKET).remove([filePath])
    await supabase.storage.from(STORAGE_BUCKET).upload(filePath, blob, {
      contentType: 'application/json',
      upsert: true,
    })
  } catch (err) {
    console.error(`[WhatsApp] Erro ao salvar auth state (${clinicId}):`, err)
  }
}

/**
 * Remove o auth state do Supabase Storage.
 */
async function removeAuthStateFromStorage(clinicId: string, sector: string = 'default'): Promise<void> {
  const supabase = getSupabaseAdmin()
  const filePath = `${clinicId}/${sector}_auth_info.json`

  try {
    await supabase.storage.from(STORAGE_BUCKET).remove([filePath])
  } catch { /* best effort */ }
}

// ========== CUSTOM IN-MEMORY AUTH STATE ==========

/**
 * Cria um auth state que vive 100% em memória.
 * Compatível com a interface que Baileys espera.
 */
function createInMemoryAuthState(
  clinicId: string,
  sector: string = 'default',
  existingState?: any
): {
  state: AuthenticationState
  saveCreds: () => Promise<any>
} {
  // Se não há creds existentes, gerar credenciais iniciais com chaves criptográficas
  const creds = existingState?.creds || initAuthCreds()
  const keys: Record<string, Record<string, any>> = existingState?.keys || {}

  // Timer para debounce de persistência de chaves de criptografia Signal
  let saveKeysTimer: NodeJS.Timeout | null = null

  const scheduleSaveKeys = () => {
    if (saveKeysTimer) clearTimeout(saveKeysTimer)
    saveKeysTimer = setTimeout(async () => {
      try {
        const authData = { creds: state.creds, keys }
        await saveAuthStateToStorage(clinicId, authData, sector)
      } catch (err) {
        console.error(`[WhatsApp] Erro ao sincronizar chaves no Storage (${clinicId}/${sector}):`, err)
      }
    }, 2000)
  }

  const state: AuthenticationState = {
    creds: creds as any,
    keys: {
      get: async <T extends keyof SignalDataTypeMap>(type: T, ids: string[]) => {
        const result: { [id: string]: SignalDataTypeMap[T] } = {}
        for (const id of ids) {
          if (keys[type]?.[id]) {
            result[id] = keys[type][id]
          }
        }
        return result
      },
      set: async (data: any) => {
        for (const category in data) {
          if (!keys[category]) keys[category] = {}
          for (const id in data[category]) {
            keys[category][id] = data[category][id]
          }
        }
        // Quando Baileys rotaciona ou adiciona chaves criptográficas, persistir no Storage
        scheduleSaveKeys()
      },
    },
  }

  const saveCreds = async () => {
    if (saveKeysTimer) {
      clearTimeout(saveKeysTimer)
      saveKeysTimer = null
    }
    return { creds: state.creds, keys }
  }

  return { state, saveCreds }
}

// ========== CORE: INICIAR SESSÃO ==========

async function startBaileysSession(clinicId: string, sector: string = 'default'): Promise<void> {
  if (clinicId === CLIN_SESSION_ID) {
    const clinSession = getSession(clinicId, sector)
    clinSession.socket = null
    clinSession.status = 'close'
    clinSession.reconnectAttempts = 0
    console.log('[Clin WhatsApp] Sessao clin-sales-bot gerenciada exclusivamente pelo servico standalone (bot.clinigo.app). Socket in-process ignorado para evitar conflito 440.')
    return
  }

  const session = getSession(clinicId, sector)

  // Se já existe um socket ativo, não recria
  if (session.socket && session.status === 'open') return
  if (session.socket && session.status === 'connecting') return

  session.status = 'connecting'

  // Tentar carregar auth state existente do Storage
  const existingAuth = await loadAuthStateFromStorage(clinicId, sector)
  const { state, saveCreds } = createInMemoryAuthState(clinicId, sector, existingAuth || undefined)

  session.authState = state

  try {
    const { version } = await fetchLatestBaileysVersion()

    const socket = makeWASocket({
      version,
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, logger as any),
      },
      logger: logger as any,
      printQRInTerminal: false,
      browser: ['CliniGo', 'Chrome', '120.0.0'],
      generateHighQualityLinkPreview: false,
      syncFullHistory: false,
      shouldSyncHistoryMessage: () => false,
      shouldIgnoreJid: shouldIgnoreWhatsAppJid,
      fireInitQueries: false,
      markOnlineOnConnect: false,
      emitOwnEvents: false,
      getMessage: async (key: proto.IMessageKey) => {
        if (key.id) {
          const cached = sentMessagesCache.get(key.id)
          if (cached) return cached
        }
        return undefined
      },
    })

    session.socket = socket

    // ===== EVENTOS =====

    // QR Code gerado
    socket.ev.on('connection.update', async (update: Partial<ConnectionState>) => {
      const { connection, lastDisconnect, qr, receivedPendingNotifications } = update

      if (receivedPendingNotifications) {
        session.receivedPendingNotifications = true
        console.log(`[WhatsApp] Notificações pendentes recebidas para ${clinicId}/${sector}`)
      }

      if (qr) {
        // Gerar QR como data URI base64
        try {
          const qrDataUri = await QRCode.toDataURL(qr, { width: 300, margin: 2 })
          session.qrCode = qrDataUri
          session.status = 'qr'

          // Salvar QR no banco para o frontend pegar
          const supabase = getSupabaseAdmin()
          await supabase.from('whatsapp_sessions').upsert({
            clinic_id: clinicId,
            sector: sector,
            instance_name: `baileys_${clinicId.substring(0, 16)}_${sector}`,
            status: 'connecting',
            qr_code: qrDataUri,
            qr_code_expires_at: new Date(Date.now() + 45 * 1000).toISOString(),
            updated_at: new Date().toISOString(),
          } as any, { onConflict: 'clinic_id,sector' })
        } catch (err) {
          console.error('[WhatsApp] Erro ao gerar QR:', err)
        }
      }

      if (connection === 'open') {
        session.status = 'open'
        session.qrCode = null
        session.reconnectAttempts = 0
        session.receivedPendingNotifications = false

        // Extrair número do telefone
        const me = socket.user
        const phoneNumber = me?.id?.split(':')[0] || me?.id?.split('@')[0] || null
        session.phoneNumber = phoneNumber
        session.connectedAt = new Date().toISOString()

        // Salvar auth state no Storage
        const authData = await saveCreds()
        await saveAuthStateToStorage(clinicId, authData, sector)

        // Atualizar banco
        const supabase = getSupabaseAdmin()
        await supabase.from('whatsapp_sessions').upsert({
          clinic_id: clinicId,
          sector: sector,
          instance_name: `baileys_${clinicId.substring(0, 16)}_${sector}`,
          status: 'connected',
          phone_number: phoneNumber,
          connected_at: new Date().toISOString(),
          qr_code: null,
          error_message: null,
          last_health_check: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        } as any, { onConflict: 'clinic_id,sector' })

        console.log(`[WhatsApp] Clínica ${clinicId} conectada (${phoneNumber})`)
      }

      if (connection === 'close') {
        const errorObj = lastDisconnect?.error as any
        const statusCode = errorObj?.output?.statusCode
        const isLoggedOut = statusCode === DisconnectReason.loggedOut
        const isReplaced = statusCode === DisconnectReason.connectionReplaced
        const shouldReconnect = !isLoggedOut && !isReplaced && clinicId !== CLIN_SESSION_ID

        // Descrição detalhada do motivo para observabilidade e logs
        let errorDesc = 'Desconexão de rede transitória'
        if (isLoggedOut) {
          errorDesc = 'Desconectado pelo celular (Logout explícito - 401)'
        } else if (statusCode === DisconnectReason.connectionReplaced) {
          errorDesc = 'Sessão substituída em outro dispositivo (440)'
        } else if (statusCode === DisconnectReason.timedOut) {
          errorDesc = 'Tempo limite de conexão esgotado (408)'
        } else if (statusCode === DisconnectReason.restartRequired) {
          errorDesc = 'Reinício de conexão solicitado pelo WhatsApp (515)'
        } else if (statusCode === DisconnectReason.badSession) {
          errorDesc = 'Sessão corrompida (500)'
        } else if (statusCode) {
          errorDesc = `Desconexão com código ${statusCode}`
        }
        if (errorObj?.message) {
          errorDesc += ` (${errorObj.message})`
        }

        console.log(`[WhatsApp] Conexão fechada (${clinicId}/${sector}), code=${statusCode}, reconnect=${shouldReconnect}, motivo=${errorDesc}`)

        session.socket = null
        session.qrCode = null
        session.receivedPendingNotifications = false

        if (shouldReconnect) {
          // Limite de 3 tentativas em memória por ciclo (clin-sales-bot roda exclusivamente no serviço standalone)
          const maxAttempts = MAX_RECONNECT_ATTEMPTS

          if (session.reconnectAttempts < maxAttempts) {
            session.reconnectAttempts++
            session.status = 'connecting'

            // Backoff exponencial: 3s, 6s, 12s, 15s (max)
            const delay = Math.min(3000 * Math.pow(2, session.reconnectAttempts - 1), 15000)

            console.log(`[WhatsApp] Reconexão ${session.reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS} em ${delay / 1000}s (${clinicId}/${sector})`)
            setTimeout(() => startBaileysSession(clinicId, sector), delay)
          } else {
            console.log(`[WhatsApp] Limite de tentativas imediatas em memória atingido (${clinicId}/${sector}). Credenciais mantidas no Storage para auto-restauração.`)
            session.status = 'close'
            session.reconnectAttempts = 0

            // NUNCA deletar credenciais do Storage em oscilação de rede!
            // Atualizar status no banco registrando o motivo sem quebrar emparelhamento
            const supabase = getSupabaseAdmin()
            await supabase.from('whatsapp_sessions').update({
              status: 'connecting',
              error_message: `Pausa de reconexão: ${errorDesc}. Credenciais preservadas para auto-restauração.`,
              last_health_check: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            }).eq('clinic_id', clinicId).eq('sector', sector)
          }
        } else if (isReplaced) {
          // Conflito 440 (sessão ativa em outra instância): encerrar socket local preservando credenciais no Storage
          console.warn(`[WhatsApp] Sessao substituida em outra instancia (440) para ${clinicId}/${sector}. Reconexao imediata pausada preservando credenciais.`)
          session.status = 'close'
          session.reconnectAttempts = 0
        } else {
          // Logout explícito no celular (Desconectou dispositivo via WhatsApp Web) — limpar credenciais
          console.log(`[WhatsApp] Logout definitivo pelo aparelho móvel (${clinicId}/${sector})`)
          session.status = 'close'
          session.phoneNumber = null
          session.connectedAt = null
          session.reconnectAttempts = 0
          await removeAuthStateFromStorage(clinicId, sector)

          const supabase = getSupabaseAdmin()
          await supabase.from('whatsapp_sessions').update({
            status: 'disconnected',
            disconnected_at: new Date().toISOString(),
            qr_code: null,
            phone_number: null,
            error_message: errorDesc,
            updated_at: new Date().toISOString(),
          }).eq('clinic_id', clinicId).eq('sector', sector)
        }
      }
    })

    // Salvar credenciais quando atualizarem
    socket.ev.on('creds.update', async () => {
      const authData = await saveCreds()
      await saveAuthStateToStorage(clinicId, authData, sector)
    })

    // Ouvir mensagens recebidas para comandos interativos (ex: Extrato de Repasse do Profissional)
    socket.ev.on('messages.upsert', async ({ messages, type }: { messages: any[]; type: string }) => {
      if (type !== 'notify') return
      for (const msg of messages) {
        try {
          if (!msg.message || msg.key.fromMe) continue
          const remoteJid = msg.key.remoteJid
          if (!remoteJid || remoteJid.endsWith('@g.us')) continue // Ignora grupos

          const text =
            msg.message.conversation ||
            msg.message.extendedTextMessage?.text ||
            msg.message.imageMessage?.caption ||
            ''

          if (text) {
            const { isRepasseExtractCommand, processIncomingWhatsAppRepasse } = await import('@/lib/services/whatsapp-repasse')
            if (isRepasseExtractCommand(text)) {
              await processIncomingWhatsAppRepasse(clinicId, remoteJid, text, sector)
            } else {
              const { processIncomingWhatsAppAppointment } = await import('@/lib/services/whatsapp-appointment-confirmation')
              const result = await processIncomingWhatsAppAppointment(clinicId, remoteJid, text, sector)
              if (result?.responseMessage && session.socket) {
                await session.socket.sendMessage(remoteJid, { text: result.responseMessage })
              }
            }
          }
        } catch (msgErr: any) {
          console.error('[WhatsApp] Erro ao processar mensagem recebida:', msgErr?.message || msgErr)
        }
      }
    })

  } catch (error) {
    console.error(`[WhatsApp] Erro ao iniciar sessão (${clinicId}):`, error)
    session.status = 'close'
    session.socket = null
    throw error
  }
}

// ========== EXPORTED: CRIAR INSTÂNCIA + GERAR QR CODE ==========

/**
 * Inicia sessão Baileys e retorna QR Code.
 * Se já estiver conectado ou houver credenciais salvas válidas, restaura e retorna status connected.
 */
export async function createInstanceAndGetQR(clinicId: string, sector: string = 'default', force: boolean = false): Promise<{
  qr_code: string | null
  status: 'connecting' | 'connected'
  instance_name: string
}> {
  const instanceName = `baileys_${clinicId.substring(0, 16)}_${sector}`
  const session = getSession(clinicId, sector)

  // Se force=true, o usuário solicitou expressamente reset/geração de novo QR
  if (force) {
    await disconnectInstance(clinicId, sector)
  } else if (session.status === 'open' && session.socket) {
    return { qr_code: null, status: 'connected', instance_name: instanceName }
  } else {
    // Se force=false, verificar se já temos credenciais válidas no Storage para auto-restaurar
    try {
      const authState = await loadAuthStateFromStorage(clinicId, sector)
      if (authState && authState.creds?.registered && authState.creds?.me?.id) {
        startBaileysSession(clinicId, sector).catch(console.error)
        return { qr_code: null, status: 'connected', instance_name: instanceName }
      }
    } catch { /* segue para gerar QR */ }
  }

  // Iniciar sessão (não bloqueia — QR chega via evento)
  await startBaileysSession(clinicId, sector)

  // Aguardar até 8 segundos pelo QR code
  for (let i = 0; i < 16; i++) {
    await new Promise(r => setTimeout(r, 500))
    const s = getSession(clinicId, sector)
    if (s.qrCode) {
      return { qr_code: s.qrCode, status: 'connecting', instance_name: instanceName }
    }
    if (s.status === 'open') {
      return { qr_code: null, status: 'connected', instance_name: instanceName }
    }
  }

  // Se não gerou QR em 8s, retorna connecting sem QR (frontend mostra loading)
  return { qr_code: null, status: 'connecting', instance_name: instanceName }
}

// ========== EXPORTED: VERIFICAR STATUS ==========

/**
 * Verifica status da conexão WhatsApp da clínica.
 * Prioriza credenciais ativas no Storage para resiliência a Serverless restarts.
 */
export async function checkInstanceStatus(clinicId: string, sector: string = 'default'): Promise<{
  connected: boolean
  phone_number: string | null
  status: 'connecting' | 'connected' | 'disconnected'
}> {
  if (clinicId === CLIN_SESSION_ID) {
    return getClinStatus()
  }

  let session = getSession(clinicId, sector)

  if (session.status === 'open' && session.socket) {
    return {
      connected: true,
      phone_number: session.phoneNumber,
      status: 'connected',
    }
  }

  // 1. Verificar se existe AuthState válido e registrado no Storage (Serverless restart ou socket reciclado)
  try {
    const authState = await loadAuthStateFromStorage(clinicId, sector)
    if (authState && authState.creds?.registered && authState.creds?.me?.id) {
      if (session.status !== 'connecting' && session.status !== 'open') {
        startBaileysSession(clinicId, sector).catch(console.error)
      }

      const phoneNumber = authState.creds.me.id.split(':')[0].split('@')[0]
      return {
        connected: true,
        phone_number: phoneNumber || session.phoneNumber || null,
        status: 'connected',
      }
    }
  } catch (storageErr) {
    console.warn(`[WhatsApp] Falha ao verificar Storage (${clinicId}/${sector}):`, storageErr)
  }

  // 2. Consultar status persistido no banco de dados
  const supabase = getSupabaseAdmin()
  const { data: dbSession } = await supabase
    .from('whatsapp_sessions')
    .select('status, phone_number')
    .eq('clinic_id', clinicId)
    .eq('sector', sector)
    .maybeSingle()

  if (dbSession?.status === 'connecting' || session.status === 'qr' || session.status === 'connecting') {
    return {
      connected: false,
      phone_number: null,
      status: 'connecting',
    }
  }

  return {
    connected: false,
    phone_number: null,
    status: 'disconnected',
  }
}

/**
 * Retorna todas as sessões WhatsApp de uma clínica (todos os setores),
 * validando contra o Storage para evitar falsos "desconectado" após reciclagem de função.
 */
export async function getAllClinicSessions(clinicId: string): Promise<any[]> {
  const supabase = getSupabaseAdmin()
  const { data } = await supabase
    .from('whatsapp_sessions')
    .select('*')
    .eq('clinic_id', clinicId)
    .order('sector')

  if (!data || data.length === 0) return []

  const validatedSessions = await Promise.all(
    data.map(async (s) => {
      if (s.status === 'connected') return s
      try {
        const authState = await loadAuthStateFromStorage(clinicId, s.sector || 'default')
        if (authState && authState.creds?.registered && authState.creds?.me?.id) {
          const phoneNumber = authState.creds.me.id.split(':')[0].split('@')[0]
          return {
            ...s,
            status: 'connected',
            phone_number: phoneNumber || s.phone_number,
          }
        }
      } catch { /* ignora erro de storage */ }
      return s
    })
  )

  return validatedSessions
}

// ========== EXPORTED: NOTIFICAÇÃO DE LEAD PARA O ADMIN ==========

/**
 * Envia notificação de novo Lead / cadastro para o número comercial/admin.
 * Utiliza EXCLUSIVAMENTE a sessão oficial da plataforma ('clin-sales-bot').
 * NUNCA utiliza sessões de WhatsApp de clínicas de clientes (isolamento estrito multi-tenant / LGPD).
 */
export async function sendWhatsAppToLeadAdmin(
  message: string,
  triggerSource: string = 'lead-notification'
): Promise<boolean> {
  const leadPhone = process.env.ADMIN_LEAD_WHATSAPP_NUMBER || '21966960684'

  // Utiliza estritamente a sessão oficial do bot CliniGo ou sessão de plataforma configurada
  const platformClinicId = process.env.PLATFORM_WHATSAPP_CLINIC_ID || CLIN_SESSION_ID
  const platformSector = process.env.PLATFORM_WHATSAPP_SECTOR || 'default'

  try {
    await sendWhatsAppMessage(platformClinicId, leadPhone, message, triggerSource, platformSector)
    console.log(`[WhatsApp Lead Admin] ✅ Notificação enviada via sessão oficial da plataforma (${platformClinicId}/${platformSector})`)
    return true
  } catch (err: any) {
    console.warn(`[WhatsApp Lead Admin] Sessão oficial da plataforma (${platformClinicId}/${platformSector}) indisponível:`, err.message)
    return false
  }
}

// ========== EXPORTED: ENVIAR MENSAGEM ==========

/**
 * Envia mensagem WhatsApp via sessão Baileys.
 * Todas as mensagens do sistema DEVEM passar por aqui.
 */
export async function sendWhatsAppMessage(
  clinicId: string,
  phone: string,
  message: string,
  triggerSource: string,
  sector: string = 'default'
): Promise<void> {
  // Limpar número e formatar para WhatsApp
  const cleanPhone = phone.replace(/\D/g, '')
  const fullPhone = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`

  // Sessão oficial da plataforma (clin-sales-bot) DEVE enviar exclusivamente via serviço standalone (bot.clinigo.app)
  // Nunca abrir socket Baileys in-process no clinigo-web para evitar conflito 440 (replaced)
  if (clinicId === CLIN_SESSION_ID) {
    const botUrl = resolveClinBotServiceUrl()
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 15000)

    try {
      const res = await fetch(`${botUrl}/clin/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: fullPhone, text: message }),
        signal: controller.signal,
        cache: 'no-store',
      })

      const bodyText = await res.text().catch(() => '')
      if (!res.ok) {
        let errorMsg = `Falha ao enviar pelo servico bot.clinigo.app (HTTP ${res.status})`
        try {
          const parsed = JSON.parse(bodyText)
          if (parsed?.error) errorMsg = parsed.error
        } catch { /* texto bruto */ }
        throw new Error(errorMsg)
      }

      try {
        const supabaseLog = getSupabaseAdmin()
        await supabaseLog.from('whatsapp_logs').insert({
          clinic_id: clinicId,
          recipient_phone: fullPhone,
          message_preview: message.substring(0, 100),
          trigger_source: triggerSource,
          status: 'sent',
        })
      } catch { /* melhor esforco para log */ }

      console.log(`[Clin WhatsApp] Mensagem delegada via HTTP (${botUrl}/clin/send) para ${fullPhone} (${triggerSource})`)
      return
    } catch (error: any) {
      try {
        const supabaseLog = getSupabaseAdmin()
        await supabaseLog.from('whatsapp_logs').insert({
          clinic_id: clinicId,
          recipient_phone: fullPhone,
          message_preview: message.substring(0, 100),
          trigger_source: triggerSource,
          status: 'failed',
          error_message: error?.message || String(error),
        })
      } catch { /* melhor esforco para log */ }
      throw error
    } finally {
      clearTimeout(timeout)
    }
  }

  const supabase = getSupabaseAdmin()
  let session = getSession(clinicId, sector)

  if (!session.socket || session.status !== 'open') {
    console.log(`[WhatsApp] Socket not open for ${clinicId}/${sector}. Attempting lazy reconnection...`)
    // Check if we have auth state
    const authState = await loadAuthStateFromStorage(clinicId, sector)
    if (authState) {
      // Start session and wait for it to be open (up to 10 seconds)
      startBaileysSession(clinicId, sector).catch(console.error)

      let attempts = 0
      while (session.status !== 'open' && attempts < 20) {
        await new Promise(resolve => setTimeout(resolve, 500))
        session = getSession(clinicId, sector)
        attempts++
      }

      // Aguardar handshake criptográfico Signal estabilizar (até 3s adicionais ou receivedPendingNotifications)
      if (session.status === 'open' && !session.receivedPendingNotifications) {
        let settleAttempts = 0
        while (!session.receivedPendingNotifications && settleAttempts < 6) {
          await new Promise(resolve => setTimeout(resolve, 500))
          session = getSession(clinicId, sector)
          settleAttempts++
        }
      }
    }
  } else if (session.connectedAt) {
    // Se a sessão acabou de conectar há menos de 2 segundos, aguardar brevemente para troca de chaves Signal
    const msSinceConnect = Date.now() - new Date(session.connectedAt).getTime()
    if (msSinceConnect < 2000) {
      await new Promise(resolve => setTimeout(resolve, 2000 - msSinceConnect))
    }
  }

  if (!session.socket || session.status !== 'open') {
    throw new Error('WhatsApp não conectado. Acesse Configurações > WhatsApp para conectar.')
  }

  let jid = `${fullPhone}@s.whatsapp.net`

  try {
    // 🔍 Validar e corrigir nono dígito usando onWhatsApp
    const [result] = await session.socket.onWhatsApp(fullPhone)
    if (result?.exists) {
      jid = result.jid
    } else if (fullPhone.length === 13) {
      // Tentar sem o 9 (muito comum no Brasil em DDDs até 28)
      const semNove = fullPhone.substring(0, 4) + fullPhone.substring(5)
      const [resSemNove] = await session.socket.onWhatsApp(semNove)
      if (resSemNove?.exists) {
        jid = resSemNove.jid
        console.log(`[WhatsApp] 🔄 Número corrigido automaticamente (removido 9): ${semNove}`)
      } else {
        console.log(`[WhatsApp] ⚠️ Número ${fullPhone} não foi encontrado pelo Meta, a mensagem pode falhar silenciosamente.`)
      }
    } else if (fullPhone.length === 12) {
      // Tentar com o 9
      const comNove = fullPhone.substring(0, 4) + '9' + fullPhone.substring(4)
      const [resComNove] = await session.socket.onWhatsApp(comNove)
      if (resComNove?.exists) {
        jid = resComNove.jid
        console.log(`[WhatsApp] 🔄 Número corrigido automaticamente (adicionado 9): ${comNove}`)
      } else {
        console.log(`[WhatsApp] ⚠️ Número ${fullPhone} não foi encontrado pelo Meta, a mensagem pode falhar silenciosamente.`)
      }
    }

    const sentMsg = await session.socket.sendMessage(jid, { text: message })
    if (sentMsg?.key?.id) {
      cacheSentMessage(sentMsg.key.id, sentMsg.message || { conversation: message })
    }

    // Delay de 1.5s para garantir que a Vercel/Node Event Loop não mate a Serverless function antes do pacote TCP ser despachado pro Meta
    await new Promise(resolve => setTimeout(resolve, 1500))

    // Log de sucesso
    await supabase.from('whatsapp_logs').insert({
      clinic_id: clinicId,
      recipient_phone: fullPhone,
      message_preview: message.substring(0, 100),
      trigger_source: triggerSource,
      status: 'sent',
    })

    // Sincronizar com conversas no celular / módulo de chat
    await syncWhatsAppToChat(supabase, clinicId, fullPhone, message)

    console.log(`[WhatsApp] ✅ Enviado para ${fullPhone} (${triggerSource})`)
  } catch (error: any) {
    // Log de falha
    await supabase.from('whatsapp_logs').insert({
      clinic_id: clinicId,
      recipient_phone: fullPhone,
      message_preview: message.substring(0, 100),
      trigger_source: triggerSource,
      status: 'failed',
      error_message: error.message,
    })

    throw error
  }
}

/**
 * Sincroniza envio de WhatsApp para a tabela de conversas/mensagens do Chat interno
 */
async function syncWhatsAppToChat(
  supabase: any,
  clinicId: string,
  fullPhone: string,
  message: string
) {
  try {
    const formattedPhone = fullPhone.startsWith('55')
      ? `+55 (${fullPhone.substring(2, 4)}) ${fullPhone.substring(4, 9)}-${fullPhone.substring(9)}`
      : fullPhone

    const title = `WhatsApp: ${formattedPhone}`

    let { data: conv } = await supabase
      .from('chat_conversations')
      .select('id')
      .eq('clinic_id', clinicId)
      .eq('title', title)
      .maybeSingle()

    if (!conv) {
      const { data: firstAdmin } = await supabase
        .from('users')
        .select('id')
        .eq('clinic_id', clinicId)
        .limit(1)
        .maybeSingle()

      const createdBy = firstAdmin?.id || null

      const { data: newConv, error: convErr } = await supabase
        .from('chat_conversations')
        .insert({
          clinic_id: clinicId,
          type: 'internal',
          title: title,
          created_by: createdBy,
          last_message_at: new Date().toISOString(),
          last_message_preview: message.substring(0, 100),
        })
        .select('id')
        .single()

      if (!convErr && newConv) {
        conv = newConv
        if (createdBy) {
          await supabase.from('chat_participants').insert({
            conversation_id: newConv.id,
            user_id: createdBy,
            role: 'admin',
          })
        }
      }
    }

    if (conv?.id) {
      await supabase
        .from('chat_conversations')
        .update({
          last_message_at: new Date().toISOString(),
          last_message_preview: message.substring(0, 100),
          updated_at: new Date().toISOString(),
        })
        .eq('id', conv.id)

      const { data: senderUser } = await supabase
        .from('users')
        .select('id')
        .eq('clinic_id', clinicId)
        .limit(1)
        .maybeSingle()

      if (senderUser?.id) {
        await supabase.from('chat_messages').insert({
          conversation_id: conv.id,
          sender_id: senderUser.id,
          content: `[WhatsApp enviado para ${formattedPhone}]:\n${message}`,
          message_type: 'text',
        })
      }
    }
  } catch (err) {
    console.error('[WhatsApp Chat Sync Error]', err)
  }
}


// ========== EXPORTED: DESCONECTAR ==========

/**
 * Desconecta o WhatsApp da clínica.
 * Remove sessão do Map, auth do Storage, atualiza banco.
 */
export async function disconnectInstance(clinicId: string, sector: string = 'default'): Promise<void> {
  const key = sessionKey(clinicId, sector)
  const session = getSession(clinicId, sector)

  // Fechar socket
  if (session.socket) {
    try {
      await session.socket.logout()
    } catch {
      try {
        session.socket.end(undefined)
      } catch { /* best effort */ }
    }
  }

  // Limpar Map
  sessions.delete(key)

  // Remover auth do Storage
  await removeAuthStateFromStorage(clinicId, sector)

  // Atualizar banco
  const supabase = getSupabaseAdmin()
  await supabase.from('whatsapp_sessions').update({
    status: 'disconnected',
    disconnected_at: new Date().toISOString(),
    qr_code: null,
    phone_number: null,
    updated_at: new Date().toISOString(),
  }).eq('clinic_id', clinicId).eq('sector', sector)

  console.log(`[WhatsApp] 🔌 Clínica ${clinicId}/${sector} desconectada`)
}

// ========== CHATBOT CLIN — HANDLER DE MENSAGENS ==========

/**
 * Extrai o texto contido na mensagem Baileys (suporta efêmera, botões, listas, etc)
 */
function extractMessageText(msg: proto.IWebMessageInfo): string {
  const m = msg.message
  if (!m) return ''

  const message = m.ephemeralMessage?.message
    || m.viewOnceMessage?.message
    || m.viewOnceMessageV2?.message
    || m.documentWithCaptionMessage?.message
    || m

  return message.conversation
    || message.extendedTextMessage?.text
    || message.buttonsResponseMessage?.selectedButtonId
    || message.buttonsResponseMessage?.selectedDisplayText
    || message.listResponseMessage?.singleSelectReply?.selectedRowId
    || message.listResponseMessage?.title
    || message.templateButtonReplyMessage?.selectedId
    || message.imageMessage?.caption
    || message.videoMessage?.caption
    || ''
}

/**
 * Map de conversas ativas do Clin no WhatsApp.
 * Chave: número do telefone, Valor: histórico de mensagens
 */
const clinConversations = new Map<string, { role: string; content: string }[]>()

/**
 * Processa mensagem recebida no WhatsApp e responde via Clin.
 */
async function handleClinWhatsAppMessage(
  socket: WASocket,
  senderJid: string,
  senderPhone: string,
  text: string
): Promise<void> {
  // Obter ou criar histórico de conversa
  if (!clinConversations.has(senderPhone)) {
    clinConversations.set(senderPhone, [])
  }
  const history = clinConversations.get(senderPhone)!

  // Adicionar mensagem do usuário ao histórico
  history.push({ role: 'user', content: text })

  // Limitar histórico a 20 mensagens para não estourar tokens
  if (history.length > 20) {
    history.splice(0, history.length - 20)
  }

  // Indicar que está digitando
  try {
    await socket.presenceSubscribe(senderJid)
    await socket.sendPresenceUpdate('composing', senderJid)
  } catch { /* best effort */ }

  try {
    // Chamar a API do Clin com fallback de URLs (Local, Env, Prod)
    const baseUrls = [
      process.env.NEXT_PUBLIC_APP_URL,
      `http://127.0.0.1:${process.env.PORT || 3000}`,
      'https://clinigo.app'
    ].filter(Boolean) as string[]

    let data: any = null
    let lastErr: any = null

    for (const baseUrl of baseUrls) {
      try {
        const response = await fetch(`${baseUrl}/api/chatbot`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            sessionId: `wa-${senderPhone}`,
            sourcePage: 'whatsapp',
            source: 'whatsapp',
          }),
        })

        if (response.ok) {
          data = await response.json()
          break
        } else {
          lastErr = new Error(`API retornou status ${response.status}`)
        }
      } catch (err) {
        lastErr = err
      }
    }

    if (!data) {
      throw lastErr || new Error('Falha ao conectar com a API do chatbot')
    }

    // Parsear array de mensagens
    const messages: string[] = data.messages || (data.reply ? [data.reply] : [])

    // Se o atendimento foi transferido e não há nova resposta do bot, mantém em silêncio para atendimento humano
    if (messages.length === 0 && data.transfer) {
      try { await socket.sendPresenceUpdate('paused', senderJid) } catch { /* best effort */ }
      return
    }

    if (messages.length === 0) {
      messages.push('Desculpe, estou com dificuldade técnica. Tente novamente em instantes.')
    }

    // Adicionar respostas ao histórico
    for (const msg of messages) {
      history.push({ role: 'assistant', content: msg })
    }

    // Parar indicador de digitação antes de enviar
    try {
      await socket.sendPresenceUpdate('paused', senderJid)
    } catch { /* best effort */ }

    // Enviar cada mensagem com delay rápido (300ms) entre elas para resposta imediata
    for (let i = 0; i < messages.length; i++) {
      if (i > 0) {
        try { await socket.sendPresenceUpdate('composing', senderJid) } catch { /* */ }
        await new Promise(r => setTimeout(r, 300))
      }
      await socket.sendMessage(senderJid, { text: messages[i] })
    }

    try { await socket.sendPresenceUpdate('paused', senderJid) } catch { /* best effort */ }

    console.log(`[Clin WhatsApp] ✅ Respondido para ${senderPhone} (${messages.length} msg${messages.length > 1 ? 's' : ''})`)

    // Se API indicou follow-up (trial), enviar após 30s
    if (data.sendFollowUp && data.followUpMessages) {
      setTimeout(async () => {
        try {
          for (let i = 0; i < data.followUpMessages.length; i++) {
            if (i > 0) await new Promise(r => setTimeout(r, 1500))
            await socket.sendMessage(senderJid, { text: data.followUpMessages[i] })
          }
        } catch (err) {
          console.error(`[Clin WhatsApp] Erro ao enviar follow-up:`, err)
        }
      }, 30000)
    }

  } catch (err) {
    console.error(`[Clin WhatsApp] Erro ao chamar API:`, err)

    try { await socket.sendPresenceUpdate('paused', senderJid) } catch { /* best effort */ }

    // Resposta de fallback imediata enviando o menu principal
    await socket.sendMessage(senderJid, {
      text: 'Olá. Como posso ajudar hoje?\n\n1 — O que é o CliniGo\n2 — Planos e preços\n3 — Demonstração gratuita\n4 — Funcionalidades\n5 — Falar com especialista'
    })
  } finally {
    try { await socket.sendPresenceUpdate('paused', senderJid) } catch { /* best effort */ }
  }
}

// ========== EXPORTED: SESSÃO CLIN (CHATBOT DE VENDAS) ==========

const CLIN_BOT_SERVICE_URL = resolveClinBotServiceUrl()

/**
 * Conecta a sessão do Clin (chatbot de vendas) via serviço 24/7 no Railway.
 */
export async function connectClinSession(force: boolean = false): Promise<{
  qr_code: string | null
  status: 'connecting' | 'connected'
  last_error?: string | null
}> {
  if (force) {
    console.log('[connectClinSession] Forçando reconexão no Railway...')
    const connectRes = await fetch(`${CLIN_BOT_SERVICE_URL}/clin/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preserveAuth: false }),
      cache: 'no-store'
    })
    if (connectRes.status === 404) {
      throw new Error('Serviço do Bot Clin no Railway indisponível (HTTP 404 — Application not found). Verifique o status ou faturamento no painel do Railway.')
    }
    if (!connectRes.ok) {
      throw new Error(`Falha ao iniciar conexão no serviço do Railway (HTTP ${connectRes.status}).`)
    }
    await new Promise(r => setTimeout(r, 1800))
  }

  // Buscar QR Code no endpoint GET /clin/qr do Railway (timeout 25s para acomodar espera interna de 15s)
  const controller = new AbortController()
  const qrTimer = setTimeout(() => controller.abort(), 25000)
  let res: Response
  try {
    res = await fetch(`${CLIN_BOT_SERVICE_URL}/clin/qr`, {
      cache: 'no-store',
      signal: controller.signal,
    })
  } finally {
    clearTimeout(qrTimer)
  }
  if (res.status === 404) {
    throw new Error('Serviço do Bot Clin no Railway indisponível (HTTP 404 — Application not found). Verifique o status ou faturamento no painel do Railway.')
  }
  if (!res.ok) {
    throw new Error(`Erro ao consultar QR Code no serviço do Railway (HTTP ${res.status}).`)
  }
  const data = await res.json()
  return {
    qr_code: data.qr || null,
    status: data.status === 'connected' ? 'connected' : 'connecting',
    last_error: data.last_connection_error || null,
  }
}

/**
 * Verifica status da sessão do Clin no serviço 24/7 Railway (com fallback DB).
 */
export async function getClinStatus(): Promise<{
  connected: boolean
  phone_number: string | null
  status: 'connecting' | 'connected' | 'disconnected'
}> {
  try {
    const res = await fetch(`${CLIN_BOT_SERVICE_URL}/clin/status`, { cache: 'no-store' })
    if (res.ok) {
      const data = await res.json()
      return {
        connected: data.connected || false,
        phone_number: data.phone_number || null,
        status: data.status || 'disconnected',
      }
    }
  } catch (err) {
    console.error('[getClinStatus] Erro ao consultar status no bot Railway:', err)
  }

  // Fallback: consultar Supabase DB
  try {
    const supabase = getSupabaseAdmin()
    const { data } = await supabase
      .from('whatsapp_sessions')
      .select('status, phone_number')
      .eq('clinic_id', CLIN_SESSION_ID)
      .single()

    return {
      connected: data?.status === 'connected',
      phone_number: data?.phone_number || null,
      status: (data?.status as any) || 'disconnected',
    }
  } catch {
    return { connected: false, phone_number: null, status: 'disconnected' }
  }
}

/**
 * Desconecta a sessão do Clin no serviço 24/7 Railway.
 */
export async function disconnectClinSession(): Promise<void> {
  clinConversations.clear()
  try {
    await fetch(`${CLIN_BOT_SERVICE_URL}/clin/disconnect`, { method: 'POST' })
  } catch (err) {
    console.error('[disconnectClinSession] Erro ao desconectar no Railway:', err)
  }
}
