import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, remove, save, useDoc } from '../lib/db'
import { formatDuration, formatKDate } from '../lib/dates'
import { e1rm, parseRestSeconds, round1, strengthHistory, weekInfo } from '../lib/calc'
import { finishSession, previousEntry, setSummary } from '../lib/actions'
import { bestE1rm, holdTarget, isBarbell, suggestNext, warmupSets, type Suggestion } from '../lib/training'
import { sessionDurationMs } from '../lib/stats'
import { getBarWeight } from '../lib/prefs'
import { confetti } from '../lib/confetti'
import { haptic } from '../lib/sound'
import { move } from '../components/Editors'
import { useWakeLock } from '../hooks/useWakeLock'
import type { LiftKey, Session, SessionEntry, SetLog, SettingsDoc, SkillsDoc, StrengthEntry, TrackType } from '../lib/types'
import { Badge, Button, Card, Check, Chip, Field, NumInput, Page, ProgressBar, Sheet, TextArea, TextInput, confirmAsk, cx, toast, undoToast } from '../components/ui'
import { IconDown, IconMore, IconNote, IconPlus, IconSparkle, IconStopwatch, IconSwap, IconTrash, IconTrophy, IconUp } from '../components/Icons'
import { useRestTimer } from '../components/RestTimer'
import { HoldTimer } from '../components/Timers'
import { PlateSheet, PlateSummary } from '../components/Plates'
import { GuideButton, GuideSheet } from '../components/Guide'
import { hasGuide } from '../lib/guide'

const TRACK_LABEL: Record<TrackType, string> = {
  weight: '무게 × 횟수',
  weighted: '추가 무게 × 횟수',
  bodyweight: '횟수',
  time: '시간(초)',
  check: '체크',
}

const RPE_LABEL: Record<number, string> = { 1: '아주 쉬움', 2: '쉬움', 3: '보통', 4: '조금 힘듦', 5: '힘듦', 6: '힘듦+', 7: '아주 힘듦', 8: '아주 힘듦+', 9: '거의 최대', 10: '최대' }

type EntryUpdater = (e: SessionEntry) => SessionEntry

function Elapsed({ session }: { session: Session }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (session.finishedAt) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [session.finishedAt])
  return <span className="tabular-nums">{formatDuration(sessionDurationMs(session, now) / 1000)}</span>
}

/** 같은 쪽 바로 위 세트(입력값) → 지난번 같은 순서 세트 → 바로 위 세트 순서로 참고값 */
function referenceSet(e: SessionEntry, prev: SessionEntry | undefined, i: number): SetLog | undefined {
  const side = e.sets[i]?.side
  const hasVal = (x: SetLog) => x.weight != null || x.reps != null || x.seconds != null
  const sameSideAbove = e.sets
    .slice(0, i)
    .reverse()
    .find((x) => x.side === side && (x.done || hasVal(x)))
  const order = e.sets.slice(0, i).filter((x) => x.side === side).length
  const fromPrev = prev?.sets.filter((x) => x.done && x.side === side)[order]
  const above = i > 0 ? e.sets[i - 1] : undefined
  return sameSideAbove ?? fromPrev ?? (above && hasVal(above) ? above : undefined)
}

function hasValue(x: SetLog) {
  return x.weight != null || x.reps != null || x.seconds != null
}

interface Summary {
  minutes: number
  sets: number
  exercises: number
  volume: number
  reps: number
  prs: { name: string; value: number; prev: number; weighted: boolean }[]
  skillLogs: number
}

function buildSummary(s: Session, others: Session[], manual: StrengthEntry[], bodyweight: number, skillLogs: number): Summary {
  const work = s.entries.filter((e) => !e.isWarmup && e.track !== 'check')
  const sets = work.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0)
  const exercises = work.filter((e) => e.sets.some((x) => x.done)).length
  const volume = work.filter((e) => e.track === 'weight').reduce((a, e) => a + e.sets.filter((x) => x.done).reduce((b, x) => b + (x.weight ?? 0) * (x.reps ?? 0), 0), 0)
  const reps = work.filter((e) => e.track === 'bodyweight').reduce((a, e) => a + e.sets.filter((x) => x.done).reduce((b, x) => b + (x.reps ?? 0), 0), 0)
  const prs: Summary['prs'] = []
  const seen = new Set<LiftKey>()
  for (const e of work) {
    if (!e.lift || seen.has(e.lift)) continue
    seen.add(e.lift)
    const weighted = e.track === 'weighted'
    const bw = weighted ? bodyweight : 0
    const now = Math.max(0, ...e.sets.filter((x) => x.done && x.reps && x.rpe != null).map((x) => e1rm((x.weight ?? 0) + bw, x.reps ?? 0, x.rpe) - bw))
    if (!now) continue
    const hist = strengthHistory(e.lift, manual, others, bodyweight)
    const prev = Math.max(0, ...hist.map((h) => (weighted ? h.added ?? 0 : h.value)))
    if (now > prev + 0.05) prs.push({ name: e.name, value: now, prev, weighted })
  }
  return { minutes: Math.max(1, Math.round(sessionDurationMs(s) / 60000)), sets, exercises, volume, reps, prs, skillLogs }
}

