import { describe, expect, it } from 'vitest'
import { asymmetry, e1rm, longestInLast30, paceText, parseRestSeconds, parseSetCount, runCap, strengthHistory, timeToMinutes, timeWindowEnd, verdictFor, weakerSide, weekInfo, weeklyWeights, weightAdvice } from './calc'
import { addDays, dayKeyOf, mondayOf, toISO, fromISO } from './dates'
import { shouldApplyRemote, toRemote, fromRemote } from './sync'
import { buildEntries, plannedSets } from './actions'
import { SEED_ROUTINE } from '../data/routine'
import type { BodyLog, MeasureItem, RunLog, Session } from './types'

describe('dates', () => {
  it('로컬 날짜를 그대로 다룬다', () => {
    expect(toISO(fromISO('2026-12-07'))).toBe('2026-12-07')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(dayKeyOf('2026-12-07')).toBe('mon')
    expect(mondayOf('2026-12-10')).toBe('2026-12-07')
    expect(mondayOf('2026-12-13')).toBe('2026-12-07')
  })
})

describe('weekInfo', () => {
  const start = '2026-12-07'
  it('측정 주 → 1주차 → 디로드', () => {
    expect(weekInfo('2026-12-09', start).isMeasureWeek).toBe(true)
    expect(weekInfo('2026-12-14', start).week).toBe(1)
    expect(weekInfo('2026-12-14', start).isAdaptation).toBe(true)
    expect(weekInfo(addDays(start, 6 * 7), start).isDeload).toBe(true)
    expect(weekInfo(addDays(start, 5 * 7), start).isDeload).toBe(false)
    expect(weekInfo(addDays(start, 12 * 7 + 3), start).isDeload).toBe(true)
    expect(weekInfo('2026-11-30', start).beforeStart).toBe(true)
  })
})

describe('e1rm', () => {
  it('Epley + 남은 반복', () => {
    // 92.5kg × 4회 @RPE 8.5 → 92.5 × (1 + 5.5/30)
    expect(e1rm(92.5, 4, 8.5)).toBeCloseTo(109.46, 1)
    expect(e1rm(100, 5)).toBeCloseTo(116.67, 1)
    expect(e1rm(0, 5, 8)).toBe(0)
  })
  it('중량 풀업은 체중을 더해 계산하고 추가 무게로 보여준다', () => {
    const sessions: Session[] = [
      {
        id: 's1', updatedAt: 1, date: '2026-12-14', dayKey: 'mon', blockId: 'mon-gym', title: '', startedAt: 1,
        entries: [{ exerciseId: 'mon-wpu', name: '중량 풀업', prescription: '', track: 'weighted', lift: 'wpu', sets: [{ weight: 20, reps: 5, rpe: 8, done: true }] }],
      },
    ]
    const h = strengthHistory('wpu', [], sessions, 73)
    expect(h).toHaveLength(1)
    expect(h[0].value).toBeCloseTo(93 * (1 + 7 / 30), 1)
    expect(h[0].added).toBeCloseTo(93 * (1 + 7 / 30) - 73, 1)
  })
})

describe('비대칭', () => {
  it('차이와 약한 쪽', () => {
    expect(asymmetry(9, 11)).toBeCloseTo(0.1818, 3)
    expect(weakerSide(9, 11)).toBe('L')
    expect(asymmetry(undefined, 11)).toBeNull()
  })
  it('판정', () => {
    const bi: MeasureItem = { id: 'x', cat: '', name: '', unit: '회', kind: 'bilateral' }
    expect(verdictFor(bi, { id: '1', updatedAt: 1, date: '', itemId: 'x', left: 9, right: 11 }).level).toBe('warn')
    expect(verdictFor(bi, { id: '1', updatedAt: 1, date: '', itemId: 'x', left: 10, right: 11 }).level).toBe('ok')
    const atr: MeasureItem = { id: 'a', cat: '', name: '', unit: '°', kind: 'atr' }
    expect(verdictFor(atr, { id: '1', updatedAt: 1, date: '', itemId: 'a', value: 7 }).level).toBe('alert')
    expect(verdictFor(atr, { id: '1', updatedAt: 1, date: '', itemId: 'a', value: 5 }).level).toBe('warn')
    expect(verdictFor(atr, { id: '1', updatedAt: 1, date: '', itemId: 'a', value: 3 }).level).toBe('ok')
  })
})

describe('러닝 상한', () => {
  const runs: RunLog[] = [
    { id: 'a', updatedAt: 1, date: '2026-12-01', type: '이지런', distanceKm: 5, minutes: 32 },
    { id: 'b', updatedAt: 1, date: '2026-12-10', type: '이지런', distanceKm: 6, minutes: 38 },
    { id: 'c', updatedAt: 1, date: '2026-10-01', type: '이지런', distanceKm: 12, minutes: 70 },
  ]
  it('지난 30일 최장 × 1.1 (당일·30일 이전 제외)', () => {
    expect(longestInLast30(runs, '2026-12-12')).toBe(6)
    expect(runCap(runs, '2026-12-12')).toBeCloseTo(6.6)
    expect(runCap(runs, '2026-12-10', 'b')).toBeCloseTo(5.5)
    expect(runCap([], '2026-12-12')).toBeNull()
  })
  it('페이스', () => {
    expect(paceText(5, 32)).toBe('6:24/km')
  })
})

