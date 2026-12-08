import { e1rm, round1, type WeekInfo } from './calc'
import type { LiftKey, SessionEntry, SetLog, SkillsDoc } from './types'

// ───────── 처방 읽기 ─────────
export interface Rx {
  sets?: number
  repsLow?: number
  repsHigh?: number
  /** 목표 남은 반복 (RIR) */
  rirLow?: number
  rirHigh?: number
  /** "최대−1" 같은 처방 */
  isMax?: boolean
  secLow?: number
  secHigh?: number
}

/** "4×4–6, RIR 1–2", "3×12–20", "2×최대−1", "3×15–20초" 같은 처방 문장을 숫자로 */
export function parseRx(text: string): Rx {
  const t = text.replace(/x/gi, '×').replace(/~/g, '–').replace(/-/g, '–')
  const rx: Rx = {}
  const m = t.match(/(\d+)\s*×\s*(\d+)(?:\s*–\s*(\d+))?\s*(초)?/)
  if (m) {
    rx.sets = Number(m[1])
    const lo = Number(m[2])
    const hi = m[3] ? Number(m[3]) : lo
    if (m[4]) {
      rx.secLow = lo
      rx.secHigh = hi
    } else {
      rx.repsLow = lo
      rx.repsHigh = hi
    }
  } else {
    const s = t.match(/(\d+)\s*×/)
    if (s) rx.sets = Number(s[1])
  }
  if (/최대/.test(t)) rx.isMax = true
  if (rx.secLow == null) {
    // "3–6초 × 6"처럼 '초 ×' 앞의 범위가 실제 세트당 목표
    const secX = t.match(/(\d+)(?:\s*–\s*(\d+))?\s*초\s*×\s*(\d+)?/)
    const sec = secX ?? t.match(/(\d+)(?:\s*–\s*(\d+))?\s*초/)
    if (sec) {
      rx.secLow = Number(sec[1])
      rx.secHigh = sec[2] ? Number(sec[2]) : Number(sec[1])
      if (secX?.[3] && rx.sets == null) rx.sets = Number(secX[3])
    }
  }
  const rir = t.match(/RIR\s*(\d+)(?:\s*–\s*(\d+))?/)
  if (rir) {
    rx.rirLow = Number(rir[1])
    rx.rirHigh = rir[2] ? Number(rir[2]) : Number(rir[1])
  }
  return rx
}

// ───────── 바벨·하체 구분 ─────────
const LOWER_RE = /스쿼트|데드|RDL|런지|힙 ?쓰러스트|레그 ?프레스/
const BARBELL_RE = /바벨|벤치프레스|스쿼트|데드리프트|RDL|OHP|힙 ?쓰러스트|프론트스쿼트/
const NOT_BARBELL_RE = /덤벨|머신|케이블|고블릿|불가리안|스미스|레그 ?프레스/

export function isBarbell(e: Pick<SessionEntry, 'name' | 'lift' | 'track'>): boolean {
  if (e.track !== 'weight') return false
  if (e.lift && ['bench', 'squat', 'deadlift', 'ohp'].includes(e.lift)) return true
  if (NOT_BARBELL_RE.test(e.name) && !/바벨/.test(e.name)) return false
  return BARBELL_RE.test(e.name)
}

export function isLowerBody(name: string, lift?: LiftKey): boolean {
  return lift === 'squat' || lift === 'deadlift' || LOWER_RE.test(name)
}

/** 무게를 올릴 때 한 단계 */
export function loadStep(e: Pick<SessionEntry, 'name' | 'lift' | 'track'>): number {
  if (e.track === 'weighted') return 2.5
  if (isBarbell(e)) return isLowerBody(e.name, e.lift) ? 5 : 2.5
  if (/덤벨/.test(e.name)) return 2
  return 2.5
}

export function roundTo(n: number, step = 2.5): number {
  return Math.round(n / step) * step
}

// ───────── 다음 무게 추천 (점진적 과부하) ─────────
export interface Suggestion {
  kind: 'up' | 'reps' | 'hold' | 'deload' | 'max' | 'first'
  text: string
  weight?: number
  reps?: number
}

