import { describe, expect, it } from 'vitest'
import { blocksFor, dayProgress, indexChecks, loadSpike, monthCells, nutritionAdherence, prBoard, readiness, sessionDurationMs, streakWeeks, weekProgress, weeklyLoads, weeklyMuscleSets, workSetsOf } from './stats'
import { addDays } from './dates'
import { SEED_ROUTINE } from '../data/routine'
import { SEED_NUTRITION } from '../data/nutrition'
import { SEED_SKILLS } from '../data/skills'
import type { BodyLog, Check, RunLog, Session, SessionEntry } from './types'

function weekChecks(monday: string, ratio = 1): Check[] {
  const out: Check[] = []
  for (let i = 0; i < 7; i++) {
    const date = addDays(monday, i)
    const blocks = blocksFor(SEED_ROUTINE, date)
    blocks.slice(0, Math.round(blocks.length * ratio)).forEach((b) => out.push({ id: `${date}|block:${b.id}`, updatedAt: 1, date, key: `block:${b.id}`, done: true }))
  }
  return out
}

function session(p: Partial<Session>): Session {
  return { id: 's', updatedAt: 1, date: '2026-12-14', dayKey: 'mon', blockId: 'mon-gym', title: '', startedAt: 0, entries: [], ...p }
}

describe('주간 진행·연속 달성', () => {
  const start = '2026-11-02' // 측정 주 → 11/9부터 훈련
  it('계획 블록 수', () => {
    const idx = indexChecks(weekChecks('2026-11-09'))
    const p = weekProgress(SEED_ROUTINE, idx, '2026-11-09')
    expect(p.planned).toBeGreaterThan(0)
    expect(p.done).toBe(p.planned)
    expect(dayProgress(SEED_ROUTINE, idx, '2026-11-15').planned).toBe(0) // 일요일 휴식
  })
  it('지운 체크·해제한 체크는 안 셈', () => {
    const c = weekChecks('2026-11-09')
    c[0] = { ...c[0], deleted: true }
    c[1] = { ...c[1], done: false }
    const p = weekProgress(SEED_ROUTINE, indexChecks(c), '2026-11-09')
    expect(p.done).toBe(p.planned - 2)
  })
  it('연속 주: 이번 주는 진행 중이면 끊지 않음', () => {
    const idx = indexChecks([...weekChecks('2026-11-09'), ...weekChecks('2026-11-16'), ...weekChecks('2026-11-23'), ...weekChecks('2026-11-30', 0.3)])
    expect(streakWeeks(SEED_ROUTINE, idx, '2026-12-02', start)).toBe(3)
  })
  it('중간에 빠진 주가 있으면 거기서 끊김', () => {
    const idx = indexChecks([...weekChecks('2026-11-09'), ...weekChecks('2026-11-16', 0.5), ...weekChecks('2026-11-23')])
    expect(streakWeeks(SEED_ROUTINE, idx, '2026-11-30', start)).toBe(1)
  })
  it('측정 주는 세지 않음', () => {
    const idx = indexChecks(weekChecks('2026-11-02'))
    expect(streakWeeks(SEED_ROUTINE, idx, '2026-11-04', start)).toBe(0)
  })
})

describe('달력', () => {
  it('월요일 시작, 5–6줄', () => {
    const c = monthCells(2026, 11) // 2026년 12월
    expect(c[0].date).toBe('2026-11-30')
    expect(c.length % 7).toBe(0)
    expect(c.filter((x) => x.inMonth)).toHaveLength(31)
    expect(c.length).toBe(35)
  })
})

describe('부위별 세트', () => {
  const bench: SessionEntry = { exerciseId: 'mon-bench', name: '벤치프레스', prescription: '', track: 'weight', sets: [{ done: true }, { done: true }, { done: true }, { done: false }] }
  it('좌우 따로는 한 쌍을 1세트로', () => {
    const e: SessionEntry = { exerciseId: 'mon-1arow', name: '원암 로우', prescription: '', track: 'weight', perSide: true, sets: [{ done: true }, { done: true }, { done: true }, { done: true }] }
    expect(workSetsOf(e)).toBe(2)
    expect(workSetsOf({ ...e, isWarmup: true })).toBe(0)
  })
  it('이번 주 기록 + 체크한 집 운동', () => {
    const s = session({ date: '2026-12-14', entries: [bench] })
    const other = session({ id: 'old', date: '2026-12-07', entries: [bench] })
    const idx = indexChecks([{ id: 'c', updatedAt: 1, date: '2026-12-14', key: 'ex:mon-facepull', done: true }])
    const m = weeklyMuscleSets(SEED_ROUTINE, [s, other], idx, '2026-12-14')
    expect(m.get('가슴')).toBe(3)
    expect(m.get('어깨 뒤')).toBe(2)
  })
})

