import Dexie, { type Table } from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'
import { SEED_ROUTINE } from '../data/routine'
import { SEED_SKILLS } from '../data/skills'
import { SEED_MEASURE } from '../data/measure'
import { SEED_NUTRITION } from '../data/nutrition'
import { addDays, dayKeyOf, mondayOf, todayISO } from './dates'
import type {
  AnyDoc, BodyLog, Check, DocId, MeasureEntry, RunLog, Session, SettingsDoc, SkillLog, StrengthEntry, Syncable,
} from './types'

export interface MetaRow {
  key: string
  value: unknown
}

class AppDB extends Dexie {
  docs!: Table<AnyDoc, string>
  sessions!: Table<Session, string>
  skillLogs!: Table<SkillLog, string>
  measures!: Table<MeasureEntry, string>
  bodyLogs!: Table<BodyLog, string>
  strength!: Table<StrengthEntry, string>
  runs!: Table<RunLog, string>
  checks!: Table<Check, string>
  meta!: Table<MetaRow, string>

  constructor(name = 'hybrid-training') {
    super(name)
    this.version(1).stores({
      docs: 'id, updatedAt',
      sessions: 'id, date, updatedAt',
      skillLogs: 'id, date, skill, updatedAt',
      measures: 'id, date, itemId, updatedAt',
      bodyLogs: 'id, date, updatedAt',
      strength: 'id, date, lift, updatedAt',
      runs: 'id, date, updatedAt',
      checks: 'id, date, updatedAt',
      meta: 'key',
    })
  }
}

export const db = new AppDB()

export const SYNC_TABLES = ['docs', 'sessions', 'skillLogs', 'measures', 'bodyLogs', 'strength', 'runs', 'checks'] as const
export type SyncTable = (typeof SYNC_TABLES)[number]

export function tableOf(name: SyncTable): Table<Syncable, string> {
  return db[name] as unknown as Table<Syncable, string>
}

// ───────── 변경 알림 (동기화 예약용) ─────────
type Listener = () => void
const listeners = new Set<Listener>()
export function onLocalChange(fn: Listener): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
function emitChange() {
  listeners.forEach((fn) => fn())
}

