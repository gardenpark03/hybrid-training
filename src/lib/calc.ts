import { addDays, diffDays, mondayOf } from './dates'
import type { BodyLog, RunLog, Session, StrengthEntry, LiftKey, MeasureItem, MeasureEntry } from './types'

// ───────── 주차 ─────────
export interface WeekInfo {
  /** 0 = 측정 주, 1부터 훈련 주. 시작 전이면 음수 */
  week: number
  label: string
  isMeasureWeek: boolean
  isDeload: boolean
  isAdaptation: boolean
  beforeStart: boolean
  /** 이번 사이클(디로드까지 남은 훈련 주) 정보 */
  cyclePos: number
  note: string
}

export function weekInfo(dateISO: string, startDate: string, deloadEvery = 6): WeekInfo {
  const week = Math.floor(diffDays(mondayOf(dateISO), mondayOf(startDate)) / 7)
  const beforeStart = week < 0
  const isMeasureWeek = week === 0
  const isDeload = week > 0 && week % deloadEvery === 0
  const isAdaptation = week === 1 || week === 2
  const cyclePos = week > 0 ? ((week - 1) % deloadEvery) + 1 : 0
  let label = `${week}주차`
  let note = ''
  if (beforeStart) {
    label = `시작 ${-week}주 전`
    note = '설정에서 시작일(측정 주 월요일)을 확인하세요.'
  } else if (isMeasureWeek) {
    label = '측정 주'
    note = '루틴 대신 기준값을 재는 주예요. 하루에 다 재지 말고 일정대로 나눠서.'
  } else if (isDeload) {
    label = `${week}주차 · 디로드`
    note = '헬스장·기술·집 모두 세트 절반. 강도는 유지. 맨몸 최대 개수·기술 재측정.'
  } else if (isAdaptation) {
    note = '적응 기간: 모든 운동 RIR 2, 고립 운동 세트 −1, 기술은 1–4주차 볼륨.'
  } else if (week <= 4) {
    note = '기술 볼륨은 1–4주차 기준 (프론트레버 홀드 4회, 아처 2×3).'
  } else {
    note = `디로드까지 ${deloadEvery - cyclePos}주`
  }
  return { week, label, isMeasureWeek, isDeload, isAdaptation, beforeStart, cyclePos, note }
}

// ───────── 근력 ─────────
/** Epley 공식에 남은 반복 수(10 − RPE)를 더해 추정 1RM 계산 */
export function e1rm(load: number, reps: number, rpe?: number): number {
  if (!load || !reps) return 0
  const rir = rpe ? Math.max(0, 10 - rpe) : 0
  return load * (1 + (reps + rir) / 30)
}

export interface E1rmPoint {
  date: string
  value: number
  /** 중량 풀업·딥스는 추가 무게 기준 */
  added?: number
  source: 'manual' | 'session'
}

const WEIGHTED: LiftKey[] = ['wpu', 'wdip']