function doneSets(e: SessionEntry): SetLog[] {
  return e.sets.filter((s) => s.done && (s.reps ?? 0) > 0)
}

/**
 * 지난 기록과 처방으로 오늘 무게·횟수 추천.
 * 원칙(루틴 규칙 4): 횟수 범위 상단을 목표 RIR로 모든 세트 성공하면 올림.
 */
export function suggestNext(entry: SessionEntry, prev: SessionEntry | undefined, wi?: WeekInfo): Suggestion | null {
  if (entry.isWarmup || entry.track === 'check' || entry.track === 'time') return null
  const rx = parseRx(entry.prescription)
  const prevSets = prev ? doneSets(prev) : []

  if (rx.isMax) {
    if (!prevSets.length) return { kind: 'first', text: '첫 세트는 실패 1회 전까지. 그 개수 −1이 나머지 세트 목표' }
    const best = Math.max(...prevSets.map((s) => s.reps ?? 0))
    const total = prevSets.reduce((a, s) => a + (s.reps ?? 0), 0)
    return { kind: 'max', text: `지난번 최고 ${best}회 · 합계 ${total}회 → 오늘 합계 ${total + 1}회 이상`, reps: Math.max(1, best - 1) }
  }

  if (wi?.isDeload) {
    const top = prevSets.length ? Math.max(...prevSets.map((s) => s.weight ?? 0)) : undefined
    return { kind: 'deload', text: top != null && entry.track !== 'bodyweight' ? `디로드: ${fmtW(entry, top)} 그대로, 세트만 절반` : '디로드: 강도 그대로, 세트만 절반', weight: top, reps: rx.repsLow }
  }

  if (!prevSets.length || rx.repsHigh == null) {
    if (rx.repsLow == null) return null
    return { kind: 'first', text: `처음이면 ${rx.repsLow}–${rx.repsHigh}회를 RIR ${rx.rirHigh ?? 2}로 할 수 있는 무게부터`, reps: rx.repsLow }
  }

  const lo = rx.repsLow ?? rx.repsHigh
  const hi = rx.repsHigh
  // 기준은 지난번 가장 무거운 무게로 한 세트들
  const topW = Math.max(...prevSets.map((s) => s.weight ?? 0))
  const atTop = prevSets.filter((s) => (s.weight ?? 0) === topW)
  const allTop = atTop.length >= Math.min(prevSets.length, rx.sets ?? prevSets.length) && atTop.every((s) => (s.reps ?? 0) >= hi)
  const tooHard = atTop.some((s) => (s.rpe ?? 0) >= 9.5 && (rx.rirLow ?? 1) >= 1)
  const adapt = wi?.isAdaptation

  if (entry.track === 'bodyweight') {
    if (allTop) return { kind: 'up', text: `모든 세트 ${hi}회 달성 → 더 어려운 변형이나 중량 추가 고려`, reps: hi }
    const minReps = Math.min(...prevSets.map((s) => s.reps ?? 0))
    return { kind: 'reps', text: `지난번 ${prevSets.map((s) => s.reps).join('/')}회 → 낮은 세트부터 +1회 (목표 ${hi}회)`, reps: Math.min(hi, minReps + 1) }
  }

  if (allTop && !tooHard && !adapt) {
    const next = round1(topW + loadStep(entry))
    return { kind: 'up', text: `지난번 ${fmtW(entry, topW)}로 모든 세트 ${hi}회 성공 → 한 단계 올려요`, weight: next, reps: lo }
  }
  if (tooHard) {
    return { kind: 'hold', text: `지난번 RPE가 높았어요 → ${fmtW(entry, topW)} 유지, RIR 지키기`, weight: topW, reps: lo }
  }
  if (allTop && adapt) {
    return { kind: 'hold', text: `적응 기간(RIR 2): ${fmtW(entry, topW)} 유지, 3주차부터 올리기`, weight: topW, reps: hi }
  }
  const minReps = Math.min(...atTop.map((s) => s.reps ?? 0))
  const target = Math.min(hi, Math.max(lo, minReps + 1))
  return { kind: 'reps', text: `${fmtW(entry, topW)} 유지 → 세트당 +1회 (목표 ${hi}회까지)`, weight: topW, reps: target }
}

