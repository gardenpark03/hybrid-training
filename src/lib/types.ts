// ───────── 공통 ─────────
export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'
export const DAY_KEYS: DayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
export const DAY_LABEL: Record<DayKey, string> = {
  mon: '월', tue: '화', wed: '수', thu: '목', fri: '금', sat: '토', sun: '일',
}

/** 동기화되는 모든 레코드의 공통 필드 */
export interface Syncable {
  id: string
  updatedAt: number
  deleted?: boolean
}

// ───────── 루틴 ─────────
export type BlockKind = 'run' | 'skill' | 'gym' | 'home' | 'rest'
export type TrackType = 'weight' | 'bodyweight' | 'weighted' | 'time' | 'check'
export type LiftKey = 'bench' | 'squat' | 'deadlift' | 'ohp' | 'wpu' | 'wdip'
export type SkillKey = 'frontlever' | 'handstand' | 'oap' | 'planche' | 'lsit'

export interface PlanExercise {
  id: string
  name: string
  /** 화면에 보이는 처방. 예: "3×5–6, RIR 1–2" */
  prescription: string
  rest?: string
  note?: string
  /** 같은 글자면 슈퍼세트로 묶어서 보여줌 */
  group?: string
  /** 기록 방식 */
  track: TrackType
  /** 기록 화면에서 기본으로 만들 세트 수 */
  sets?: number
  perSide?: boolean
  lift?: LiftKey
  skill?: SkillKey
  /** 워밍업·스트레칭처럼 체크만 하는 항목 */
  isWarmup?: boolean
  /** 선택 운동 (기록 화면에서 세트 없이 시작) */
  optional?: boolean
}

export interface PlanBlock {
  id: string
  kind: BlockKind
  title: string
  where?: string
  time?: string
  note?: string
  exercises: PlanExercise[]
}

export interface PlanDay {
  key: DayKey
  title: string
  summary: string
  blocks: PlanBlock[]
}

export interface RoutineDoc extends Syncable {
  id: 'routine'
  days: PlanDay[]
  rules: string[]
  notes: string[]
  volume: { part: string; sets: string }[]
}

// ───────── 기술 ─────────
export interface SkillStage {
  id: string
  name: string
  how: string
  criteria: string
  unit: 'sec' | 'reps'
  perSide?: boolean
  /** 다음 단계 기준 숫자 (자동 판정용, 없으면 직접 판단) */
  target?: number
  targetSets?: number
}

export interface SkillDef {
  key: SkillKey
  name: string
  schedule: string
  cleanRule?: string
  tips: string[]
  stages: SkillStage[]
  estimate?: string
}

export interface SkillsDoc extends Syncable {
  id: 'skills'
  skills: SkillDef[]
  current: Partial<Record<SkillKey, string>>
  principles: string[]
}

export interface SkillLog extends Syncable {
  date: string
  skill: SkillKey
  stageId: string
  side?: 'L' | 'R' | 'B'
  /** 초 또는 회 */
  value: number
  sets?: number
  pain?: number
  note?: string
  /** 운동 기록에서 자동으로 만든 경우 그 기록 id */
  sessionId?: string
}

// ───────── 측정 ─────────
export type MeasureKind = 'single' | 'bilateral' | 'atr' | 'lld' | 'pain'

export interface MeasureItem {
  id: string
  cat: string
  name: string
  unit: string
  kind: MeasureKind
  how?: string
  /** 숫자가 작을수록 좋은 항목 (예: 각도 차이, 통증) */
  lowerIsBetter?: boolean
}

export interface MeasureDoc extends Syncable {
  id: 'measure'
  items: MeasureItem[]
  schedule: { day: DayKey; text: string }[]
  cycles: { what: string; when: string }[]
}

export interface MeasureEntry extends Syncable {
  date: string
  itemId: string
  value?: number
  left?: number
  right?: number
  first?: 'L' | 'R'
  note?: string
}

export interface BodyLog extends Syncable {
  /** id = date */
  date: string
  weight?: number
  waist?: number
  sleep?: number
  rhr?: number
  condition?: number
  /** 마신 물 (ml) */
  water?: number
  note?: string
}

export interface StrengthEntry extends Syncable {
  date: string
  lift: LiftKey
  bodyweight?: number
  load: number
  reps: number
  rpe: number
  note?: string
}

export type RunType = '이지런' | '역치' | '인터벌' | '5km 기록' | '기타'

export interface RunLog extends Syncable {
  date: string
  type: RunType
  distanceKm: number
  minutes: number
  hr?: number
  rpe?: number
  note?: string
}

// ───────── 운동 기록 ─────────
export interface SetLog {
  weight?: number
  reps?: number
  seconds?: number
  rpe?: number
  side?: 'L' | 'R'
  done: boolean
  /** 체크한 시각 (실제 운동 시간 계산용) */
  doneAt?: number
}

export interface SessionEntry {
  exerciseId: string
  name: string
  prescription: string
  rest?: string
  track: TrackType
  group?: string
  lift?: LiftKey
  skill?: SkillKey
  perSide?: boolean
  isWarmup?: boolean
  optional?: boolean
  sets: SetLog[]
  note?: string
  /** 이번 기록에서 남긴 메모 (예: 왼쪽 어깨 살짝 불편) */
  memo?: string
}

export interface Session extends Syncable {
  date: string
  dayKey: DayKey
  blockId: string
  title: string
  startedAt: number
  finishedAt?: number
  entries: SessionEntry[]
  note?: string
  /** 세션 전체 힘든 정도 (sRPE, 1–10). 훈련 부하 = sRPE × 분 */
  rpe?: number
}

// ───────── 체크 (식단·영양제·블록 완료) ─────────
export interface Check extends Syncable {
  /** id = `${date}|${key}` */
  date: string
  key: string
  done: boolean
}

// ───────── 식단·영양제 ─────────
export type DayType = 'gym' | 'runGym' | 'rest'
export const DAY_TYPE_LABEL: Record<DayType, string> = {
  gym: '헬스하는 날',
  runGym: '러닝 + 헬스',
  rest: '쉬는 날',
}

export interface Targets {
  kcal: string
  protein: string
  water: string
  fiber: string
  sodium: string
}

export interface TimelineItem {
  id: string
  time: string
  title: string
  detail?: string
  kcal?: number
  /** 이 항목에서 먹는 영양제 id */
  supplements?: string[]
  /** 비어 있으면 모든 날 */
  dayTypes?: DayType[]
  /** 이 요일에만 (비어 있으면 모든 요일) */
  days?: DayKey[]
  kind: 'meal' | 'activity' | 'supplement' | 'water'
}

export interface Supplement {
  id: string
  name: string
  dose: string
  reason: string
  evidence: string
  monthlyCost?: number
  shop?: string
  pack?: string
}

export interface NutritionDoc extends Syncable {
  id: 'nutrition'
  dayTypeOf: Record<DayKey, DayType>
  targets: Record<DayType, Targets>
  timeline: TimelineItem[]
  dayNotes: Record<DayKey, string>
  supplements: Supplement[]
  supplementNotes: string[]
  meats: string[]
  prep: { when: string; what: string }[]
  rules: string[]
}

export interface SettingsDoc extends Syncable {
  id: 'settings'
  /** 측정 주가 시작되는 월요일 (YYYY-MM-DD) */
  startDate: string
  deloadEvery: number
  bodyweight: number
  height: number
  weightGainMin: number
  weightGainMax: number
}

export type AnyDoc = RoutineDoc | SkillsDoc | MeasureDoc | NutritionDoc | SettingsDoc
export type DocId = AnyDoc['id']
