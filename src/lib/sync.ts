import { SYNC_TABLES, getMeta, setMeta, tableOf, db, type SyncTable } from './db'
import type { Syncable } from './types'

/**
 * Supabase 동기화 (로그인 없음).
 * 서버 주소·공개 키·공간 코드는 빌드할 때 GitHub 저장소 변수(SYNC_URL·SYNC_KEY·SYNC_CODE)로 들어가요.
 * 같은 앱 주소로 여는 모든 기기가 같은 기록을 써요. 서버 함수는 supabase/schema.sql 참고.
 * 라이브러리 없이 fetch로 RPC만 불러요.
 */
export interface SyncConfig {
  url: string
  key: string
  code: string
}

export interface RemoteRow {
  collection: string
  id: string
  data: Record<string, unknown>
  updated_at: number
  deleted: boolean
  synced_at?: string
}

type SyncEnv = { VITE_SYNC_URL?: string; VITE_SYNC_KEY?: string; VITE_SYNC_CODE?: string }

/** 공간 코드는 대문자·숫자만 (서버 규칙과 같게) */
export function normalizeCode(s: string): string {
  return s.toUpperCase().replace(/[^0-9A-Z]/g, '')
}

/** 빌드 환경 변수 → 동기화 설정. 셋 중 하나라도 없으면 동기화 없음 */
export function buildSyncConfig(env: SyncEnv): SyncConfig | null {
  const url = env.VITE_SYNC_URL?.trim().replace(/\/+$/, '')
  const key = env.VITE_SYNC_KEY?.trim()
  const code = normalizeCode(env.VITE_SYNC_CODE ?? '')
  return url && /^https:\/\//.test(url) && key && code.length >= 20 ? { url, key, code } : null
}

let server: SyncConfig | null = buildSyncConfig(import.meta.env as SyncEnv)
/** 테스트용: 서버 설정 바꾸기 */
export function setSyncServer(cfg: SyncConfig | null): void {
  server = cfg
}

const OFF_KEY = 'hybrid-sync-off'

/** 이 앱에 동기화 서버가 들어 있는지 */
export function syncAvailable(): boolean {
  return server != null
}

/** 지금 동기화할 설정 (서버가 없거나 이 기기에서 껐으면 null) */
export function getSyncConfig(): SyncConfig | null {
  if (!server) return null
  try {
    if (localStorage.getItem(OFF_KEY) === '1') return null
  } catch {
    /* 저장소 접근 불가 → 켠 것으로 */
  }
  return server
}

export function setSyncEnabled(on: boolean): void {
  try {
    if (on) localStorage.removeItem(OFF_KEY)
    else localStorage.setItem(OFF_KEY, '1')
  } catch {
    /* 무시 */
  }
  if (on) void syncNow()
  else setState({ status: 'off' })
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

/** 알아보기 쉬운 오류 문구 */
export function syncErrorText(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e)
  if (/Failed to fetch|NetworkError|Load failed|network connection/i.test(m)) return '인터넷 연결을 확인해 주세요'
  if (/space limit/i.test(m)) return '서버 공간이 가득 찼어요'
  if (/invalid sync code/i.test(m)) return '동기화 코드 설정이 잘못됐어요'
  if (/Could not find the function|schema cache|does not exist/i.test(m)) return '서버 준비가 안 됐어요 (schema.sql 실행 필요)'
  if (/Invalid API key|No API key|Unregistered API key/i.test(m)) return '서버 키가 맞지 않아요'
  return m
}

