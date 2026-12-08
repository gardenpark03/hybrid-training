import { addDays, dayKeyOf, mondayOf } from './dates'
import { paceText, round1, strengthHistory } from './calc'
import { muscleOf, parseRx } from './training'
import type { BodyLog, Check, LiftKey, NutritionDoc, PlanBlock, RoutineDoc, RunLog, Session, SkillLog, SkillsDoc, StrengthEntry } from './types'

// ───────── 체크 색인 ─────────
/** 날짜 → 완료한 체크 키 */
export type CheckIndex = Map<string, Set<string>>

export function indexChecks(checks: Check[]): CheckIndex {
  const m: CheckIndex = new Map()
  for (const c of checks) {
    if (c.deleted || !c.done) continue
    let s = m.get(c.date)
    if (!s) {
      s = new Set()
      m.set(c.date, s)
    }
    s.add(c.key)
  }
  return m
}

export function blocksFor(routine: RoutineDoc, date: string): PlanBlock[] {
  const key = dayKeyOf(date)
  return routine.days.find((d) => d.key === key)?.blocks.filter((b) => b.kind !== 'rest') ?? []
}

export interface Progress {
  done: number
  planned: number
}

export function dayProgress(routine: RoutineDoc, idx: CheckIndex, date: string): Progress {
  const blocks = blocksFor(routine, date)
  const set = idx.get(date)
  return { planned: blocks.length, done: set ? blocks.filter((b) => set.has(`block:${b.id}`)).length : 0 }
}

export function weekProgress(routine: RoutineDoc, idx: CheckIndex, monday: string): Progress {
  let done = 0
  let planned = 0
  for (let i = 0; i < 7; i++) {
    const p = dayProgress(routine, idx, addDays(monday, i))
    done += p.done
    planned += p.planned
  }
  return { done, planned }
}

export const WEEK_GOAL = 0.8

/**
 * 연속 달성 주: 계획한 블록의 80% 이상을 한 주.
 * 이번 주는 이미 달성했으면 세고, 아니면 아직 진행 중이라 끊지 않음.
 */
export function streakWeeks(routine: RoutineDoc, idx: CheckIndex, today: string, startDate: string): number {
  const firstWeek = addDays(mondayOf(startDate), 7)
  let mon = mondayOf(today)
  let n = 0
  let first = true
  while (mon >= firstWeek) {
    const p = weekProgress(routine, idx, mon)
    const ok = p.planned > 0 && p.done / p.planned >= WEEK_GOAL
    if (ok) n++
    else if (!first) break
    first = false
    mon = addDays(mon, -7)
  }
  return n
}

/** 월요일부터 시작하는 달력 칸 (앞뒤 달 날짜 포함, 6줄) */
export function monthCells(year: number, month0: number): { date: string; inMonth: boolean }[] {
  const firstISO = `${year}-${String(month0 + 1).padStart(2, '0')}-01`
  const start = mondayOf(firstISO)
  const cells: { date: string; inMonth: boolean }[] = []
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i)
    cells.push({ date: d, inMonth: Number(d.slice(5, 7)) === month0 + 1 })
  }
  // 마지막 줄이 전부 다음 달이면 자르기
  while (cells.length > 35 && cells.slice(-7).every((c) => !c.inMonth)) cells.splice(-7)
  return cells
}

// ───────── 부위별 주간 세트 ─────────
export function workSetsOf(e: Session['entries'][number]): number {
  if (e.isWarmup || e.track === 'check') return 0
  const done = e.sets.filter((s) => s.done)
  if (e.perSide) return Math.ceil(done.length / 2)
  return done.length
}

export function weeklyMuscleSets(routine: RoutineDoc, sessions: Session[], idx: CheckIndex, monday: string): Map<string, number> {
  const sun = addDays(monday, 6)
  const out = new Map<string, number>()
  const add = (m: string | null, n: number) => {
    if (!m || n <= 0) return
    out.set(m, (out.get(m) ?? 0) + n)
  }
  for (const s of sessions) {
    if (s.deleted || s.date < monday || s.date > sun) continue
    for (const e of s.entries) add(muscleOf(e.exerciseId, e.name), workSetsOf(e))
  }
  // 집 루틴은 체크로 기록 → 체크한 운동의 계획 세트 수
  for (let i = 0; i < 7; i++) {
    const date = addDays(monday, i)
    const set = idx.get(date)
    if (!set) continue
    for (const b of blocksFor(routine, date)) {
      if (b.kind !== 'home') continue
      for (const ex of b.exercises) {
        if (!set.has(`ex:${ex.id}`)) continue
        add(muscleOf(ex.id, ex.name), ex.sets ?? parseRx(ex.prescription).sets ?? 1)
      }
    }
  }
  return out
}