function fmtW(e: Pick<SessionEntry, 'track'>, w: number): string {
  if (e.track === 'weighted') return w > 0 ? `+${round1(w)}kg` : '맨몸'
  return `${round1(w)}kg`
}

// ───────── 원판 계산 ─────────
export interface PlateResult {
  perSide: number[]
  /** 실제로 만들 수 있는 무게 */
  achieved: number
  /** 만들 수 없는 나머지 (0이면 정확) */
  remainder: number
}

export function platesFor(total: number, bar = 20, plates: number[] = [20, 15, 10, 5, 2.5, 1.25]): PlateResult {
  const sorted = [...plates].sort((a, b) => b - a)
  let side = Math.max(0, (total - bar) / 2)
  const perSide: number[] = []
  for (const p of sorted) {
    while (side + 1e-9 >= p) {
      perSide.push(p)
      side = Math.round((side - p) * 1000) / 1000
    }
  }
  const achieved = bar + perSide.reduce((a, b) => a + b, 0) * 2
  return { perSide, achieved: round1(achieved), remainder: round1(Math.max(0, total - achieved)) }
}

/** 국제 규격 원판 색 */
export const PLATE_COLOR: Record<string, string> = {
  '25': '#dc2626',
  '20': '#2563eb',
  '15': '#eab308',
  '10': '#16a34a',
  '5': '#f8fafc',
  '2.5': '#ef4444',
  '1.25': '#94a3b8',
}

// ───────── 워밍업 세트 ─────────
export interface WarmSet {
  weight: number
  reps: number
}

/** 작업 무게까지 올라가는 램프 세트 (빈 봉 → 40 → 60 → 75 → 85%) */
export function warmupSets(work: number, bar = 20): WarmSet[] {
  if (!work || work <= bar) return []
  const out: WarmSet[] = [{ weight: bar, reps: 10 }]
  const steps: [number, number][] = [
    [0.4, 5],
    [0.6, 3],
    [0.75, 2],
    [0.85, 1],
  ]
  for (const [pct, reps] of steps) {
    const w = roundTo(work * pct, 2.5)
    if (w <= out[out.length - 1].weight || w >= work) continue
    if (work < 60 && pct > 0.75) continue
    out.push({ weight: w, reps })
  }
  return out
}

// ───────── 1RM 퍼센트 표 ─────────
export function percentTable(oneRm: number): { pct: number; weight: number; reps: number }[] {
  return [95, 90, 85, 80, 75, 70, 65, 60].map((pct) => {
    const load = (oneRm * pct) / 100
    // Epley 역산: reps = 30 × (1RM / load − 1)
    const reps = Math.max(1, Math.round(30 * (100 / pct - 1)))
    return { pct, weight: roundTo(load, 2.5), reps }
  })
}

/** 오늘 세트들 중 가장 높은 추정 1RM */
export function bestE1rm(e: SessionEntry, bodyweight: number): number {
  const bw = e.track === 'weighted' ? bodyweight : 0
  return Math.max(0, ...e.sets.filter((x) => x.done && x.reps && x.rpe != null).map((x) => e1rm((x.weight ?? 0) + bw, x.reps ?? 0, x.rpe) - bw))
}

// ───────── 홀드 목표 시간 ─────────
/** 시간 운동의 목표 초: 기술 단계 기준 → 처방의 초 범위 아래쪽 */
export function holdTarget(e: Pick<SessionEntry, 'skill' | 'prescription'>, skills?: SkillsDoc): number | undefined {
  if (e.skill && skills) {
    const stageId = skills.current[e.skill]
    const stage = skills.skills.find((s) => s.key === e.skill)?.stages.find((s) => s.id === stageId)
    if (stage?.unit === 'sec' && stage.target && e.skill !== 'frontlever') return stage.target
  }
  const rx = parseRx(e.prescription)
  return rx.secLow
}

