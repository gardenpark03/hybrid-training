import type { SupabaseClient, User } from '@supabase/supabase-js'
import { SYNC_TABLES, db, getMeta, setMeta, tableOf, type SyncTable } from './db'
import type { Syncable } from './types'

const CFG_KEY = 'hybrid-sync-config'

export interface SyncConfig {
  url: string
  key: string
}

export interface RemoteRow {
  collection: string
  id: string
  data: Record<string, unknown>
  updated_at: number
  deleted: boolean
  synced_at?: string
}

export function getSyncConfig(): SyncConfig | null {
  try {
    const raw = localStorage.getItem(CFG_KEY)
    if (!raw) return null
    const c = JSON.parse(raw) as SyncConfig
    return c.url && c.key ? c : null
  } catch {
    return null
  }
}

export function setSyncConfig(cfg: SyncConfig | null): void {
  try {
    if (cfg) localStorage.setItem(CFG_KEY, JSON.stringify(cfg))
    else localStorage.removeItem(CFG_KEY)
  } catch {
    /* 저장 실패는 무시 */
  }
  client = null
}

let client: SupabaseClient | null = null

/** Supabase 라이브러리는 동기화를 켰을 때만 불러옴 (앱 첫 로딩을 가볍게) */
export async function getClient(): Promise<SupabaseClient | null> {
  if (client) return client
  const cfg = getSyncConfig()
  if (!cfg) return null
  const { createClient } = await import('@supabase/supabase-js')
  client = createClient(cfg.url.trim(), cfg.key.trim(), {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'hybrid-sync-auth' },
  })
  return client
}

export async function currentUser(): Promise<User | null> {
  const c = await getClient()
  if (!c) return null
  const { data } = await c.auth.getSession()
  return data.session?.user ?? null
}

export async function signUp(email: string, password: string): Promise<string> {
  const c = await getClient()
  if (!c) throw new Error('먼저 Supabase URL과 키를 저장하세요')
  const { data, error } = await c.auth.signUp({ email, password })
  if (error) throw error
  return data.session ? '가입 완료, 로그인됐어요' : '가입 완료. 메일의 확인 링크를 누른 뒤 로그인하세요'
}

export async function signIn(email: string, password: string): Promise<void> {
  const c = await getClient()
  if (!c) throw new Error('먼저 Supabase URL과 키를 저장하세요')
  const { error } = await c.auth.signInWithPassword({ email, password })
  if (error) throw error
}

export async function signOut(): Promise<void> {
  const c = await getClient()
  if (c) await c.auth.signOut()
}

// ───────── 병합 규칙 (테스트 가능하게 분리) ─────────
/** 원격 행을 로컬에 반영해야 하는지: 로컬이 없거나 더 오래됐으면 반영 */
export function shouldApplyRemote(local: Syncable | undefined, remote: Pick<RemoteRow, 'updated_at'>): boolean {
  return !local || local.updatedAt < remote.updated_at
}

export function toRemote(collection: string, row: Syncable): RemoteRow {
  return {
    collection,
    id: row.id,
    data: row as unknown as Record<string, unknown>,
    updated_at: row.updatedAt,
    deleted: !!row.deleted,
  }
}

export function fromRemote(r: RemoteRow): Syncable {
  return { ...(r.data as object), id: r.id, updatedAt: r.updated_at, deleted: r.deleted } as Syncable
}

// ───────── 동기화 ─────────
export type SyncState = { status: 'off' | 'signed-out' | 'syncing' | 'ok' | 'error'; message?: string; at?: number }

let running: Promise<SyncState> | null = null
const stateListeners = new Set<(s: SyncState) => void>()
let lastState: SyncState = { status: 'off' }

export function onSyncState(fn: (s: SyncState) => void): () => void {
  stateListeners.add(fn)
  fn(lastState)
  return () => stateListeners.delete(fn)
}
function setState(s: SyncState): SyncState {
  lastState = s
  stateListeners.forEach((fn) => fn(s))
  return s
}

const CHUNK = 200

async function doSync(): Promise<SyncState> {
  const c = await getClient()
  if (!c) return setState({ status: 'off' })
  const user = await currentUser()
  if (!user) return setState({ status: 'signed-out', message: '로그인이 필요해요' })
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return setState({ status: 'error', message: '오프라인 — 연결되면 다시 동기화해요' })
  }
  setState({ status: 'syncing' })

  // 1) 보내기: 마지막으로 보낸 뒤 바뀐 행
  const lastPush = await getMeta<number>(`lastPush:${user.id}`, 0)
  const pushStart = Date.now()
  let pushed = 0
  for (const name of SYNC_TABLES) {
    const rows = await tableOf(name).where('updatedAt').above(lastPush).toArray()
    for (let i = 0; i < rows.length; i += CHUNK) {
      const batch = rows.slice(i, i + CHUNK).map((r) => toRemote(name, r))
      const { error } = await c.rpc('upsert_records', { rows: batch })
      if (error) throw error
      pushed += batch.length
    }
  }
  await setMeta(`lastPush:${user.id}`, pushStart)

  // 2) 받기: 마지막으로 받은 뒤 서버에서 바뀐 행 (5초 겹치게)
  const lastPull = await getMeta<string>(`lastPull:${user.id}`, '1970-01-01T00:00:00Z')
  const since = new Date(new Date(lastPull).getTime() - 5000).toISOString()
  let maxSynced = lastPull
  let pulled = 0
  let from = 0
  const PAGE = 1000
  for (;;) {
    const { data, error } = await c
      .from('records')
      .select('collection,id,data,updated_at,deleted,synced_at')
      .gt('synced_at', since)
      .order('synced_at', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) throw error
    const rows = (data ?? []) as RemoteRow[]
    for (const r of rows) {
      if (!(SYNC_TABLES as readonly string[]).includes(r.collection)) continue
      const t = tableOf(r.collection as SyncTable)
      const local = await t.get(r.id)
      if (shouldApplyRemote(local, r)) {
        await t.put(fromRemote(r))
        pulled++
      }
      if (r.synced_at && r.synced_at > maxSynced) maxSynced = r.synced_at
    }
    if (rows.length < PAGE) break
    from += PAGE
  }
  await setMeta(`lastPull:${user.id}`, maxSynced)
  return setState({ status: 'ok', at: Date.now(), message: `보냄 ${pushed} · 받음 ${pulled}` })
}

export function syncNow(): Promise<SyncState> {
  if (running) return running
  running = doSync()
    .catch((e: unknown) => setState({ status: 'error', message: e instanceof Error ? e.message : String(e) }))
    .finally(() => {
      running = null
    })
  return running
}

let timer: ReturnType<typeof setTimeout> | null = null
export function scheduleSync(delayMs = 4000): void {
  if (!getSyncConfig()) return
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    timer = null
    void syncNow()
  }, delayMs)
}

/** 동기화를 처음부터 다시 (전부 보내고 전부 받기) */
export async function resetSyncMarks(): Promise<void> {
  const keys = await db.meta.toCollection().primaryKeys()
  for (const k of keys) {
    if (String(k).startsWith('lastPush:') || String(k).startsWith('lastPull:')) await db.meta.delete(k)
  }
}