describe('운동 시간·부하', () => {
  const T = 1_800_000_000_000
  const min = 60_000
  it('기록을 미리 열어 뒀으면 첫 세트 5분 전부터', () => {
    const s = session({ startedAt: T, finishedAt: T + 120 * min, entries: [{ exerciseId: 'a', name: 'a', prescription: '', track: 'weight', sets: [{ done: true, doneAt: T + 60 * min }] }] })
    expect(sessionDurationMs(s) / min).toBe(65)
  })
  it('바로 시작했으면 연 시각부터', () => {
    const s = session({ startedAt: T, finishedAt: T + 90 * min, entries: [{ exerciseId: 'a', name: 'a', prescription: '', track: 'weight', sets: [{ done: true, doneAt: T + 10 * min }] }] })
    expect(sessionDurationMs(s) / min).toBe(90)
  })
  it('주간 부하와 급증 비율', () => {
    const mondays = ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']
    const sessions = mondays.map((m, i) => session({ id: `s${i}`, date: m, rpe: 7, startedAt: T, finishedAt: T + (i === 4 ? 120 : 60) * min }))
    const runs: RunLog[] = [{ id: 'r', updatedAt: 1, date: '2026-11-03', type: '이지런', distanceKm: 5, minutes: 30, rpe: 4 }]
    const loads = weeklyLoads(sessions, runs, mondays)
    expect(loads[0].load).toBe(7 * 60 + 4 * 30)
    expect(loads[4].load).toBe(7 * 120)
    expect(loadSpike(loads)).toBeCloseTo(840 / ((540 + 420 * 3) / 4), 2)
  })
  it('RPE가 없거나 안 끝난 기록은 부하에서 빠짐', () => {
    const loads = weeklyLoads([session({ startedAt: T, finishedAt: T + 60 * min }), session({ id: 'b', rpe: 8, startedAt: T })], [], ['2026-12-14'])
    expect(loads[0].load).toBe(0)
  })
})

describe('식단 지키기', () => {
  it('식사·영양제 비율', () => {
    const date = '2026-12-14'
    const meal = SEED_NUTRITION.timeline.find((t) => t.kind === 'meal')!
    const idx = indexChecks([{ id: 'c', updatedAt: 1, date, key: `food:${meal.id}`, done: true }])
    const a = nutritionAdherence(SEED_NUTRITION, idx, date, date)
    expect(a.meals.planned).toBeGreaterThan(0)
    expect(a.meals.done).toBe(1)
    expect(a.sups.done).toBe(meal.supplements?.length ?? 0)
  })
})

describe('컨디션 판정', () => {
  const date = '2026-12-14'
  const hist: BodyLog[] = [55, 56, 57, 55].map((rhr, i) => ({ id: `b${i}`, updatedAt: 1, date: addDays(date, -(i + 1)), rhr }))
  it('기록이 없으면 판정 안 함', () => {
    expect(readiness(undefined, hist, date).level).toBe('none')
  })
  it('신호 두 개 이상이면 낮음', () => {
    const r = readiness({ id: date, updatedAt: 1, date, sleep: 5, rhr: 63 }, hist, date)
    expect(r.rhrBase).toBe(55.5)
    expect(r.level).toBe('low')
    expect(r.flags).toHaveLength(2)
  })
  it('신호 하나면 보통', () => {
    expect(readiness({ id: date, updatedAt: 1, date, sleep: 5 }, hist, date).level).toBe('ok')
  })
  it('컨디션 1이면 바로 낮음', () => {
    expect(readiness({ id: date, updatedAt: 1, date, condition: 1 }, hist, date).level).toBe('low')
  })
  it('좋음', () => {
    expect(readiness({ id: date, updatedAt: 1, date, sleep: 8, rhr: 56, condition: 4 }, hist, date).level).toBe('good')
  })
})

describe('최고 기록', () => {
  it('근력·맨몸·러닝', () => {
    const s = session({
      finishedAt: 1,
      entries: [
        { exerciseId: 'mon-bench', name: '벤치프레스', prescription: '', track: 'weight', lift: 'bench', sets: [{ weight: 100, reps: 5, rpe: 9, done: true }] },
        { exerciseId: 'fri-pullup', name: '풀업', prescription: '', track: 'bodyweight', sets: [{ reps: 18, done: true }, { reps: 21, done: true }] },
      ],
    })
    const runs: RunLog[] = [
      { id: 'r1', updatedAt: 1, date: '2026-12-01', type: '5km 기록', distanceKm: 5, minutes: 24, rpe: 9 },
      { id: 'r2', updatedAt: 1, date: '2026-12-03', type: '이지런', distanceKm: 8, minutes: 48 },
    ]
    const rows = prBoard([s], [], [], SEED_SKILLS, runs, 73)
    const bench = rows.find((r) => r.group === '근력')
    expect(bench?.value).toContain('kg')
    expect(rows.find((r) => r.group === '맨몸')?.value).toContain('21')
    expect(rows.filter((r) => r.group === '러닝').length).toBeGreaterThan(0)
  })
})