let lastStamp = 0
/** 항상 증가하는 타임스탬프 (같은 ms에 두 번 저장해도 순서 보장) */
export function stamp(): number {
  const n = Date.now()
  lastStamp = n > lastStamp ? n : lastStamp + 1
  return lastStamp
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/** 저장 (updatedAt 갱신 + 동기화 예약).
 * 다른 기기 시계가 빨라 받아 온 기록의 updatedAt이 더 커도, 여기서 고친 게 항상 이기도록 기존 값 +1 이상 */
export async function save<T extends Syncable>(table: SyncTable, row: T): Promise<T> {
  const t = tableOf(table)
  const prev = await t.get(row.id)
  const next = { ...row, updatedAt: Math.max(stamp(), (prev?.updatedAt ?? 0) + 1) }
  await t.put(next)
  emitChange()
  return next
}

/** 삭제 (동기화를 위해 실제로 지우지 않고 deleted 표시) */
export async function remove(table: SyncTable, id: string): Promise<void> {
  const t = tableOf(table)
  const row = await t.get(id)
  if (!row) return
  await t.put({ ...row, deleted: true, updatedAt: Math.max(stamp(), row.updatedAt + 1) })
  emitChange()
}

// ───────── 기본 문서 ─────────
function defaultStartDate(): string {
  const t = todayISO()
  return dayKeyOf(t) === 'mon' ? t : addDays(mondayOf(t), 7)
}

export function seedSettings(): SettingsDoc {
  return {
    id: 'settings',
    updatedAt: 1,
    startDate: defaultStartDate(),
    deloadEvery: 6,
    bodyweight: 73,
    height: 174,
    weightGainMin: 0.2,
    weightGainMax: 0.35,
  }
}

export function seedDoc(id: DocId): AnyDoc {
  switch (id) {
    case 'routine':
      return structuredClone(SEED_ROUTINE)
    case 'skills':
      return structuredClone(SEED_SKILLS)
    case 'measure':
      return structuredClone(SEED_MEASURE)
    case 'nutrition':
      return structuredClone(SEED_NUTRITION)
    case 'settings':
      return seedSettings()
  }
}

const DOC_IDS: DocId[] = ['routine', 'skills', 'measure', 'nutrition', 'settings']

/**
 * 기본값(seed) 버전. 루틴·식단 기본값을 고쳐서 배포할 때 숫자를 올리면,
 * 앱에서 한 번도 고치지 않은 문서는 자동으로 새 기본값으로 바뀌고
 * 고친 문서는 설정 화면에 '새 기본값 있음' 안내가 떠요.
 */
export const SEED_VERSION: Record<Exclude<DocId, 'settings'>, number> = {
  routine: 5,
  skills: 3,
  measure: 2,
  nutrition: 2,
}

/** 처음 실행 때 기본 루틴·식단 등을 넣기. updatedAt=1 이라 동기화된 데이터가 있으면 그쪽이 이김 */
export async function seedIfNeeded(): Promise<void> {
  const versions = await getMeta<Partial<Record<string, number>>>('seedVersions', {})
  const pending = new Set(await getMeta<string[]>('seedUpdates', []))
  for (const id of DOC_IDS) {
    const existing = await db.docs.get(id)
    if (!existing) {
      const seed = seedDoc(id)
      await db.docs.put({ ...seed, updatedAt: 1 } as AnyDoc)
      continue
    }
    if (id === 'settings') continue
    const want = SEED_VERSION[id]
    const have = versions[id] ?? 1
    if (have < want) {
      if (existing.updatedAt <= 1) {
        // 사용자가 고친 적 없는 문서 → 조용히 새 기본값으로
        await db.docs.put({ ...seedDoc(id), updatedAt: 1 } as AnyDoc)
      } else {
        pending.add(id)
      }
    }
  }
  const next: Partial<Record<string, number>> = { ...versions }
  for (const id of DOC_IDS) if (id !== 'settings') next[id] = SEED_VERSION[id]
  await setMeta('seedVersions', next)
  await setMeta('seedUpdates', [...pending])
}

/** 고친 문서인데 새 기본값이 나온 것 (설정에서 안내) */
export async function pendingSeedUpdates(): Promise<DocId[]> {
  return getMeta<DocId[]>('seedUpdates', [])
}

export async function clearSeedUpdate(id: DocId): Promise<void> {
  const cur = await pendingSeedUpdates()
  await setMeta(
    'seedUpdates',
    cur.filter((x) => x !== id),
  )
}

export async function saveDoc<T extends AnyDoc>(doc: T): Promise<T> {
  return save('docs', doc)
}

export async function resetDoc(id: DocId): Promise<void> {
  const seed = seedDoc(id)
  if (id === 'settings') {
    const cur = (await db.docs.get('settings')) as SettingsDoc | undefined
    if (cur) (seed as SettingsDoc).startDate = cur.startDate
  }
  await save('docs', seed)
  await clearSeedUpdate(id)
}

/** 지운 기록 되살리기 (되돌리기 버튼) */
export async function restore(table: SyncTable, id: string): Promise<void> {
  const t = tableOf(table)
  const row = await t.get(id)
  if (!row) return
  await t.put({ ...row, deleted: false, updatedAt: Math.max(stamp(), row.updatedAt + 1) })
  emitChange()
}

export function useDoc<T extends AnyDoc>(id: T['id']): T {
  const doc = useLiveQuery(() => db.docs.get(id), [id])
  return (doc as T | undefined) ?? (seedDoc(id) as T)
}

export function useAlive<T extends Syncable>(fn: () => Promise<T[]>, deps: unknown[] = []): T[] | undefined {
  const rows = useLiveQuery(fn, deps)
  return rows?.filter((r) => !r.deleted)
}

// ───────── 체크 ─────────
export function checkId(date: string, key: string): string {
  return `${date}|${key}`
}

export async function toggleCheck(date: string, key: string, done?: boolean): Promise<void> {
  const id = checkId(date, key)
  const cur = await db.checks.get(id)
  const next = done ?? !(cur && !cur.deleted && cur.done)
  await save('checks', { id, date, key, done: next, updatedAt: 0 })
}

export function useChecks(date: string): Record<string, boolean> {
  const rows = useLiveQuery(() => db.checks.where('date').equals(date).toArray(), [date])
  const map: Record<string, boolean> = {}
  rows?.forEach((r) => {
    if (!r.deleted) map[r.key] = r.done
  })
  return map
}

// ───────── 메타 ─────────
export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const row = await db.meta.get(key)
  return (row?.value as T) ?? fallback
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value })
}
