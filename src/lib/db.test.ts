import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { clearSeedUpdate, db, pendingSeedUpdates, remove, restore, save, seedIfNeeded, setMeta, toggleCheck } from './db'
import { buildCsv, toCsv } from './csv'
import { importBackup, buildBackup } from './backup'
import { finishSession, createSession } from './actions'
import { SEED_ROUTINE } from '../data/routine'
import { SEED_SKILLS } from '../data/skills'
import type { BodyLog, RoutineDoc, Session } from './types'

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

describe('되돌리기 · 기본값 버전 · CSV', () => {
  it('지운 기록을 되살린다', async () => {
    await save<BodyLog>('bodyLogs', { id: '2026-12-08', date: '2026-12-08', weight: 73, updatedAt: 0 })
    await remove('bodyLogs', '2026-12-08')
    await restore('bodyLogs', '2026-12-08')
    const row = await db.bodyLogs.get('2026-12-08')
    expect(row?.deleted).toBe(false)
    expect(row?.weight).toBe(73)
  })

  it('고친 적 없는 문서는 새 기본값으로 바꾸고, 고친 문서는 알림만', async () => {
    await seedIfNeeded()
    const r = (await db.docs.get('routine')) as RoutineDoc
    await save('docs', { ...r, rules: ['내 규칙'] })
    await setMeta('seedVersions', { routine: 0, skills: 0, measure: 1, nutrition: 1 })
    await seedIfNeeded()
    expect(await pendingSeedUpdates()).toEqual(['routine'])
    expect(((await db.docs.get('routine')) as RoutineDoc).rules).toEqual(['내 규칙'])
    expect((await db.docs.get('skills'))?.updatedAt).toBe(1)
    await clearSeedUpdate('routine')
    expect(await pendingSeedUpdates()).toEqual([])
    // 다시 실행해도 같은 알림이 생기지 않음
    await seedIfNeeded()
    expect(await pendingSeedUpdates()).toEqual([])
  })

  it('CSV: 따옴표·쉼표 처리, 완료한 세트만', async () => {
    expect(toCsv([['a', 'b,c', 'say "hi"', undefined, 3]])).toBe('a,"b,c","say ""hi""",,3')
    await save<Session>('sessions', {
      id: 'cs1', updatedAt: 0, date: '2026-12-14', dayKey: 'mon', blockId: 'mon-gym', title: '상체', startedAt: 1, finishedAt: 2,
      entries: [{ exerciseId: 'mon-bench', name: '바벨 벤치프레스', prescription: '', track: 'weight', sets: [{ weight: 100, reps: 5, rpe: 8, done: true }, { weight: 100, reps: 5, done: false }] }],
    })
    const { rows, count } = await buildCsv('sets')
    expect(count).toBe(1)
    expect(rows[1]).toEqual(['2026-12-14', '상체', '바벨 벤치프레스', 1, 100, 5, undefined, 8, undefined, undefined])
    expect((await buildCsv('runs')).count).toBe(0)
  })
})