// ───────── 서버 호출 ─────────
async function rpc<T>(cfg: SyncConfig, fn: string, body: Record<string, unknown>): Promise<T> {
  const headers: Record<string, string> = { apikey: cfg.key, 'Content-Type': 'application/json' }
  // 예전 형식의 anon 키(JWT)는 Authorization에도 넣어야 함. 새 publishable 키(sb_publishable_…)는 apikey만
  if (cfg.key.startsWith('eyJ')) headers.Authorization = `Bearer ${cfg.key}`
  const res = await fetch(`${cfg.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(body) })
  if (!res.ok) {
    let msg = `서버 오류 (${res.status})`
    try {
      const j = (await res.json()) as { message?: string }
      if (j?.message) msg = j.message
    } catch {
      /* 본문 없음 */
    }
    throw new Error(msg)
  }
  return (await res.json()) as T
}

/** 서버 시각(마이크로초까지 옴) → ms. 어느 브라우저든 읽게 소수점 3자리로 자름 */
export function serverTimeMs(s: string): number {
  const t = Date.parse(s.replace(/(\.\d{3})\d+/, '$1'))
  return Number.isNaN(t) ? 0 : t
}

/** 서버·공간마다 따로 기억하는 동기화 위치 이름 (코드 자체는 저장하지 않음) */
function markOf(cfg: SyncConfig): string {
  let h = 0
  for (const ch of `${cfg.url}|${cfg.code}`) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0
  return (h >>> 0).toString(36)
}

// ───────── 동기화 ─────────
export type SyncState = { status: 'off' | 'syncing' | 'ok' | 'error'; message?: string; at?: number }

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
const CHUNK_BYTES = 400_000
const PAGE = 1000

/** 한 번에 보낼 묶음: 최대 200행, 대략 400KB까지 (기록이 많이 쌓여도 요청이 너무 커지지 않게) */
export function batchRows<T>(items: T[], maxRows = CHUNK, maxBytes = CHUNK_BYTES): T[][] {
  const out: T[][] = []
  let cur: T[] = []
  let size = 0
  for (const it of items) {
    const n = JSON.stringify(it).length
    if (cur.length && (cur.length >= maxRows || size + n > maxBytes)) {
      out.push(cur)
      cur = []
      size = 0
    }
    cur.push(it)
    size += n
  }
  if (cur.length) out.push(cur)
  return out
}

async function doSync(): Promise<SyncState> {
  const cfg = getSyncConfig()
  if (!cfg) return setState({ status: 'off' })
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return setState({ status: 'error', message: '오프라인 — 연결되면 다시 동기화해요', at: lastState.at })
  }
  setState({ status: 'syncing', at: lastState.at })
  const mark = markOf(cfg)

  // 1) 보내기: 마지막으로 보낸 뒤 바뀐 행
  const lastPush = await getMeta<number>(`lastPush:${mark}`, 0)
  const pushStart = Date.now()
  let pushed = 0
  for (const name of SYNC_TABLES) {
    const rows = await tableOf(name).where('updatedAt').above(lastPush).toArray()
    for (const items of batchRows(rows.map((r) => toRemote(name, r)))) {
      pushed += await rpc<number>(cfg, 'sync_push', { code: cfg.code, items })
    }
  }
  await setMeta(`lastPush:${mark}`, pushStart - 1)

  // 2) 받기: 마지막으로 받은 뒤 서버에서 바뀐 행 (5초 겹치게)
  const lastPull = await getMeta<string>(`lastPull:${mark}`, '1970-01-01T00:00:00Z')
  const since = new Date(Math.max(0, serverTimeMs(lastPull) - 5000)).toISOString()
  let maxSynced = lastPull
  let pulled = 0
  for (let skip = 0; ; skip += PAGE) {
    const rows = await rpc<RemoteRow[]>(cfg, 'sync_pull', { code: cfg.code, since, skip, max_rows: PAGE })
    for (const r of rows) {
      if ((SYNC_TABLES as readonly string[]).includes(r.collection)) {
        const t = tableOf(r.collection as SyncTable)
        const local = await t.get(r.id)
        if (shouldApplyRemote(local, r)) {
          await t.put(fromRemote(r))
          pulled++
        }
      }
      if (r.synced_at && serverTimeMs(r.synced_at) > serverTimeMs(maxSynced)) maxSynced = r.synced_at
    }
    if (rows.length < PAGE) break
  }
  await setMeta(`lastPull:${mark}`, maxSynced)
  return setState({ status: 'ok', at: Date.now(), message: `보냄 ${pushed} · 받음 ${pulled}` })
}

export function syncNow(): Promise<SyncState> {
  if (running) return running
  running = doSync()
    .catch((e: unknown) => setState({ status: 'error', message: syncErrorText(e), at: lastState.at }))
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