// ───────── 훈련 부하 (sRPE × 분, Foster 2001) ─────────
/**
 * 실제 운동 시간. 기록을 미리 열어 두고 늦게 시작한 경우,
 * 첫 세트 체크 30분 이상 전에 열었으면 첫 세트 5분 전을 시작으로 봄.
 */
export function sessionDurationMs(s: Session, now = Date.now()): number {
  const end = s.finishedAt ?? now
  let start = s.startedAt
  const times = s.entries.flatMap((e) => e.sets.map((x) => x.doneAt ?? 0)).filter((t) => t > 0)
  if (times.length) {
    const first = Math.min(...times)
    if (first - s.startedAt > 30 * 60000) start = first - 5 * 60000
  }
  return Math.max(0, end - start)
}

export function sessionMinutes(s: Session): number {
  if (!s.finishedAt) return 0
  return Math.min(240, sessionDurationMs(s) / 60000)
}

export function sessionLoad(s: Session): number | null {
  if (s.deleted || !s.rpe || !s.finishedAt) return null
  return Math.round(s.rpe * sessionMinutes(s))
}

export function runLoad(r: RunLog): number | null {
  if (r.deleted || !r.rpe) return null
  return Math.round(r.rpe * r.minutes)
}

export interface WeekLoad {
  monday: string
  load: number
  count: number
}

export function weeklyLoads(sessions: Session[], runs: RunLog[], mondays: string[]): WeekLoad[] {
  return mondays.map((monday) => {
    const sun = addDays(monday, 6)
    let load = 0
    let count = 0
    for (const s of sessions) {
      if (s.date < monday || s.date > sun) continue
      const l = sessionLoad(s)
      if (l != null) {
        load += l
        count++
      }
    }
    for (const r of runs) {
      if (r.date < monday || r.date > sun) continue
      const l = runLoad(r)
      if (l != null) {
        load += l
        count++
      }
    }
    return { monday, load, count }
  })
}

/** 이번 주 부하가 지난 4주 평균보다 많이 높은지 */
export function loadSpike(weeks: WeekLoad[]): number | null {
  if (weeks.length < 5) return null
  const cur = weeks[weeks.length - 1]
  const prev = weeks.slice(-5, -1).filter((w) => w.load > 0)
  if (prev.length < 3 || cur.load === 0) return null
  const avg = prev.reduce((a, w) => a + w.load, 0) / prev.length
  return avg > 0 ? cur.load / avg : null
}

// ───────── 식단·영양제 지키기 ─────────
export function itemsForDate(n: NutritionDoc, date: string) {
  const key = dayKeyOf(date)
  const dt = n.dayTypeOf[key]
  return n.timeline.filter((t) => (!t.dayTypes || t.dayTypes.length === 0 || t.dayTypes.includes(dt)) && (!t.days || t.days.length === 0 || t.days.includes(key)))
}

export function nutritionAdherence(n: NutritionDoc, idx: CheckIndex, from: string, to: string): { meals: Progress; sups: Progress } {
  const meals: Progress = { done: 0, planned: 0 }
  const sups: Progress = { done: 0, planned: 0 }
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const set = idx.get(d)
    for (const t of itemsForDate(n, d)) {
      const on = !!set?.has(`food:${t.id}`)
      if (t.kind === 'meal') {
        meals.planned++
        if (on) meals.done++
      }
      const k = t.supplements?.length ?? 0
      if (k) {
        sups.planned += k
        if (on) sups.done += k
      }
    }
  }
  return { meals, sups }
}

// ───────── 컨디션 ─────────
export interface Readiness {
  level: 'none' | 'good' | 'ok' | 'low'
  flags: string[]
  tip: string
  rhrBase?: number
}

