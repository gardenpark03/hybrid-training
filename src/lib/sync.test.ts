import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, remove, save, seedIfNeeded } from './db'
import { batchRows, buildSyncConfig, normalizeCode, resetSyncMarks, serverTimeMs, setSyncEnabled, setSyncServer, syncErrorText, syncNow, type RemoteRow } from './sync'
import type { BodyLog, RunLog } from './types'

const CODE = 'TESTCODE0123456789ABCDEF'

/** supabase/schema.sql의 sync_push · sync_pull과 같은 규칙으로 움직이는 가짜 서버 */
function fakeServer() {
  const rows = new Map<string, RemoteRow & { space: string }>()
  let tick = 0
  const calls: string[] = []
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const fn = String(url).split('/rpc/')[1]
    calls.push(fn)
    const body = JSON.parse(String(init?.body ?? '{}'))
    const headers = (init?.headers ?? {}) as Record<string, string>
    if (headers.apikey !== 'sb_publishable_test') return new Response(JSON.stringify({ message: 'Invalid API key' }), { status: 401 })
    if (fn === 'sync_push') {
      let n = 0
      for (const it of body.items as RemoteRow[]) {
        const k = `${body.code}|${it.collection}|${it.id}`
        const cur = rows.get(k)
        if (!cur || cur.updated_at < it.updated_at) {
          rows.set(k, { ...it, space: body.code, synced_at: new Date(Date.UTC(2026, 11, 4, 0, 0, ++tick)).toISOString() })
          n++
        }
      }
      return new Response(JSON.stringify(n), { status: 200 })
    }
    if (fn === 'sync_pull') {
      const list = [...rows.values()]
        .filter((r) => r.space === body.code && r.synced_at! > body.since)
        .sort((a, b) => a.synced_at!.localeCompare(b.synced_at!))
        .slice(body.skip, body.skip + body.max_rows)
        .map(({ space: _space, ...r }) => r)
      return new Response(JSON.stringify(list), { status: 200 })
    }
    return new Response(JSON.stringify({ message: 'Could not find the function' }), { status: 404 })
  })
  return { rows, calls, fetchMock }
}

/** 테스트 환경(node)에는 localStorage가 없어서 메모리로 대신 */
function memoryStorage(): Storage {
  const m = new Map<string, string>()
  return {
    get length() {
      return m.size
    },
    clear: () => m.clear(),
    getItem: (k: string) => m.get(k) ?? null,
    key: (i: number) => [...m.keys()][i] ?? null,
    removeItem: (k: string) => void m.delete(k),
    setItem: (k: string, v: string) => void m.set(k, String(v)),
  }
}

/** 다른 기기처럼: 로컬 저장소를 비우고 처음 실행 상태로 */
async function freshDevice() {
  await Promise.all(db.tables.map((t) => t.clear()))
  await seedIfNeeded()
}

describe('동기화 설정', () => {
  it('코드는 대문자·숫자만 남김', () => {
    expect(normalizeCode('ab12-cd34 ef')).toBe('AB12CD34EF')
  })
  it('주소·키·코드가 다 있어야 켜짐', () => {
    const env = { VITE_SYNC_URL: 'https://x.supabase.co/', VITE_SYNC_KEY: 'sb_publishable_x', VITE_SYNC_CODE: CODE.toLowerCase() }
    expect(buildSyncConfig(env)).toEqual({ url: 'https://x.supabase.co', key: 'sb_publishable_x', code: CODE })
    expect(buildSyncConfig({ ...env, VITE_SYNC_KEY: '' })).toBeNull()
    expect(buildSyncConfig({ ...env, VITE_SYNC_CODE: 'SHORT' })).toBeNull()
    expect(buildSyncConfig({ ...env, VITE_SYNC_URL: 'http://x.supabase.co' })).toBeNull()
    expect(buildSyncConfig({})).toBeNull()
  })
  it('서버 시각은 마이크로초까지 와도 읽음', () => {
    expect(serverTimeMs('2026-12-04T01:12:17.894743+00:00')).toBe(Date.UTC(2026, 11, 4, 1, 12, 17, 894))
    expect(serverTimeMs('2026-12-04T01:12:17+00:00')).toBe(Date.UTC(2026, 11, 4, 1, 12, 17))
    expect(serverTimeMs('엉망')).toBe(0)
  })
  it('보내는 묶음은 행 수와 크기 둘 다 제한', () => {
    expect(batchRows(Array.from({ length: 450 }, (_, i) => i)).map((b) => b.length)).toEqual([200, 200, 50])
    const big = Array.from({ length: 5 }, () => 'x'.repeat(300_000))
    expect(batchRows(big).map((b) => b.length)).toEqual([1, 1, 1, 1, 1])
    expect(batchRows([])).toEqual([])
  })
  it('오류 문구', () => {
    expect(syncErrorText(new TypeError('Load failed'))).toContain('인터넷')
    expect(syncErrorText(new Error('Could not find the function public.sync_push'))).toContain('schema.sql')
  })
})