describe('체중 추세', () => {
  it('주간 평균과 조언', () => {
    const logs: BodyLog[] = [
      { id: '1', updatedAt: 1, date: '2026-12-07', weight: 73.0 },
      { id: '2', updatedAt: 1, date: '2026-12-09', weight: 73.2 },
      { id: '3', updatedAt: 1, date: '2026-12-14', weight: 73.4 },
      { id: '4', updatedAt: 1, date: '2026-12-16', weight: 73.4 },
      { id: '5', updatedAt: 1, date: '2026-12-21', weight: 73.6 },
    ]
    const w = weeklyWeights(logs)
    expect(w).toHaveLength(3)
    expect(w[0].avg).toBeCloseTo(73.1)
    expect(w[1].change).toBeCloseTo(0.3)
    expect(weightAdvice(w, 0.2, 0.35)).toContain('목표 범위 안')
    expect(weightAdvice(w.slice(0, 1), 0.2, 0.35)).toBeNull()
  })
})

describe('파싱', () => {
  it('휴식 시간', () => {
    expect(parseRestSeconds('2–3분')).toBe(120)
    expect(parseRestSeconds('60–90초')).toBe(60)
    expect(parseRestSeconds('90초')).toBe(90)
    expect(parseRestSeconds('묶음 사이 3–5분')).toBe(180)
    expect(parseRestSeconds(undefined)).toBeNull()
  })
  it('세트 수', () => {
    expect(parseSetCount('3×5–6, RIR 1–2')).toBe(3)
    expect(parseSetCount('탑 1×3–5')).toBe(1)
  })
})

describe('동기화 병합 규칙', () => {
  it('더 최근 것만 반영', () => {
    expect(shouldApplyRemote(undefined, { updated_at: 5 })).toBe(true)
    expect(shouldApplyRemote({ id: 'a', updatedAt: 10 }, { updated_at: 5 })).toBe(false)
    expect(shouldApplyRemote({ id: 'a', updatedAt: 4 }, { updated_at: 5 })).toBe(true)
  })
  it('왕복 변환', () => {
    const row = { id: 'x', updatedAt: 7, deleted: false, date: '2026-12-07', weight: 73 }
    const r = toRemote('bodyLogs', row)
    expect(r.collection).toBe('bodyLogs')
    expect(r.updated_at).toBe(7)
    expect(fromRemote(r)).toMatchObject(row)
  })
})

describe('세션 만들기', () => {
  const mon = SEED_ROUTINE.days.find((d) => d.key === 'mon')!
  const skill = mon.blocks.find((b) => b.kind === 'skill')!
  const gym = mon.blocks.find((b) => b.kind === 'gym')!
  it('1–4주차 프론트레버는 4세트, 디로드는 절반', () => {
    const wi1 = weekInfo('2026-12-14', '2026-12-07')
    const fl = skill.exercises.find((e) => e.skill === 'frontlever')!
    expect(plannedSets(fl, wi1)).toBe(4)
    const wi6 = weekInfo(addDays('2026-12-07', 42), '2026-12-07')
    const wpu = gym.exercises.find((e) => e.lift === 'wpu')!
    expect(plannedSets(wpu, wi6)).toBe(2)
  })
  it('좌우 운동은 왼·오 세트를 만든다', () => {
    const wedGym = SEED_ROUTINE.days.find((d) => d.key === 'wed')!.blocks.find((b) => b.id === 'wed-gym')!
    const entries = buildEntries(wedGym)
    const row = entries.find((e) => e.exerciseId === 'wed-1arow')!
    expect(row.sets).toHaveLength(4)
    expect(row.sets.map((s) => s.side)).toEqual(['L', 'R', 'L', 'R'])
  })
  it('기본 루틴의 모든 운동 id가 겹치지 않는다', () => {
    const ids = SEED_ROUTINE.days.flatMap((d) => d.blocks.flatMap((b) => [b.id, ...b.exercises.map((e) => e.id)]))
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('시간대', () => {
  it('오전은 정오까지, 정확한 시각은 90분 여유', () => {
    expect(timeWindowEnd('오전')).toBe(12 * 60)
    expect(timeWindowEnd('18:00')).toBe(19 * 60 + 30)
    expect(timeWindowEnd('귀가 후')).toBe(24 * 60)
    expect(timeWindowEnd('언젠가')).toBeNull()
    expect(timeToMinutes('오전')).toBe(7 * 60)
  })
})
