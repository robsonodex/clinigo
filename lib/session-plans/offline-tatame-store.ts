/**
 * Cofre Offline-First do Modo Tatame e Folha de Sessão em IndexedDB nativo
 * (com fallback em memória para SSR e ambiente de testes Jest).
 *
 * Princípios invioláveis:
 * 1. Isolamento Multi-Tenant estrito por chave composta:
 *    `${clinicId}:${userId}:${patientId}:${especialidade}:${sessaoId}`
 * 2. Minimização LGPD absoluta: ZERO PII de paciente (nome completo, CPF, telefone,
 *    e-mail, endereço, data de nascimento ou número de carteirinha) é persistido localmente.
 * 3. Revisão monotônica (`clientRevisionId`) para sincronização idempotente sem duplicação.
 */

import type { AbcEpisodeEntry, InterferingBehaviorEntry } from './learning-curve'

const DB_NAME = 'clinigo_tatame_offline_v1'
const DB_VERSION = 1
const STORE_NAME = 'session_drafts'

export type OfflineSyncStatus = 'synced' | 'pending' | 'syncing'

export interface TatameStoreIdentity {
    clinicId: string
    userId: string
    patientId: string
    especialidade: string
    sessaoId: string
}

export interface OfflineTatameSessionPayload {
    data_sessao: string
    duracao_minutos: number
    contexto: string
    forma_mobilidade?: string
    condicao_inicial: Record<string, unknown>
    objetivos_selecionados: any[]
    estrategias: {
        nivel_assistencia: string
        selecionadas: string[]
    }
    planejamento_etapas: any[]
    registro_desempenho: any[]
    sessionInterfering: InterferingBehaviorEntry[]
    abcEpisodes: AbcEpisodeEntry[]
    qualidade_movimento: Record<string, unknown>
    analise_clinica: Record<string, unknown>
    decisao_proxima_sessao: Record<string, unknown>
    orientacao_familia: Record<string, unknown>
}

export interface OfflineTatameDraftRecord {
    storeKey: string
    clinicId: string
    userId: string
    patientId: string
    especialidade: string
    sessaoId: string
    clientRevisionId: number
    updatedAt: string
    syncStatus: OfflineSyncStatus
    pendingChangesCount: number
    payload: OfflineTatameSessionPayload
}

// Campos de PII terminantemente proibidos no cofre local (LGPD)
const FORBIDDEN_PII_KEYS = new Set([
    'full_name',
    'patient_name',
    'patientName',
    'nome_paciente',
    'nome_completo',
    'cpf',
    'patient_cpf',
    'rg',
    'phone',
    'telefone',
    'celular',
    'whatsapp',
    'email',
    'patient_email',
    'address',
    'endereco',
    'logradouro',
    'cep',
    'birth_date',
    'date_of_birth',
    'data_nascimento',
    'insurance_card_number',
    'carteirinha',
    'numero_carteirinha',
    'guardian_name',
    'responsavel_nome',
])

const memoryFallbackStore = new Map<string, OfflineTatameDraftRecord>()

export function buildTatameStoreKey(identity: TatameStoreIdentity): string {
    const parts = [
        String(identity.clinicId || '').trim(),
        String(identity.userId || '').trim(),
        String(identity.patientId || '').trim(),
        String(identity.especialidade || '').trim().toLowerCase(),
        String(identity.sessaoId || '').trim(),
    ]
    if (parts.some((p) => !p)) {
        throw new Error('Identidade incompleta para chave multi-tenant do cofre offline do Modo Tatame.')
    }
    return parts.join(':')
}

/**
 * Remove recursivamente qualquer propriedade de PII antes de gravar no IndexedDB.
 */
export function sanitizeTatamePayloadForOffline<T>(input: T): T {
    if (input === null || input === undefined) return input
    if (Array.isArray(input)) {
        return input.map((item) => sanitizeTatamePayloadForOffline(item)) as unknown as T
    }
    if (typeof input === 'object') {
        const clean: Record<string, unknown> = {}
        for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
            if (FORBIDDEN_PII_KEYS.has(key)) continue
            clean[key] = sanitizeTatamePayloadForOffline(value)
        }
        return clean as T
    }
    return input
}