function median(arr: number[]): number {
  const s = [...arr].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

export function readiness(today: BodyLog | undefined, history: BodyLog[], date: string): Readiness {
  const from = addDays(date, -14)
  const rhrs = history.filter((l) => !l.deleted && l.date >= from && l.date < date && l.rhr != null).map((l) => l.rhr!)
  const rhrBase = rhrs.length >= 3 ? median(rhrs) : undefined
  const flags: string[] = []
  if (!today || (today.sleep == null && today.rhr == null && today.condition == null)) return { level: 'none', flags, tip: '', rhrBase }
  if (today.sleep != null && today.sleep < 6) flags.push(`수면 ${today.sleep}시간`)
  if (today.rhr != null && rhrBase != null && today.rhr >= rhrBase + 7) flags.push(`안정시 심박 평소보다 +${Math.round(today.rhr - rhrBase)}`)
  if (today.condition != null && today.condition <= 2) flags.push('컨디션 낮음')
  const low = flags.length >= 2 || today.condition === 1
  if (low)
    return { level: 'low', flags, rhrBase, tip: '피곤 신호가 겹쳤어요. 빼는 순서: 고립 운동 → 목요일 이지런 → 맨몸 퍼포먼스 세트 −1. 기술과 큰 복합 운동은 지켜요.' }
  if (flags.length === 1) return { level: 'ok', flags, rhrBase, tip: '무리하지 말고 오늘은 RIR을 1 넉넉하게.' }
  return { level: 'good', flags, rhrBase, tip: today.condition && today.condition >= 4 ? '컨디션 좋아요. 계획대로 가요!' : '특별한 피로 신호는 없어요.' }
}

// ───────── 최고 기록 ─────────
export interface PrRow {
  group: '근력' | '맨몸' | '기술' | '러닝'
  label: string
  value: string
  date?: string
  sub?: string
}

const LIFT_NAMES: { key: LiftKey; label: string; weighted?: boolean }[] = [
  { key: 'bench', label: '벤치프레스' },
  { key: 'squat', label: '백스쿼트' },
  { key: 'deadlift', label: '데드리프트' },
  { key: 'ohp', label: 'OHP' },
  { key: 'wpu', label: '중량 풀업', weighted: true },
  { key: 'wdip', label: '중량 딥스', weighted: true },
]

const BW_IDS: { id: string; label: string }[] = [
  { id: 'fri-pullup', label: '맨몸 풀업 (한 세트)' },
  { id: 'fri-dip', label: '맨몸 딥스 (한 세트)' },
  { id: 'wed-pushup', label: '푸시업 (한 세트)' },
  { id: 'tue-hlr', label: '행잉 레그레이즈' },
]

export function prBoard(sessions: Session[], manual: StrengthEntry[], skillLogs: SkillLog[], skills: SkillsDoc, runs: RunLog[], bodyweight: number): PrRow[] {
  const rows: PrRow[] = []
  for (const l of LIFT_NAMES) {
    const h = strengthHistory(l.key, manual, sessions, bodyweight)
    if (!h.length) continue
    const best = h.reduce((a, b) => ((l.weighted ? b.added ?? 0 : b.value) > (l.weighted ? a.added ?? 0 : a.value) ? b : a))
    const v = l.weighted ? best.added ?? 0 : best.value
    rows.push({ group: '근력', label: l.label, value: `${l.weighted ? '+' : ''}${round1(v)}kg`, date: best.date, sub: '추정 1RM' })
  }
  for (const b of BW_IDS) {
    let best = 0
    let date: string | undefined
    for (const s of sessions) {
      if (s.deleted) continue
      for (const e of s.entries) {
        if (e.exerciseId !== b.id) continue
        for (const st of e.sets) {
          if (st.done && (st.reps ?? 0) > best) {
            best = st.reps ?? 0
            date = s.date
          }
        }
      }
    }
    if (best > 0) rows.push({ group: '맨몸', label: b.label, value: `${best}회`, date })
  }
  for (const def of skills.skills) {
    const mine = skillLogs.filter((l) => !l.deleted && l.skill === def.key)
    if (!mine.length) continue
    let topIdx = -1
    for (const l of mine) topIdx = Math.max(topIdx, def.stages.findIndex((s) => s.id === l.stageId))
    const stage = def.stages[topIdx]
    if (!stage) continue
    const atStage = mine.filter((l) => l.stageId === stage.id)
    const best = atStage.reduce((a, b) => (b.value > a.value ? b : a))
    rows.push({ group: '기술', label: def.name, value: `${best.value}${stage.unit === 'reps' ? '회' : '초'}`, date: best.date, sub: stage.name })
  }
  const live = runs.filter((r) => !r.deleted)
  if (live.length) {
    const longest = live.reduce((a, b) => (b.distanceKm > a.distanceKm ? b : a))
    rows.push({ group: '러닝', label: '최장 거리', value: `${round1(longest.distanceKm)}km`, date: longest.date })
    const fiveK = live.filter((r) => r.type === '5km 기록')
    if (fiveK.length) {
      const b = fiveK.reduce((a, c) => (c.minutes < a.minutes ? c : a))
      rows.push({ group: '러닝', label: '5km', value: `${Math.floor(b.minutes)}:${String(Math.round((b.minutes % 1) * 60)).padStart(2, '0')}`, date: b.date })
    }
    const paced = live.filter((r) => r.distanceKm >= 3)
    if (paced.length) {
      const b = paced.reduce((a, c) => (c.minutes / c.distanceKm < a.minutes / a.distanceKm ? c : a))
      rows.push({ group: '러닝', label: '가장 빠른 페이스 (3km 이상)', value: paceText(b.distanceKm, b.minutes), date: b.date })
    }
  }
  return rows
}