describe('동기화 (가짜 서버)', () => {
  let server: ReturnType<typeof fakeServer>

  beforeEach(async () => {
    server = fakeServer()
    vi.stubGlobal('fetch', server.fetchMock)
    vi.stubGlobal('localStorage', memoryStorage())
    setSyncServer({ url: 'https://x.supabase.co', key: 'sb_publishable_test', code: CODE })
    await freshDevice()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    setSyncServer(null)
  })

  it('한 기기에서 쓴 기록이 다른 기기로 넘어감', async () => {
    await save<BodyLog>('bodyLogs', { id: '2026-12-04', date: '2026-12-04', weight: 73.4, updatedAt: 0 })
    await save<RunLog>('runs', { id: 'r1', date: '2026-12-04', type: '이지런', distanceKm: 6, minutes: 36, updatedAt: 0 })
    const a = await syncNow()
    expect(a.status).toBe('ok')
    expect(server.rows.size).toBeGreaterThan(2) // 기록 2개 + 기본 문서들

    await freshDevice()
    const b = await syncNow()
    expect(b.status).toBe('ok')
    expect((await db.bodyLogs.get('2026-12-04'))?.weight).toBe(73.4)
    expect((await db.runs.get('r1'))?.distanceKm).toBe(6)
  })

  it('두 번째부터는 바뀐 것만 보냄', async () => {
    await syncNow()
    const before = server.rows.size
    const s = await syncNow()
    expect(s.message).toBe('보냄 0 · 받음 0')
    await save<BodyLog>('bodyLogs', { id: '2026-12-05', date: '2026-12-05', weight: 73, updatedAt: 0 })
    const s2 = await syncNow()
    expect(s2.message).toBe('보냄 1 · 받음 0')
    expect(server.rows.size).toBe(before + 1)
  })

  it('지운 기록도 넘어가고, 더 최근에 고친 쪽이 이김', async () => {
    const log = await save<BodyLog>('bodyLogs', { id: 'b', date: '2026-12-04', weight: 70, updatedAt: 0 })
    await syncNow()
    // 다른 기기: 받아서 고침
    await freshDevice()
    await syncNow()
    await save<BodyLog>('bodyLogs', { ...(await db.bodyLogs.get('b'))!, weight: 71 })
    await syncNow()
    // 처음 기기로 돌아와(로컬은 예전 값) 받으면 새 값
    await freshDevice()
    await db.bodyLogs.put({ ...log })
    await syncNow()
    expect((await db.bodyLogs.get('b'))?.weight).toBe(71)
    // 지우기 전파
    await remove('bodyLogs', 'b')
    await syncNow()
    await freshDevice()
    await syncNow()
    expect((await db.bodyLogs.get('b'))?.deleted).toBe(true)
  })

  it('받아 온 기록의 시각이 미래여도 여기서 고친 게 이김', async () => {
    const future = Date.now() + 10 * 60_000
    await db.bodyLogs.put({ id: 'f', date: '2026-12-04', weight: 70, updatedAt: future } as BodyLog)
    const edited = await save<BodyLog>('bodyLogs', { ...(await db.bodyLogs.get('f'))!, weight: 69 })
    expect(edited.updatedAt).toBeGreaterThan(future)
  })

  it('전체 다시 동기화는 모두 다시 보냄', async () => {
    await syncNow()
    await resetSyncMarks()
    const s = await syncNow()
    expect(s.status).toBe('ok')
    expect(s.message).toMatch(/^보냄 0 · 받음 0$/) // 서버에 같은 값이 있으면 덮어쓰지 않음
    expect(server.calls.filter((c) => c === 'sync_push').length).toBeGreaterThan(1)
  })

  it('이 기기에서 끄면 서버를 부르지 않음', async () => {
    setSyncEnabled(false)
    const s = await syncNow()
    expect(s.status).toBe('off')
    expect(server.fetchMock).not.toHaveBeenCalled()
  })

  it('키가 틀리면 오류 상태', async () => {
    setSyncServer({ url: 'https://x.supabase.co', key: 'wrong', code: CODE })
    const s = await syncNow()
    expect(s.status).toBe('error')
    expect(s.message).toContain('키')
  })
})
