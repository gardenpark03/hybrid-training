import { describe, expect, it } from 'vitest'
import { holdTarget, isBarbell, loadStep, muscleOf, parseRx, parseVolumeTarget, partMatches, percentTable, platesFor, suggestNext, warmupSets } from './training'
import { weekInfo } from './calc'
import { addDays } from './dates'
import type { SessionEntry, SetLog, SkillsDoc } from './types'

const START = '2026-12-07'
const week3 = weekInfo('2026-12-28', START)
const week1 = weekInfo('2026-12-14', START)
const deload = weekInfo(addDays(START, 6 * 7), START)

function entry(p: Partial<SessionEntry> = {}): SessionEntry {
  return { exerciseId: 'mon-bench', name: '벤치프레스', prescription: '4×4–6, RIR 1–2', track: 'weight', lift: 'bench', sets: [], ...p }
}
const set = (weight: number | undefined, reps: number, extra: Partial<SetLog> = {}): SetLog => ({ weight, reps, done: true, ...extra })

describe('parseRx', () => {
  it('세트×횟수와 RIR', () => {
    expect(parseRx('4×4–6, RIR 1–2')).toMatchObject({ sets: 4, repsLow: 4, repsHigh: 6, rirLow: 1, rirHigh: 2 })
    expect(parseRx('3x12-20')).toMatchObject({ sets: 3, repsLow: 12, repsHigh: 20 })
    expect(parseRx('3×8')).toMatchObject({ sets: 3, repsLow: 8, repsHigh: 8 })
  })
  it('최대 반복 처방', () => {
    const r = parseRx('3×최대−1')
    expect(r.isMax).toBe(true)
    expect(r.sets).toBe(3)
  })
  it('초 처방', () => {
    expect(parseRx('3×15–20초')).toMatchObject({ sets: 3, secLow: 15, secHigh: 20 })
    // '초 ×' 앞의 범위가 세트당 목표
    expect(parseRx('3–6초 × 6')).toMatchObject({ secLow: 3, secHigh: 6, sets: 6 })
  })
  it('탑 세트 + 백오프', () => {
    expect(parseRx('탑 1×3–5 + 백오프 2×5')).toMatchObject({ sets: 1, repsLow: 3, repsHigh: 5 })
  })
})

describe('바벨·무게 단계', () => {
  it('바벨 구분', () => {
    expect(isBarbell(entry())).toBe(true)
    expect(isBarbell(entry({ name: '덤벨 인클라인 프레스', lift: undefined }))).toBe(false)
    expect(isBarbell(entry({ name: '중량 풀업', track: 'weighted', lift: 'wpu' }))).toBe(false)
  })
  it('하체 바벨은 5kg, 상체 2.5kg, 덤벨 2kg', () => {
    expect(loadStep(entry({ name: '백스쿼트', lift: 'squat' }))).toBe(5)
    expect(loadStep(entry())).toBe(2.5)
    expect(loadStep(entry({ name: '덤벨 레터럴 레이즈', lift: undefined }))).toBe(2)
    expect(loadStep(entry({ name: '중량 딥스', track: 'weighted', lift: 'wdip' }))).toBe(2.5)
  })
})

describe('suggestNext (점진적 과부하)', () => {
  const cur = entry()
  it('모든 세트 상단 성공 → 한 단계 올림', () => {
    const prev = entry({ sets: [set(100, 6, { rpe: 8.5 }), set(100, 6), set(100, 6), set(100, 6)] })
    const s = suggestNext(cur, prev, week3)
    expect(s?.kind).toBe('up')
    expect(s?.weight).toBe(102.5)
    expect(s?.reps).toBe(4)
  })
  it('하체는 5kg 올림', () => {
    const sq = entry({ exerciseId: 'tue-squat', name: '백스쿼트', lift: 'squat' })
    const prev = { ...sq, sets: [set(120, 6), set(120, 6), set(120, 6), set(120, 6)] }
    expect(suggestNext(sq, prev, week3)?.weight).toBe(125)
  })
  it('적응 기간에는 유지', () => {
    const prev = entry({ sets: [set(100, 6), set(100, 6), set(100, 6), set(100, 6)] })
    const s = suggestNext(cur, prev, week1)
    expect(s?.kind).toBe('hold')
    expect(s?.weight).toBe(100)
  })
  it('RPE 9.5 이상이면 유지', () => {
    const prev = entry({ sets: [set(100, 6), set(100, 6), set(100, 6), set(100, 6, { rpe: 10 })] })
    expect(suggestNext(cur, prev, week3)?.kind).toBe('hold')
  })
  it('못 채운 세트가 있으면 +1회', () => {
    const prev = entry({ sets: [set(100, 6), set(100, 5), set(100, 4), set(100, 4)] })
    const s = suggestNext(cur, prev, week3)
    expect(s?.kind).toBe('reps')
    expect(s?.weight).toBe(100)
    expect(s?.reps).toBe(5)
  })
  it('디로드는 무게 유지', () => {
    const prev = entry({ sets: [set(100, 6), set(100, 6)] })
    const s = suggestNext(cur, prev, deload)
    expect(s?.kind).toBe('deload')
    expect(s?.weight).toBe(100)
  })
  it('최대 반복 처방은 합계 +1 목표', () => {
    const pu = entry({ exerciseId: 'fri-pullup', name: '풀업', prescription: '3×최대−1', track: 'bodyweight', lift: undefined })
    const prev = { ...pu, sets: [set(undefined, 15), set(undefined, 12), set(undefined, 10)] }
    const s = suggestNext(pu, prev, week3)
    expect(s?.kind).toBe('max')
    expect(s?.text).toContain('38')
    expect(s?.reps).toBe(14)
  })
  it('처음 하는 운동', () => {
    expect(suggestNext(cur, undefined, week3)?.kind).toBe('first')
  })
  it('시간·체크 운동은 추천 없음', () => {
    expect(suggestNext(entry({ track: 'time', prescription: '3×20초' }), undefined, week3)).toBeNull()
    expect(suggestNext(entry({ track: 'check' }), undefined, week3)).toBeNull()
  })
})