function hasNativeIndexedDb(): boolean {
    return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined'
}

function openOfflineDb(): Promise<IDBDatabase | null> {
    if (!hasNativeIndexedDb()) return Promise.resolve(null)

    return new Promise((resolve) => {
        try {
            const req = window.indexedDB.open(DB_NAME, DB_VERSION)
            req.onupgradeneeded = () => {
                const db = req.result
                if (!db.objectStoreNames.contains(STORE_NAME)) {
                    const store = db.createObjectStore(STORE_NAME, { keyPath: 'storeKey' })
                    store.createIndex('by_sync_status', 'syncStatus', { unique: false })
                    store.createIndex('by_clinic_user', ['clinicId', 'userId'], { unique: false })
                }
            }
            req.onsuccess = () => resolve(req.result)
            req.onerror = () => resolve(null)
        } catch {
            resolve(null)
        }
    })
}

export async function loadTatameDraftOffline(
    identity: TatameStoreIdentity
): Promise<OfflineTatameDraftRecord | null> {
    const storeKey = buildTatameStoreKey(identity)
    const db = await openOfflineDb()

    if (!db) {
        return memoryFallbackStore.get(storeKey) || null
    }

    return new Promise((resolve) => {
        try {
            const tx = db.transaction(STORE_NAME, 'readonly')
            const store = tx.objectStore(STORE_NAME)
            const req = store.get(storeKey)
            req.onsuccess = () => {
                resolve((req.result as OfflineTatameDraftRecord | undefined) || null)
            }
            req.onerror = () => resolve(memoryFallbackStore.get(storeKey) || null)
        } catch {
            resolve(memoryFallbackStore.get(storeKey) || null)
        } finally {
            db.close()
        }
    })
}

export async function saveTatameDraftOffline(params: {
    identity: TatameStoreIdentity
    payload: OfflineTatameSessionPayload
    syncStatus?: OfflineSyncStatus
    incrementPending?: boolean
    explicitRevisionId?: number
}): Promise<OfflineTatameDraftRecord> {
    const storeKey = buildTatameStoreKey(params.identity)
    const existing = await loadTatameDraftOffline(params.identity)

    const nowTs = Date.now()
    const prevRev = Number(existing?.clientRevisionId || 0)
    const nextRevisionId =
        typeof params.explicitRevisionId === 'number' && params.explicitRevisionId > prevRev
            ? params.explicitRevisionId
            : Math.max(prevRev + 1, nowTs)

    const nextSyncStatus: OfflineSyncStatus = params.syncStatus || 'pending'
    const pendingChangesCount =
        nextSyncStatus === 'synced'
            ? 0
            : params.incrementPending === false
              ? Math.max(1, Number(existing?.pendingChangesCount || 1))
              : Number(existing?.pendingChangesCount || 0) + 1

    const record: OfflineTatameDraftRecord = {
        storeKey,
        clinicId: params.identity.clinicId,
        userId: params.identity.userId,
        patientId: params.identity.patientId,
        especialidade: params.identity.especialidade.toLowerCase(),
        sessaoId: params.identity.sessaoId,
        clientRevisionId: nextRevisionId,
        updatedAt: new Date(nowTs).toISOString(),
        syncStatus: nextSyncStatus,
        pendingChangesCount,
        payload: sanitizeTatamePayloadForOffline(params.payload),
    }

    memoryFallbackStore.set(storeKey, record)

    const db = await openOfflineDb()
    if (!db) {
        return record
    }

    return new Promise((resolve) => {
        try {
            const tx = db.transaction(STORE_NAME, 'readwrite')
            const store = tx.objectStore(STORE_NAME)
            store.put(record)
            tx.oncomplete = () => resolve(record)
            tx.onerror = () => resolve(record)
        } catch {
            resolve(record)
        } finally {
            db.close()
        }
    })
}