export default function SessionPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const stored = useLiveQuery(() => (id ? db.sessions.get(id) : undefined), [id])
  const all = useLiveQuery(() => db.sessions.toArray(), []) ?? []
  const skills = useDoc<SkillsDoc>('skills')
  const settings = useDoc<SettingsDoc>('settings')
  const timer = useRestTimer()
  const [addOpen, setAddOpen] = useState(false)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [finishAsk, setFinishAsk] = useState<number | null>(null)
  const [sessionRpe, setSessionRpe] = useState<number | undefined>()
  const manual = useLiveQuery(() => db.strength.toArray(), []) ?? []

  // 화면에서 바로 반영되는 작업용 사본. 저장은 뒤에서 (빠르게 눌러도 값이 지워지지 않게)
  const [draft, setDraft] = useState<Session | null>(null)
  const dirty = useRef(false)
  const latest = useRef<Session | null>(null)
  latest.current = draft

  useEffect(() => {
    if (stored && !stored.deleted && (!draft || draft.id !== stored.id)) setDraft(stored)
  }, [stored, draft])

  useEffect(() => {
    if (!draft || !dirty.current) return
    const t = setTimeout(() => {
      dirty.current = false
      void save('sessions', draft)
    }, 300)
    return () => clearTimeout(t)
  }, [draft])

  useEffect(
    () => () => {
      if (dirty.current && latest.current) void save('sessions', latest.current)
    },
    [],
  )

  const mutate = useCallback((fn: (s: Session) => Session) => {
    dirty.current = true
    setDraft((prev) => (prev ? fn(prev) : prev))
  }, [])

  const patchEntry = useCallback((i: number, fn: EntryUpdater) => mutate((s) => ({ ...s, entries: s.entries.map((e, j) => (j === i ? fn(e) : e)) })), [mutate])

  useWakeLock(!!draft && !draft.finishedAt)

  // 지금 할 운동: 아직 안 끝난 첫 운동
  const currentIdx = draft ? draft.entries.findIndex((e) => e.track !== 'check' && e.sets.length > 0 && e.sets.some((x) => !x.done)) : -1
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    if (currentIdx < 0) return
    const el = document.getElementById(`entry-${currentIdx}`)
    if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350)
  }, [currentIdx])

  const wi = useMemo(() => (draft ? weekInfo(draft.date, settings.startDate, settings.deloadEvery) : undefined), [draft, settings.startDate, settings.deloadEvery])

  if (stored === undefined || (stored && !stored.deleted && !draft)) {
    return (
      <Page title="기록" back>
        <p className="text-sm text-slate-400">불러오는 중…</p>
      </Page>
    )
  }
  if (!stored || stored.deleted || !draft) {
    return (
      <Page title="기록" back>
        <p className="text-sm text-slate-500">기록을 찾을 수 없어요.</p>
      </Page>
    )
  }
  const s = draft
  const work = s.entries.filter((e) => !e.isWarmup && e.track !== 'check')
  const doneSets = work.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0)
  const totalSets = work.reduce((a, e) => a + e.sets.length, 0)

  async function doFinish(markFilled: boolean) {
    setFinishAsk(null)
    let cur = latest.current ?? s
    if (markFilled) {
      const now = Date.now()
      cur = { ...cur, entries: cur.entries.map((e) => ({ ...e, sets: e.sets.map((x) => (!x.done && hasValue(x) ? { ...x, done: true, doneAt: now } : x)) })) }
      setDraft(cur)
    }
    dirty.current = false
    const made = await finishSession(cur, skills)
    timer.stop()
    const others = all.filter((x) => x.id !== cur.id && !x.deleted)
    const sum = buildSummary({ ...cur, finishedAt: cur.finishedAt ?? Date.now() }, others, manual, settings.bodyweight, made)
    setSessionRpe(cur.rpe)
    setSummary(sum)
    if (sum.prs.length) setTimeout(() => confetti(), 250)
    haptic('strong')
  }

  function finish() {
    const cur = latest.current ?? s
    const pending = cur.entries.reduce((a, e) => a + (e.track === 'check' ? 0 : e.sets.filter((x) => !x.done && hasValue(x)).length), 0)
    if (pending > 0) setFinishAsk(pending)
    else void doFinish(false)
  }

  async function saveRpe(v: number) {
    setSessionRpe(v)
    const cur = await db.sessions.get(s.id)
    if (cur) await save('sessions', { ...cur, rpe: v })
  }

  function nextLabel(i: number, after: SessionEntry): string {
    const short = (n: string) => n.replace(/\s*\(.*?\)\s*/g, ' ').trim()
    const nextOpen = after.sets.findIndex((x) => !x.done)
    if (nextOpen >= 0) return `다음 ${short(after.name)} ${nextOpen + 1}세트`
    const nxt = s.entries.slice(i + 1).find((x) => x.track !== 'check' && x.sets.some((y) => !y.done))
    return nxt ? `다음 ${short(nxt.name)}` : '마지막 세트 끝!'
  }

  return (
    <Page
      title={s.title}
      back
      sub={
        <div>
          <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-500">
            <span>{formatKDate(s.date)}</span>
            {wi && !wi.beforeStart && <span>· {wi.label}</span>}
            <span className="ml-auto flex items-center gap-1 tabular-nums">
              <IconStopwatch size={14} /> <Elapsed session={s} />
            </span>
            <Badge tone={doneSets === totalSets && totalSets > 0 ? 'green' : 'slate'}>
              {doneSets}/{totalSets} 세트
            </Badge>
          </div>
          <ProgressBar pct={totalSets ? doneSets / totalSets : 0} className="mt-2 h-1.5" color="bg-gradient-to-r from-emerald-400 to-teal-400" />
        </div>
      }
    >
      {wi?.isDeload && <div className="rounded-[18px] bg-amber-500/10 px-4 py-3 text-[13px] font-semibold text-amber-800 dark:text-amber-200">🔋 디로드 주: 세트 절반, 강도(무게)는 유지</div>}
      {wi?.isAdaptation && <div className="rounded-[18px] bg-emerald-500/10 px-4 py-3 text-[13px] font-semibold text-emerald-800 dark:text-emerald-200">🧭 적응 기간: 모든 운동 RIR 2 (2회 더 할 수 있을 때 멈추기)</div>}

      {s.entries.map((e, i) => {
        const prev = previousEntry(all, e.exerciseId, s)
        return (
          <div key={`${e.exerciseId}-${i}`} id={`entry-${i}`} className={cx('scroll-mt-32', e.group && 'relative pl-3')}>
            {e.group && <span className="absolute inset-y-2 left-0 w-1 rounded-full bg-gradient-to-b from-emerald-400 to-teal-500" aria-hidden="true" />}
            <EntryCard
              isCurrent={i === currentIdx}
              entry={e}
              prev={prev}
              suggestion={e.sets.every((x) => x.done) && e.sets.length > 0 ? null : suggestNext(e, prev, wi)}
              bodyweight={settings.bodyweight}
              skills={skills}
              canUp={i > 0}
              canDown={i < s.entries.length - 1}
              onPatch={(fn) => patchEntry(i, fn)}
              onMove={(d) => mutate((cur) => ({ ...cur, entries: move(cur.entries, i, d) }))}
              onRemove={() => {
                const removed = e
                mutate((cur) => ({ ...cur, entries: cur.entries.filter((_, j) => j !== i) }))
                undoToast(`${removed.name} 뺐어요`, () => mutate((cur) => ({ ...cur, entries: [...cur.entries.slice(0, i), removed, ...cur.entries.slice(i)] })))
              }}
              onSetDone={(after) => {
                const sec = parseRestSeconds(e.rest)
                const nextInGroup = e.group ? s.entries.slice(i + 1).find((x) => x.group === e.group) : undefined
                // 슈퍼세트 앞 운동이면 쉬지 않고 바로 다음 운동으로
                if (nextInGroup && nextInGroup.sets.some((x) => !x.done)) {
                  toast(`슈퍼세트 → ${nextInGroup.name}`)
                  return
                }
                if (sec) timer.start(sec, nextLabel(i, after))
              }}
            />
          </div>
        )
      })}

      <Button variant="soft" className="w-full" onClick={() => setAddOpen(true)}>
        <IconPlus size={18} /> 운동 추가
      </Button>

      <Card>
        <Field label="오늘 메모">
          <TextInput value={s.note ?? ''} onChange={(ev) => mutate((cur) => ({ ...cur, note: ev.target.value }))} placeholder="컨디션, 통증, 느낀 점" />
        </Field>
      </Card>

      <div className="flex gap-2 pt-1">
        <Button
          variant="danger"
          size="lg"
          aria-label="기록 삭제"
          onClick={async () => {
            if (!confirmAsk('이 운동 기록을 통째로 삭제할까요?')) return
            dirty.current = false
            timer.stop()
            await remove('sessions', s.id)
            nav('/', { replace: true })
          }}
        >
          <IconTrash size={18} />
        </Button>
        <Button size="lg" className="flex-1" onClick={finish}>
          {s.finishedAt ? '다시 저장하고 닫기' : '운동 끝내기'}
        </Button>
      </div>

      <Sheet open={finishAsk != null} onClose={() => setFinishAsk(null)} title="체크 안 한 세트가 있어요">
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">값은 입력했지만 체크하지 않은 세트가 {finishAsk}개 있어요. 한 세트로 칠까요?</p>
        <Button size="lg" className="w-full" onClick={() => doFinish(true)}>
          완료로 표시하고 끝내기
        </Button>
        <Button size="lg" variant="soft" className="w-full" onClick={() => doFinish(false)}>
          빼고 끝내기
        </Button>
        <Button variant="ghost" className="w-full" onClick={() => setFinishAsk(null)}>
          계속 운동하기
        </Button>
      </Sheet>

      <Sheet
        open={!!summary}
        onClose={() => nav('/', { replace: true })}
        title={summary?.prs.length ? '최고 기록 달성! 🏆' : '운동 완료 🎉'}
        footer={
          <Button size="lg" className="w-full" onClick={() => nav('/', { replace: true })}>
            확인
          </Button>
        }
      >
        {summary && (
          <>
            <div className="grid grid-cols-3 gap-2 text-center">
              <SumTile value={summary.minutes} label="분" />
              <SumTile value={summary.sets} label={`세트 · ${summary.exercises}종목`} />
              {summary.volume > 0 ? <SumTile value={summary.volume >= 1000 ? `${(summary.volume / 1000).toFixed(1)}t` : summary.volume} label="볼륨 (kg×회)" /> : <SumTile value={summary.reps} label="맨몸 반복" />}
            </div>
            {summary.prs.length > 0 && (
              <div className="rounded-[20px] bg-gradient-to-br from-amber-400/20 to-orange-500/10 p-4 ring-1 ring-amber-400/30">
                <div className="mb-2 flex items-center gap-1.5 text-sm font-extrabold text-amber-800 dark:text-amber-200">
                  <IconTrophy size={18} /> 추정 1RM 최고 기록
                </div>
                {summary.prs.map((p) => (
                  <div key={p.name} className="flex justify-between py-0.5 text-sm">
                    <span>{p.name}</span>
                    <span className="font-extrabold tabular-nums">
                      {p.weighted ? '+' : ''}
                      {round1(p.value)}kg{' '}
                      {p.prev > 0 && (
                        <span className="text-xs font-normal text-slate-500">
                          (이전 {p.weighted ? '+' : ''}
                          {round1(p.prev)})
                        </span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div>
              <div className="mb-1.5 text-sm font-bold">오늘 운동, 전체적으로 얼마나 힘들었나요?</div>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={sessionRpe === n}
                    onClick={() => saveRpe(n)}
                    className={cx(
                      'rounded-xl py-2 text-sm font-extrabold tabular-nums transition active:scale-95',
                      sessionRpe === n ? 'bg-emerald-500 text-white' : n >= 9 ? 'bg-rose-500/10 text-rose-600 dark:text-rose-300' : n >= 7 ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300' : 'bg-surface text-slate-600 ring-1 ring-black/5 dark:text-slate-300 dark:ring-white/10',
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-center text-xs text-slate-500">
                {sessionRpe ? `${RPE_LABEL[sessionRpe]} · 훈련 부하 ${sessionRpe * summary.minutes} (RPE × 분)` : '운동 30분 뒤쯤의 느낌으로 (세션 RPE). 기록·통계의 주간 부하에 쓰여요'}
              </p>
            </div>
            {summary.skillLogs > 0 && <p className="text-center text-sm text-slate-500">기술 기록 {summary.skillLogs}개를 자동으로 저장했어요</p>}
          </>
        )}
      </Sheet>

      <AddExerciseSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onAdd={(name, track) => {
          const entry: SessionEntry = {
            exerciseId: `custom-${name}`,
            name,
            prescription: '직접 추가',
            track,
            sets: track === 'check' ? [{ done: false }] : [{ done: false }, { done: false }, { done: false }],
          }
          mutate((cur) => ({ ...cur, entries: [...cur.entries, entry] }))
          setAddOpen(false)
          toast(`${name} 추가`)
        }}
      />
    </Page>
  )
}

function SumTile({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div className="rounded-[18px] bg-surface p-3 ring-1 ring-black/[0.04] dark:ring-white/[0.06]">
      <div className="text-[26px] font-black tabular-nums leading-tight">{value}</div>
      <div className="text-[11px] font-semibold text-slate-500">{label}</div>
    </div>
  )
}

function EntryCard({
  isCurrent,
  entry: e,
  prev,
  suggestion,
  bodyweight,
  skills,
  canUp,
  canDown,
  onPatch,
  onMove,
  onRemove,
  onSetDone,
}: {
  isCurrent: boolean
  entry: SessionEntry
  prev?: SessionEntry
  suggestion: Suggestion | null
  bodyweight: number
  skills: SkillsDoc
  canUp: boolean
  canDown: boolean
  onPatch: (fn: EntryUpdater) => void
  onMove: (d: -1 | 1) => void
  onRemove: () => void
  onSetDone: (after: SessionEntry) => void
}) {
  const [open, setOpen] = useState(!e.isWarmup && !(e.optional && e.sets.length === 0))
  const [menu, setMenu] = useState(false)
  const [plates, setPlates] = useState<number | null>(null)
  const [hold, setHold] = useState<number | null>(null)
  const [showWarm, setShowWarm] = useState(false)
  const [guide, setGuide] = useState(false)
  // 이름이 바뀔 때만 다시 찾음 (세트 입력마다 찾지 않게)
  const canGuide = useMemo(() => hasGuide({ name: e.name, prescription: e.prescription, isWarmup: e.isWarmup }), [e.name, e.prescription, e.isWarmup])
  const allDone = e.sets.length > 0 && e.sets.every((x) => x.done)
  // 다 끝낸 운동은 접고, 지금 할 운동은 펼침
  const prevDone = useRef(allDone)
  useEffect(() => {
    if (allDone && !prevDone.current) setOpen(false)
    prevDone.current = allDone
  }, [allDone])
  useEffect(() => {
    if (isCurrent) setOpen(true)
  }, [isCurrent])
  const best = useMemo(() => (e.lift ? bestE1rm(e, bodyweight) : 0), [e, bodyweight])
  const barbell = isBarbell(e)

  function setAt(i: number, patch: Partial<SetLog>) {
    onPatch((cur) => ({ ...cur, sets: cur.sets.map((st, j) => (j === i ? { ...st, ...patch } : st)) }))
  }

  /** 체크: 빈 칸은 위 세트(또는 지난번 기록)로 채움 */
  function complete(i: number, extra?: Partial<SetLog>) {
    const apply = (cur: SessionEntry): SessionEntry => {
      const st = cur.sets[i]
      if (!st) return cur
      const ref = referenceSet(cur, prev, i)
      const filled: SetLog = { ...st, ...extra, done: true, doneAt: Date.now() }
      if (cur.track === 'weight' || cur.track === 'weighted') {
        if (filled.weight == null && ref?.weight != null) filled.weight = ref.weight
        if (filled.reps == null && ref?.reps != null) filled.reps = ref.reps
      }
      if (cur.track === 'bodyweight' && filled.reps == null && ref?.reps != null) filled.reps = ref.reps
      if (cur.track === 'time' && filled.seconds == null && ref?.seconds != null) filled.seconds = ref.seconds
      return { ...cur, sets: cur.sets.map((x, j) => (j === i ? filled : x)) }
    }
    onPatch(apply)
    // 휴식 타이머 안내용 (화면 상태와 같은 계산)
    onSetDone(apply(e))
  }

  function toggleDone(i: number) {
    if (e.sets[i]?.done) {
      onPatch((cur) => ({ ...cur, sets: cur.sets.map((x, j) => (j === i ? { ...x, done: false, doneAt: undefined } : x)) }))
      return
    }
    complete(i)
  }

  function applySuggestion() {
    if (!suggestion) return
    onPatch((cur) => ({
      ...cur,
      sets: cur.sets.map((x) =>
        x.done
          ? x
          : {
              ...x,
              weight: x.weight ?? (cur.track === 'bodyweight' ? undefined : suggestion.weight),
              reps: x.reps ?? suggestion.reps,
            },
      ),
    }))
    haptic()
    toast('추천값을 남은 세트에 넣었어요')
  }

  const prevText = prev ? setSummary(prev) : ''
  const nextOpenIdx = e.sets.findIndex((x) => !x.done)
  const plateWeight = barbell ? (e.sets[nextOpenIdx]?.weight ?? suggestion?.weight ?? [...e.sets].reverse().find((x) => x.weight != null)?.weight ?? prev?.sets.find((x) => x.weight != null)?.weight) : undefined
  const warmWork = barbell && e.lift ? (e.sets.find((x) => x.weight != null)?.weight ?? suggestion?.weight) : undefined
  const warm = warmWork ? warmupSets(warmWork, getBarWeight()) : []
  const canApply = !!suggestion && (suggestion.weight != null || suggestion.reps != null) && e.sets.some((x) => !x.done && (x.weight == null || x.reps == null))
  const target = e.track === 'time' ? holdTarget(e, skills) : undefined

  if (e.track === 'check') {
    return (
      <Card className={cx(allDone && 'opacity-60')}>
        <div className="flex items-start gap-3">
          <Check checked={allDone} onChange={() => onPatch((cur) => ({ ...cur, sets: [{ done: !(cur.sets[0]?.done ?? false), doneAt: Date.now() }] }))} label={`${e.name} 완료`} />
          <div className="min-w-0 flex-1">
            <div className={cx('font-bold', allDone && 'line-through')}>{e.name}</div>
            <div className="text-sm leading-relaxed text-slate-500">{e.prescription}</div>
          </div>
          {canGuide && <GuideButton onClick={() => setGuide(true)} className="-mr-1.5 -mt-1 h-9 w-9" />}
        </div>
        {guide && <GuideSheet ex={e} onClose={() => setGuide(false)} />}
      </Card>
    )
  }

  return (
    <Card className={cx('transition', e.optional && e.sets.length === 0 && 'opacity-80', isCurrent && 'ring-2 ring-emerald-400/80')}>
      <div className="flex items-start gap-2">
        <button type="button" className="flex min-w-0 flex-1 items-start gap-2 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {e.group && <span className="mt-0.5 rounded-lg bg-gradient-to-b from-emerald-400 to-emerald-600 px-1.5 py-0.5 text-[11px] font-black text-white">{e.group}</span>}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 text-[16px] font-bold leading-snug">
              <span>{e.name}</span>
              {e.optional && <Badge tone="slate">선택</Badge>}
              {allDone && <Badge tone="green">완료</Badge>}
            </div>
            <div className="text-[13px] text-slate-500">
              {e.prescription}
              {e.rest ? ` · 휴식 ${e.rest}` : ''}
            </div>
          </div>
        </button>
        {canGuide && <GuideButton onClick={() => setGuide(true)} className="-mt-1 h-9 w-9" />}
        <span className={cx('mt-0.5 rounded-full px-2 py-0.5 text-xs font-extrabold tabular-nums', allDone ? 'bg-emerald-500 text-white' : 'bg-slate-900/[0.06] text-slate-600 dark:bg-white/[0.08] dark:text-slate-300')}>
          {e.sets.filter((x) => x.done).length}/{e.sets.length}
        </span>
        <button type="button" aria-label={`${e.name} 메뉴`} className="-mr-1.5 -mt-1 flex h-9 w-9 items-center justify-center rounded-full text-slate-400 active:bg-black/5 dark:active:bg-white/10" onClick={() => setMenu(true)}>
          <IconMore size={20} />
        </button>
      </div>

      {open && (
        <div className="mt-3 space-y-2.5">
          {e.note && <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-800 dark:text-amber-200">{e.note}</p>}
          {e.memo && (
            <button type="button" onClick={() => setMenu(true)} className="flex w-full items-start gap-1.5 rounded-xl bg-surface-2 px-3 py-2 text-left text-xs text-slate-600 dark:text-slate-300">
              <IconNote size={14} className="mt-px shrink-0 text-slate-400" /> {e.memo}
            </button>
          )}
          {prevText && (
            <p className="text-xs text-slate-500">
              <span className="font-semibold text-slate-400">지난번</span> {prevText}
            </p>
          )}
          {suggestion && !allDone && (
            <div className="flex items-center gap-2 rounded-2xl bg-emerald-500/[0.08] px-3 py-2 ring-1 ring-emerald-500/15">
              <IconSparkle size={16} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div className="min-w-0 flex-1 text-xs leading-relaxed text-emerald-900 dark:text-emerald-100">
                {suggestion.weight != null && e.track !== 'bodyweight' && (
                  <b className="mr-1 text-[13px]">
                    {e.track === 'weighted' ? (suggestion.weight > 0 ? `+${suggestion.weight}` : '맨몸') : suggestion.weight}kg{suggestion.reps ? ` × ${suggestion.reps}` : ''}
                  </b>
                )}
                {suggestion.text}
              </div>
              {canApply && (
                <button type="button" onClick={applySuggestion} className="shrink-0 rounded-xl bg-emerald-500 px-2.5 py-1.5 text-xs font-extrabold text-white active:scale-95">
                  적용
                </button>
              )}
            </div>
          )}
          {barbell && plateWeight ? (
            <button type="button" onClick={() => setPlates(plateWeight)} className="w-full rounded-2xl bg-surface-2 px-3 py-2 text-left active:scale-[0.99]">
              <PlateSummary total={plateWeight} />
            </button>
          ) : null}
          {warm.length > 0 && !e.sets.some((x) => x.done) && (
            <div>
              <button type="button" className="text-xs font-bold text-emerald-600 dark:text-emerald-400" onClick={() => setShowWarm((v) => !v)}>
                {showWarm ? '워밍업 접기' : `워밍업 램프 보기 (${warm.length}세트)`}
              </button>
              {showWarm && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {warm.map((w, k) => (
                    <span key={k} className="rounded-lg bg-surface-2 px-2 py-1 text-xs font-semibold tabular-nums">
                      {w.weight}×{w.reps}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {e.sets.length > 0 && (
            <div className={cx('grid items-center gap-1.5 px-0.5 text-center text-[11px] font-bold text-slate-400', e.track === 'time' ? 'grid-cols-[30px_1fr_52px_40px]' : 'grid-cols-[30px_1fr_1fr_1fr_40px]')}>
              <span>세트</span>
              {e.track === 'weight' && (
                <>
                  <span>kg</span>
                  <span>횟수</span>
                  <span>RPE</span>
                </>
              )}
              {e.track === 'weighted' && (
                <>
                  <span>+kg</span>
                  <span>횟수</span>
                  <span>RPE</span>
                </>
              )}
              {e.track === 'bodyweight' && (
                <>
                  <span className="col-span-2">횟수</span>
                  <span>RPE</span>
                </>
              )}
              {e.track === 'time' && (
                <>
                  <span>초{target ? ` (목표 ${target})` : ''}</span>
                  <span>타이머</span>
                </>
              )}
              <span />
            </div>
          )}
          {e.sets.map((st, i) => {
            const ph = referenceSet(e, prev, i)
            const label = `${e.name} ${st.side ? (st.side === 'L' ? '왼쪽 ' : '오른쪽 ') : ''}${i + 1}세트`
            return (
              <div
                key={i}
                className={cx(
                  'grid items-center gap-1.5 rounded-2xl p-0.5 transition-colors',
                  e.track === 'time' ? 'grid-cols-[30px_1fr_52px_40px]' : 'grid-cols-[30px_1fr_1fr_1fr_40px]',
                  st.done && 'bg-emerald-500/[0.08]',
                  i === nextOpenIdx && isCurrent && !st.done && 'bg-slate-900/[0.03] dark:bg-white/[0.03]',
                )}
              >
                <span className={cx('text-center text-sm font-extrabold', st.done ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400')}>{st.side ? (st.side === 'L' ? '왼' : '오') : i + 1}</span>
                {(e.track === 'weight' || e.track === 'weighted') && (
                  <>
                    <NumInput value={st.weight} onChange={(v) => setAt(i, { weight: v })} placeholder={ph?.weight != null ? String(ph.weight) : e.track === 'weighted' ? '0' : 'kg'} className="px-1 py-2.5" label={`${label} 무게`} />
                    <NumInput value={st.reps} onChange={(v) => setAt(i, { reps: v })} placeholder={ph?.reps != null ? String(ph.reps) : '회'} className="px-1 py-2.5" label={`${label} 횟수`} integer />
                    <NumInput value={st.rpe} onChange={(v) => setAt(i, { rpe: v })} placeholder="RPE" className="px-1 py-2.5" label={`${label} RPE`} />
                  </>
                )}
                {e.track === 'bodyweight' && (
                  <>
                    <NumInput value={st.reps} onChange={(v) => setAt(i, { reps: v })} placeholder={ph?.reps != null ? String(ph.reps) : '회'} className="col-span-2 px-1 py-2.5" label={`${label} 횟수`} integer />
                    <NumInput value={st.rpe} onChange={(v) => setAt(i, { rpe: v })} placeholder="RPE" className="px-1 py-2.5" label={`${label} RPE`} />
                  </>
                )}
                {e.track === 'time' && (
                  <>
                    <NumInput value={st.seconds} onChange={(v) => setAt(i, { seconds: v })} placeholder={ph?.seconds != null ? `${ph.seconds}초` : '초'} className="px-1 py-2.5" label={`${label} 시간`} integer />
                    <button type="button" aria-label={`${label} 타이머`} onClick={() => setHold(i)} className="flex h-11 items-center justify-center rounded-xl bg-violet-500/12 text-violet-600 active:scale-95 dark:text-violet-300">
                      <IconStopwatch size={20} />
                    </button>
                  </>
                )}
                <div className="flex justify-center">
                  <Check checked={st.done} onChange={() => toggleDone(i)} size={32} label={`${label} 완료`} />
                </div>
              </div>
            )
          })}
          <div className="flex items-center gap-2 pt-0.5">
            <Button
              size="sm"
              variant="soft"
              onClick={() =>
                onPatch((cur) => {
                  const last = cur.sets[cur.sets.length - 1]
                  const add: SetLog[] = cur.perSide ? [{ side: 'L', done: false }, { side: 'R', done: false }] : [{ done: false, side: last?.side }]
                  return { ...cur, sets: [...cur.sets, ...add] }
                })
              }
            >
              <IconPlus size={15} /> 세트
            </Button>
            {e.sets.length > 0 && !e.sets[e.sets.length - 1].done && (
              <Button size="sm" variant="soft" onClick={() => onPatch((cur) => ({ ...cur, sets: cur.sets.slice(0, cur.perSide ? -2 : -1) }))}>
                − 세트
              </Button>
            )}
            {best > 0 && (
              <span className="ml-auto text-xs font-bold text-emerald-600 dark:text-emerald-400">
                추정 1RM {e.track === 'weighted' ? '+' : ''}
                {round1(best)}kg
              </span>
            )}
          </div>
        </div>
      )}

      <EntryMenu
        open={menu}
        onClose={() => setMenu(false)}
        entry={e}
        barbell={barbell}
        canUp={canUp}
        canDown={canDown}
        onPatch={onPatch}
        onMove={onMove}
        onRemove={onRemove}
        onPlates={() => {
          setMenu(false)
          setPlates(plateWeight ?? 60)
        }}
      />
      {plates != null && <PlateSheet open onClose={() => setPlates(null)} initial={plates} />}
      {guide && <GuideSheet ex={e} onClose={() => setGuide(false)} />}
      {hold != null && (
        <HoldTimer
          open
          title={e.name}
          subtitle={`${e.sets[hold]?.side ? (e.sets[hold]?.side === 'L' ? '왼쪽 · ' : '오른쪽 · ') : ''}${hold + 1}세트 · ${e.prescription}`}
          target={target}
          onClose={() => setHold(null)}
          onDone={(sec) => {
            const i = hold
            setHold(null)
            complete(i, { seconds: sec })
          }}
        />
      )}
    </Card>
  )
}

function EntryMenu({
  open,
  onClose,
  entry: e,
  barbell,
  canUp,
  canDown,
  onPatch,
  onMove,
  onRemove,
  onPlates,
}: {
  open: boolean
  onClose: () => void
  entry: SessionEntry
  barbell: boolean
  canUp: boolean
  canDown: boolean
  onPatch: (fn: EntryUpdater) => void
  onMove: (d: -1 | 1) => void
  onRemove: () => void
  onPlates: () => void
}) {
  const [memo, setMemo] = useState(e.memo ?? '')
  const [name, setName] = useState(e.name)
  useEffect(() => {
    if (open) {
      setMemo(e.memo ?? '')
      setName(e.name)
    }
  }, [open, e.memo, e.name])
  function close() {
    const patch: Partial<SessionEntry> = {}
    if ((memo.trim() || undefined) !== e.memo) patch.memo = memo.trim() || undefined
    if (name.trim() && name.trim() !== e.name) patch.name = name.trim()
    if (Object.keys(patch).length) onPatch((cur) => ({ ...cur, ...patch }))
    onClose()
  }
  return (
    <Sheet open={open} onClose={close} title={e.name}>
      <Field label="이 운동 메모" hint="예: 왼쪽 어깨 살짝 불편, 그립 넓게. 기록과 함께 남아요">
        <TextArea value={memo} onChange={setMemo} rows={2} placeholder="메모" />
      </Field>
      <Field label="종목 바꾸기 (기구가 없을 때)" hint="이름만 바뀌고 기록은 같은 운동으로 이어져요">
        <TextInput value={name} onChange={(ev) => setName(ev.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="soft"
          disabled={!canUp}
          onClick={() => {
            onMove(-1)
            close()
          }}
        >
          <IconUp size={17} /> 위로
        </Button>
        <Button
          variant="soft"
          disabled={!canDown}
          onClick={() => {
            onMove(1)
            close()
          }}
        >
          <IconDown size={17} /> 아래로
        </Button>
      </div>
      {barbell && (
        <Button variant="soft" className="w-full" onClick={onPlates}>
          <IconSwap size={17} /> 원판 · 워밍업 계산
        </Button>
      )}
      <Button
        variant="danger"
        className="w-full"
        onClick={() => {
          onClose()
          onRemove()
        }}
      >
        <IconTrash size={17} /> 이 기록에서 빼기
      </Button>
      <Button className="w-full" onClick={close}>
        완료
      </Button>
    </Sheet>
  )
}

function AddExerciseSheet({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (name: string, track: TrackType) => void }) {
  const [name, setName] = useState('')
  const [track, setTrack] = useState<TrackType>('weight')
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="운동 추가"
      footer={
        <Button
          size="lg"
          className="w-full"
          disabled={!name.trim()}
          onClick={() => {
            onAdd(name.trim(), track)
            setName('')
          }}
        >
          추가
        </Button>
      }
    >
      <Field label="이름">
        <TextInput value={name} onChange={(ev) => setName(ev.target.value)} placeholder="예: 덤벨 슈러그" />
      </Field>
      <Field label="기록 방식">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(TRACK_LABEL) as TrackType[]).map((t) => (
            <Chip key={t} active={track === t} onClick={() => setTrack(t)}>
              {TRACK_LABEL[t]}
            </Chip>
          ))}
        </div>
      </Field>
    </Sheet>
  )
}