describe('원판', () => {
  it('정확히 만들 수 있는 무게', () => {
    expect(platesFor(100)).toEqual({ perSide: [20, 20], achieved: 100, remainder: 0 })
    expect(platesFor(102.5).perSide).toEqual([20, 20, 1.25])
    expect(platesFor(60, 20).perSide).toEqual([20])
  })
  it('못 만드는 나머지', () => {
    const r = platesFor(101)
    expect(r.achieved).toBe(100)
    expect(r.remainder).toBe(1)
  })
  it('봉보다 가벼우면 원판 없음', () => {
    expect(platesFor(15).perSide).toEqual([])
  })
  it('가진 원판만 사용', () => {
    expect(platesFor(100, 20, [10, 5]).perSide).toEqual([10, 10, 10, 10])
  })
})

describe('워밍업·퍼센트 표', () => {
  it('작업 무게까지 램프', () => {
    expect(warmupSets(100)).toEqual([
      { weight: 20, reps: 10 },
      { weight: 40, reps: 5 },
      { weight: 60, reps: 3 },
      { weight: 75, reps: 2 },
      { weight: 85, reps: 1 },
    ])
    expect(warmupSets(20)).toEqual([])
    expect(warmupSets(50).map((w) => w.weight)).toEqual([20, 30, 37.5])
  })
  it('퍼센트 표', () => {
    const t = percentTable(100)
    expect(t[0]).toEqual({ pct: 95, weight: 95, reps: 2 })
    expect(t.find((r) => r.pct === 80)?.reps).toBe(8)
    expect(t.every((r) => r.weight % 2.5 === 0)).toBe(true)
  })
})

describe('홀드 목표', () => {
  const skills = {
    id: 'skills',
    updatedAt: 1,
    current: { handstand: 'hs1' },
    principles: [],
    skills: [{ key: 'handstand', name: '핸드스탠드', schedule: '', tips: [], stages: [{ id: 'hs1', name: '벽', how: '', criteria: '', unit: 'sec', target: 60 }] }],
  } as unknown as SkillsDoc
  it('기술 단계 목표가 먼저', () => {
    expect(holdTarget({ skill: 'handstand', prescription: '3×20초' }, skills)).toBe(60)
  })
  it('없으면 처방의 초', () => {
    expect(holdTarget({ prescription: '3×15–20초' })).toBe(15)
  })
})

describe('부위', () => {
  it('ID와 이름으로 부위 찾기', () => {
    expect(muscleOf('mon-bench', '벤치프레스')).toBe('가슴')
    expect(muscleOf('x', '레그 익스텐션')).toBe('대퇴사두')
    expect(muscleOf('x', '케이블 트라이셉스 익스텐션')).toBe('삼두')
    expect(muscleOf('x', '바벨 컬')).toBe('이두')
    expect(muscleOf('x', '리스트 컬')).toBe('전완')
    expect(muscleOf('x', '밴드 페이스풀')).toBe('어깨 뒤')
  })
  it('교정 운동은 볼륨에서 빠짐', () => {
    expect(muscleOf('x', '푸시업 플러스')).toBeNull()
    expect(muscleOf('x', '옆으로 누워 외회전')).toBeNull()
    expect(muscleOf('x', '데드버그')).toBeNull()
  })
  it('볼륨 목록과 맞추기', () => {
    expect(partMatches('고강도 복근·코어', '복근·코어')).toBe(true)
    expect(partMatches('어깨 옆', '어깨 뒤')).toBe(false)
    expect(parseVolumeTarget('20 (윗가슴 8)')).toBe(20)
    expect(parseVolumeTarget('직접 8 + 복합')).toBe(8)
    expect(parseVolumeTarget('없음')).toBeNull()
  })
})