export function strengthHistory(
  lift: LiftKey,
  manual: StrengthEntry[],
  sessions: Session[],
  bodyweightFallback: number,
): E1rmPoint[] {
  const byDate = new Map<string, E1rmPoint>()
  const isWeighted = WEIGHTED.includes(lift)
  for (const m of manual) {
    if (m.deleted || m.lift !== lift) continue
    const bw = isWeighted ? (m.bodyweight ?? bodyweightFallback) : 0
    const total = e1rm(m.load + bw, m.reps, m.rpe)
    const p: E1rmPoint = { date: m.date, value: total, added: isWeighted ? total - bw : undefined, source: 'manual' }
    const prev = byDate.get(m.date)
    if (!prev || prev.value < p.value) byDate.set(m.date, p)
  }
  for (const s of sessions) {
    if (s.deleted) continue
    for (const e of s.entries) {
      if (e.lift !== lift) continue
      for (const set of e.sets) {
        if (!set.done || !set.reps || set.rpe == null) continue
        const load = set.weight ?? 0
        const bw = isWeighted ? bodyweightFallback : 0
        const total = e1rm(load + bw, set.reps, set.rpe)
        if (!total) continue
        const p: E1rmPoint = { date: s.date, value: total, added: isWeighted ? total - bw : undefined, source: 'session' }
        const prev = byDate.get(s.date)
        if (!prev || prev.value < p.value) byDate.set(s.date, p)
      }
    }
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
}

// ───────── 좌우 비대칭 ─────────
export function asymmetry(left?: number, right?: number): number | null {
  if (left == null || right == null || left <= 0 || right <= 0) return null
  return Math.abs(left - right) / Math.max(left, right)
}

export function weakerSide(left?: number, right?: number): 'L' | 'R' | null {
  if (left == null || right == null || left === right) return null
  return left < right ? 'L' : 'R'
}

export interface Verdict {
  text: string
  level: 'ok' | 'warn' | 'alert' | 'none'
}

export function verdictFor(item: MeasureItem, e?: MeasureEntry): Verdict {
  if (!e) return { text: '미측정', level: 'none' }
  switch (item.kind) {
    case 'bilateral': {
      const a = asymmetry(e.left, e.right)
      if (a == null) return { text: '좌우 모두 입력', level: 'none' }
      const weak = weakerSide(e.left, e.right)
      const side = weak === 'L' ? '왼쪽' : weak === 'R' ? '오른쪽' : ''
      const pct = `${(a * 100).toFixed(1)}%`
      if (a >= 0.15) return { text: `차이 ${pct} · ${side} 약함 → 재측정`, level: 'warn' }
      return { text: `차이 ${pct}${side ? ` · ${side}` : ''} (정상 범위)`, level: 'ok' }
    }
    case 'atr':
      if (e.value == null) return { text: '미측정', level: 'none' }
      if (e.value >= 7) return { text: '7° 이상 → 진료', level: 'alert' }
      if (e.value >= 5) return { text: '5° 이상 → 진료 고려', level: 'warn' }
      return { text: '정상 범위', level: 'ok' }
    case 'lld':
      if (e.value == null) return { text: '미측정', level: 'none' }
      if (e.value >= 1.5) return { text: '1.5cm 이상 → 반복되면 진료', level: 'warn' }
      return { text: '정상 범위', level: 'ok' }
    case 'pain':
      if (e.value == null) return { text: '미측정', level: 'none' }
      if (e.value > 3) return { text: '3 초과 → 동작 조정', level: 'warn' }
      return { text: '허용 범위', level: 'ok' }
    default:
      return e.value == null ? { text: '미측정', level: 'none' } : { text: '', level: 'ok' }
  }
}

// ───────── 러닝 ─────────
export function longestInLast30(runs: RunLog[], dateISO: string, excludeId?: string): number {
  const from = addDays(dateISO, -30)
  let max = 0
  for (const r of runs) {
    if (r.deleted || r.id === excludeId) continue
    if (r.date >= from && r.date < dateISO && r.distanceKm > max) max = r.distanceKm
  }
  return max
}

export function runCap(runs: RunLog[], dateISO: string, excludeId?: string): number | null {
  const m = longestInLast30(runs, dateISO, excludeId)
  return m > 0 ? m * 1.1 : null
}

export function paceText(distanceKm: number, minutes: number): string {
  if (!distanceKm || !minutes) return '—'
  const secPerKm = (minutes * 60) / distanceKm
  const m = Math.floor(secPerKm / 60)
  const s = Math.round(secPerKm % 60)
  return `${m}:${String(s === 60 ? 59 : s).padStart(2, '0')}/km`
}

// ───────── 체중 ─────────
export interface WeekAvg {
  monday: string
  avg: number
  count: number
  change?: number
}

export function weeklyWeights(logs: BodyLog[]): WeekAvg[] {
  const map = new Map<string, number[]>()
  for (const l of logs) {
    if (l.deleted || l.weight == null) continue
    const mon = mondayOf(l.date)
    const arr = map.get(mon) ?? []
    arr.push(l.weight)
    map.set(mon, arr)
  }
  const weeks = [...map.entries()]
    .map(([monday, arr]) => ({ monday, avg: arr.reduce((a, b) => a + b, 0) / arr.length, count: arr.length }))
    .sort((a, b) => a.monday.localeCompare(b.monday))
  return weeks.map((w, i) => (i === 0 ? w : { ...w, change: w.avg - weeks[i - 1].avg }))
}

export function weightAdvice(weeks: WeekAvg[], min: number, max: number): string | null {
  const recent = weeks.filter((w) => w.change != null).slice(-3)
  if (recent.length < 2) return null
  const avgChange = recent.reduce((a, w) => a + (w.change ?? 0), 0) / recent.length
  const fmt = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(2)}kg`
  if (avgChange < min) return `최근 주 평균 ${fmt(avgChange)}: 목표보다 느려요 → 매일 밥 반 공기(약 +150kcal) 추가`
  if (avgChange > max) return `최근 주 평균 ${fmt(avgChange)}: 목표보다 빨라요 → 러닝하는 날 추가분부터 줄이기`
  return `최근 주 평균 ${fmt(avgChange)}: 목표 범위 안 → 그대로 유지`
}

// ───────── 휴식 타이머 ─────────
/** "2–3분", "60–90초", "90초" 등에서 첫 숫자를 초로 */
export function parseRestSeconds(rest?: string): number | null {
  if (!rest) return null
  const m = rest.match(/(\d+(?:\.\d+)?)\s*(?:[–\-~]\s*\d+(?:\.\d+)?)?\s*(분|초)/)
  if (!m) return null
  const n = parseFloat(m[1])
  return m[2] === '분' ? Math.round(n * 60) : Math.round(n)
}

/** "3×5–6" 같은 처방에서 세트 수 추출 */
export function parseSetCount(prescription: string): number | null {
  const m = prescription.match(/(\d+)\s*[×x]/)
  return m ? parseInt(m[1], 10) : null
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10
}

// ───────── 시간 ─────────
const WORD_TIME: Record<string, number> = {
  오전: 7 * 60,
  '러닝 전': 7 * 60,
  저녁: 20 * 60,
  '헬스 직후': 20 * 60 + 30,
  '귀가 후': 21 * 60,
}

/** "18:00", "오전", "귀가 후" 같은 시간 표기를 분으로 (모르면 null) */
export function timeToMinutes(t?: string): number | null {
  if (!t) return null
  const m = t.match(/(\d{1,2}):(\d{2})/)
  if (m) return Number(m[1]) * 60 + Number(m[2])
  for (const [k, v] of Object.entries(WORD_TIME)) if (t.includes(k)) return v
  return null
}

/** 표기된 시간대가 끝나는 시각 (분). '오전'은 정오까지, 정확한 시각은 1시간 반 여유 */
const WORD_END: Record<string, number> = {
  오전: 12 * 60,
  '러닝 전': 9 * 60,
  저녁: 24 * 60,
  '헬스 직후': 21 * 60 + 30,
  '귀가 후': 24 * 60,
}

export function timeWindowEnd(t?: string): number | null {
  if (!t) return null
  const m = t.match(/(\d{1,2}):(\d{2})/)
  if (m) return Number(m[1]) * 60 + Number(m[2]) + 90
  for (const [k, v] of Object.entries(WORD_END)) if (t.includes(k)) return v
  return null
}

/** "2.5–3.0L", "약 2.0L" → 앞쪽 숫자(L) */
export function parseLiters(s: string): number | null {
  const m = s.match(/(\d+(?:\.\d+)?)/)
  return m ? Number(m[1]) : null
}