// ───────── 부위 ─────────
/** 루틴 주간 볼륨 목록의 부위 이름과 맞춤 */
const MUSCLE_BY_ID: Record<string, string> = {
  'mon-wpu': '등', 'mon-bench': '가슴', 'mon-csrow': '등', 'mon-lat': '어깨 옆', 'mon-1arow': '등', 'mon-incmach': '가슴', 'mon-rdelt': '어깨 뒤', 'mon-inccurl': '이두',
  'tue-squat': '대퇴사두', 'tue-rdl': '햄스트링', 'tue-bss': '대퇴사두', 'tue-lcurl': '햄스트링', 'tue-lext': '대퇴사두', 'tue-calf': '종아리', 'tue-hlr': '복근·코어', 'tue-abwheel': '복근·코어',
  'wed-wdip': '가슴', 'wed-pushup': '가슴', 'wed-incdb': '가슴', 'wed-fly': '가슴', 'wed-lat': '어깨 옆', 'wed-ohext': '삼두', 'wed-pushdown': '삼두', 'wed-wcurl': '전완', 'wed-rwcurl': '전완', 'wed-prosup': '전완',
  'wed-ppp': '가슴', 'wed-1arow': '등', 'wed-rdelt': '어깨 뒤', 'fri-pushdown': '삼두',
  'fri-pullup': '등', 'fri-dip': '가슴', 'fri-ohp': '어깨 앞', 'fri-tbar': '등', 'fri-lat': '어깨 옆', 'fri-rdelt': '어깨 뒤', 'fri-hammer': '이두', 'fri-bbcurl': '이두', 'fri-deadhang': '전완',
  'sat-dl': '햄스트링', 'sat-fsq': '대퇴사두', 'sat-nordic': '햄스트링', 'sat-lunge': '대퇴사두', 'sat-hipthrust': '둔근', 'sat-shrug': '상부 승모', 'sat-calf': '종아리', 'sat-ccrunch': '복근·코어',
  'sat-lsit': '복근·코어', 'sat-hollow': '복근·코어', 'tue-hollow': '복근·코어',
}

const MUSCLE_RULES: [RegExp, string][] = [
  [/리스트 ?컬|회내|회외|데드행|그립/, '전완'],
  [/레그 ?컬|노르딕|RDL|데드리프트|굿모닝/, '햄스트링'],
  [/레그 ?익스텐션|레그 ?프레스|스쿼트|런지|스텝업/, '대퇴사두'],
  [/카프/, '종아리'],
  [/힙 ?쓰러스트|브릿지|글루트/, '둔근'],
  [/슈러그/, '상부 승모'],
  [/레터럴|사이드 ?레이즈/, '어깨 옆'],
  [/리어|페이스 ?풀|풀 ?어파트/, '어깨 뒤'],
  [/OHP|오버헤드 ?프레스|숄더 ?프레스|밀리터리/, '어깨 앞'],
  [/트라이셉스|푸시다운|스컬|킥백|익스텐션/, '삼두'],
  [/컬/, '이두'],
  [/벤치|프레스|딥스|푸시업|플라이|체스트/, '가슴'],
  [/풀업|친업|턱걸이|로우|랫|풀다운/, '등'],
  [/크런치|레그레이즈|앱휠|플랭크|할로우|L-sit|싯업/, '복근·코어'],
]

/** 교정·가동성 운동은 근비대 볼륨에 넣지 않음 */
const CORRECTIVE_RE = /푸시업 ?플러스|팔로프|데드버그|외회전|Y ?레이즈|턱 ?당기기|폼롤러|스트레칭|모빌리티/

export function muscleOf(exerciseId: string, name: string): string | null {
  if (MUSCLE_BY_ID[exerciseId]) return MUSCLE_BY_ID[exerciseId]
  if (CORRECTIVE_RE.test(name)) return null
  for (const [re, m] of MUSCLE_RULES) if (re.test(name)) return m
  return null
}

/** 볼륨 목록의 부위 문장("고강도 복근·코어")과 부위 이름("복근·코어")이 같은지 */
export function partMatches(part: string, muscle: string): boolean {
  const a = part.replace(/\s/g, '')
  const b = muscle.replace(/\s/g, '')
  return a === b || a.includes(b) || b.includes(a)
}

/** "20 (윗가슴 8)", "16 + 프론트레버 홀드", "직접 8 + …" → 20, 16, 8 */
export function parseVolumeTarget(sets: string): number | null {
  const m = sets.match(/(\d+)/)
  return m ? Number(m[1]) : null
}
