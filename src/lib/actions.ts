import { db, newId, remove, save, toggleCheck } from './db'
import type { WeekInfo } from './calc'
import type { BodyLog, PlanBlock, PlanDay, Session, SessionEntry, SetLog, SkillLog, SkillsDoc } from './types'

/** 이번 주 상황(디로드·1–4주차)에 맞춘 기본 세트 수 */
export function plannedSets(ex: PlanBlock['exercises'][number], wi?: WeekInfo): number {
  let n = ex.sets ?? 3
  if (ex.track === 'check') return 1
  if (wi && wi.week >= 1 && wi.week <= 4) {
    if (ex.skill === 'frontlever') n = Math.min(n, 4)
    if (ex.skill === 'oap') n = Math.min(n, 2)
  }
  if (wi?.isDeload) n = Math.max(1, Math.ceil(n / 2))
  return n
}

export function buildEntries(block: PlanBlock, wi?: WeekInfo): SessionEntry[] {
  return block.exercises.map((ex) => {
    const n = ex.optional ? 0 : plannedSets(ex, wi)
    const sets: SetLog[] = []
    for (let i = 0; i < n; i++) {
      if (ex.perSide) {
        sets.push({ side: 'L', done: false }, { side: 'R', done: false })
      } else {
        sets.push({ done: false })
      }
    }
    return {
      exerciseId: ex.id,
      name: ex.name,
      prescription: ex.prescription,
      rest: ex.rest,
      track: ex.track,
      group: ex.group,
      lift: ex.lift,
      skill: ex.skill,
      perSide: ex.perSide,
      isWarmup: ex.isWarmup,
      optional: ex.optional,
      note: ex.note,
      sets,
    }
  })
}

export async function createSession(date: string, day: PlanDay, block: PlanBlock, wi?: WeekInfo): Promise<Session> {
  const s: Session = {
    id: newId(),
    updatedAt: 0,
    date,
    dayKey: day.key,
    blockId: block.id,
    title: block.title,
    startedAt: Date.now(),
    entries: buildEntries(block, wi),
  }
  return save('sessions', s)
}

/** 같은 운동의 가장 최근 기록 (지금 세션보다 앞선 것) */
export function previousEntry(all: Session[], exerciseId: string, current: Session): SessionEntry | undefined {
  const prior = all
    .filter((s) => !s.deleted && s.id !== current.id && s.startedAt < current.startedAt)
    .sort((a, b) => b.startedAt - a.startedAt)
  for (const s of prior) {
    const e = s.entries.find((x) => x.exerciseId === exerciseId && x.sets.some((st) => st.done))
    if (e) return e
  }
  return undefined
}

export function setSummary(e: SessionEntry): string {
  const done = e.sets.filter((s) => s.done)
  if (done.length === 0) return ''
  return done
    .map((s) => {
      const side = s.side ? (s.side === 'L' ? '왼 ' : '오 ') : ''
      if (e.track === 'time') return `${side}${s.seconds ?? 0}초`
      if (e.track === 'bodyweight') return `${side}${s.reps ?? 0}회`
      if (e.track === 'check') return '완료'
      const w = s.weight ?? 0
      const prefix = e.track === 'weighted' ? (w > 0 ? `+${w}` : '맨몸') : `${w}`
      return `${side}${prefix}×${s.reps ?? 0}${s.rpe ? ` @${s.rpe}` : ''}`
    })
    .join(', ')
}

/** 세션 끝내기: 완료 시간, 블록 체크, 기술 기록 자동 생성 */
export async function finishSession(session: Session, skills: SkillsDoc): Promise<number> {
  await save('sessions', { ...session, finishedAt: Date.now() })
  await toggleCheck(session.date, `block:${session.blockId}`, true)
  // 다시 저장할 때 같은 기록에서 만든 기술 기록이 중복되지 않게
  const old = await db.skillLogs.filter((l) => l.sessionId === session.id && !l.deleted).toArray()
  for (const l of old) await remove('skillLogs', l.id)
  let made = 0
  for (const e of session.entries) {
    if (!e.skill) continue
    const stageId = skills.current[e.skill]
    if (!stageId) continue
    const stage = skills.skills.find((s) => s.key === e.skill)?.stages.find((st) => st.id === stageId)
    const valueOf = (s: SetLog) => (stage?.unit === 'reps' ? s.reps ?? 0 : s.seconds ?? 0)
    const sides: ('L' | 'R' | undefined)[] = e.perSide ? ['L', 'R'] : [undefined]
    for (const side of sides) {
      const done = e.sets.filter((s) => s.done && (side ? s.side === side : true) && valueOf(s) > 0)
      if (done.length === 0) continue
      const best = Math.max(...done.map(valueOf))
      const target = stage?.target
      const setsAtTarget = target ? done.filter((s) => valueOf(s) >= target).length : done.length
      const log: SkillLog = {
        id: newId(),
        updatedAt: 0,
        date: session.date,
        skill: e.skill,
        stageId,
        side: side ?? 'B',
        value: best,
        sets: target ? setsAtTarget : done.length,
        note: '운동 기록에서 자동 저장',
        sessionId: session.id,
      }
      await save('skillLogs', log)
      made++
    }
  }
  return made
}

export async function saveBody(date: string, patch: Partial<BodyLog>): Promise<void> {
  const cur = await db.bodyLogs.get(date)
  const base: BodyLog = cur && !cur.deleted ? cur : { id: date, date, updatedAt: 0 }
  await save('bodyLogs', { ...base, ...patch, deleted: false })
}