export async function markTatameDraftSynced(
    identity: TatameStoreIdentity,
    syncedRevisionId: number
): Promise<OfflineTatameDraftRecord | null> {
    const existing = await loadTatameDraftOffline(identity)
    if (!existing) return null

    // Se houve novos toques no aparelho durante a requisição de rede, mantém pendente!
    if (existing.clientRevisionId > syncedRevisionId) {
        return existing
    }

    const updated: OfflineTatameDraftRecord = {
        ...existing,
        syncStatus: 'synced',
        pendingChangesCount: 0,
        updatedAt: new Date().toISOString(),
    }

    memoryFallbackStore.set(existing.storeKey, updated)

    const db = await openOfflineDb()
    if (!db) return updated

    return new Promise((resolve) => {
        try {
            const tx = db.transaction(STORE_NAME, 'readwrite')
            tx.objectStore(STORE_NAME).put(updated)
            tx.oncomplete = () => resolve(updated)
            tx.onerror = () => resolve(updated)
        } catch {
            resolve(updated)
        } finally {
            db.close()
        }
    })
}

export async function deleteTatameDraftOffline(identity: TatameStoreIdentity): Promise<void> {
    const storeKey = buildTatameStoreKey(identity)
    memoryFallbackStore.delete(storeKey)

    const db = await openOfflineDb()
    if (!db) return

    return new Promise((resolve) => {
        try {
            const tx = db.transaction(STORE_NAME, 'readwrite')
            tx.objectStore(STORE_NAME).delete(storeKey)
            tx.oncomplete = () => resolve()
            tx.onerror = () => resolve()
        } catch {
            resolve()
        } finally {
            db.close()
        }
    })
}

/**
 * Remove registros já sincronizados (preservando eventuais pendências ainda não enviadas
 * caso o logout ocorra offline) — invocado automaticamente no signOut do AuthProvider.
 */
export async function clearSyncedTatameDrafts(options?: { includePending?: boolean }): Promise<number> {
    const includePending = Boolean(options?.includePending)
    let removed = 0

    for (const [key, rec] of Array.from(memoryFallbackStore.entries())) {
        if (includePending || rec.syncStatus === 'synced') {
            memoryFallbackStore.delete(key)
            removed += 1
        }
    }

    const db = await openOfflineDb()
    if (!db) return removed

    return new Promise((resolve) => {
        try {
            const tx = db.transaction(STORE_NAME, 'readwrite')
            const store = tx.objectStore(STORE_NAME)
            const cursorReq = store.openCursor()
            let idbRemoved = 0

            cursorReq.onsuccess = () => {
                const cursor = cursorReq.result
                if (!cursor) return
                const rec = cursor.value as OfflineTatameDraftRecord
                if (includePending || rec.syncStatus === 'synced') {
                    cursor.delete()
                    idbRemoved += 1
                }
                cursor.continue()
            }

            tx.oncomplete = () => resolve(Math.max(removed, idbRemoved))
            tx.onerror = () => resolve(removed)
        } catch {
            resolve(removed)
        } finally {
            db.close()
        }
    })
}

export async function listPendingTatameDrafts(filter?: {
    clinicId?: string
    userId?: string
}): Promise<OfflineTatameDraftRecord[]> {
    const matchesFilter = (rec: OfflineTatameDraftRecord) => {
        if (rec.syncStatus === 'synced' && rec.pendingChangesCount === 0) return false
        if (filter?.clinicId && rec.clinicId !== filter.clinicId) return false
        if (filter?.userId && rec.userId !== filter.userId) return false
        return true
    }

    const db = await openOfflineDb()
    if (!db) {
        return Array.from(memoryFallbackStore.values()).filter(matchesFilter)
    }

    return new Promise((resolve) => {
        try {
            const tx = db.transaction(STORE_NAME, 'readonly')
            const req = tx.objectStore(STORE_NAME).getAll()
            req.onsuccess = () => {
                const all = (req.result as OfflineTatameDraftRecord[]) || []
                resolve(all.filter(matchesFilter))
            }
            req.onerror = () =>
                resolve(Array.from(memoryFallbackStore.values()).filter(matchesFilter))
        } catch {
            resolve(Array.from(memoryFallbackStore.values()).filter(matchesFilter))
        } finally {
            db.close()
        }
    })
}

export function __resetTatameMemoryStoreForTests() {
    memoryFallbackStore.clear()
}
