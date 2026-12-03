import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, remove, save, seedIfNeeded, toggleCheck } from './db'
import { importBackup, buildBackup } from './backup'
import { finishSession, createSession } from './actions'
import { SEED_ROUTINE } from '../data/routine'
import { SEED_SKILLS } from '../data/skills'
import type { BodyLog, RoutineDoc } from './types'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('로컬 저장소', () => {
  it('처음 실행 때 기본 문서를 넣고, 이미 있으면 덮어쓰지 않는다', async () => {
    await seedIfNeeded()
    const r = (await db.docs.get('routine')) as RoutineDoc
    expect(r.days).toHaveLength(7)
    await save('docs', { ...r, rules: ['내 규칙'] })
    await seedIfNeeded()
    const again = (await db.docs.get('routine')) as RoutineDoc
    expect(again.rules).toEqual(['내 규칙'])
  })

  it('저장할 때마다 updatedAt이 증가하고, 삭제는 표시만 한다', async () => {
    const a = await save<BodyLog>('bodyLogs', { id: '2026-12-07', date: '2026-12-07', weight: 73, updatedAt: 0 })
    const b = await save<BodyLog>('bodyLogs', { ...a, weight: 73.2 })
    expect(b.updatedAt).toBeGreaterThan(a.updatedAt)
    await remove('bodyLogs', a.id)
    const row = await db.bodyLogs.get(a.id)
    expect(row?.deleted).toBe(true)
  })

  it('체크 토글', async () => {
    await toggleCheck('2026-12-07', 'food:t-lunch')
    expect((await db.checks.get('2026-12-07|food:t-lunch'))?.done).toBe(true)
    await toggleCheck('2026-12-07', 'food:t-lunch')
    expect((await db.checks.get('2026-12-07|food:t-lunch'))?.done).toBe(false)
  })

  it('백업 → 가져오기 병합 (최신이 이김)', async () => {
    await save<BodyLog>('bodyLogs', { id: 'd1', date: '2026-12-07', weight: 73, updatedAt: 0 })
    const file = await buildBackup()
    await save<BodyLog>('bodyLogs', { id: 'd1', date: '2026-12-07', weight: 74, updatedAt: 0 })
    const n = await importBackup(JSON.stringify(file))
    expect(n).toBe(0)
    expect((await db.bodyLogs.get('d1'))?.weight).toBe(74)
    await db.bodyLogs.clear()
    expect(await importBackup(JSON.stringify(file))).toBeGreaterThan(0)
    expect((await db.bodyLogs.get('d1'))?.weight).toBe(73)
  })

  it('세션을 끝내면 블록 체크와 기술 기록이 생긴다', async () => {
    const mon = SEED_ROUTINE.days.find((d) => d.key === 'mon')!
    const block = mon.blocks.find((b) => b.kind === 'skill')!
    const s = await createSession('2026-12-14', mon, block)
    const fl = s.entries.findIndex((e) => e.skill === 'frontlever')
    s.entries[fl].sets = [
      { seconds: 6, done: true },
      { seconds: 8, done: true },
      { seconds: 4, done: false },
    ]
    const made = await finishSession(s, SEED_SKILLS)
    expect(made).toBe(1)
    const logs = await db.skillLogs.toArray()
    expect(logs[0].value).toBe(8)
    expect(logs[0].stageId).toBe('fl-advtuck')
    expect((await db.checks.get('2026-12-14|block:mon-skill'))?.done).toBe(true)
  })
})
