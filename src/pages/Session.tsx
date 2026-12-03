import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, remove, save, useDoc } from '../lib/db'
import { formatDuration, formatKDate } from '../lib/dates'
import { e1rm, parseRestSeconds, round1, strengthHistory } from '../lib/calc'
import { finishSession, previousEntry, setSummary } from '../lib/actions'
import type { LiftKey, Session, SessionEntry, SetLog, SettingsDoc, SkillsDoc, StrengthEntry, TrackType } from '../lib/types'
import { Badge, Button, Card, Check, Chip, Field, NumInput, Page, Sheet, TextInput, confirmAsk, cx, toast } from '../components/ui'
import { IconPlus, IconTrash } from '../components/Icons'
import { useRestTimer } from '../components/RestTimer'

const TRACK_LABEL: Record<TrackType, string> = {
  weight: '무게 × 횟수',
  weighted: '추가 무게 × 횟수',
  bodyweight: '횟수',
  time: '시간(초)',
  check: '체크',
}

type EntryUpdater = (e: SessionEntry) => SessionEntry

function Elapsed({ from, to }: { from: number; to?: number }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (to) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [to])
  return <span className="tabular-nums">{formatDuration(((to ?? now) - from) / 1000)}</span>
}

/** 같은 쪽의 바로 위 완료 세트 → 지난번 같은 순서 세트 → 바로 위 세트 순서로 참고값 */
function referenceSet(e: SessionEntry, prev: SessionEntry | undefined, i: number): SetLog | undefined {
  const side = e.sets[i]?.side
  const above = i > 0 ? e.sets[i - 1] : undefined
  const sameSideAbove = e.sets.slice(0, i).reverse().find((x) => x.side === side && x.done)
  const order = e.sets.slice(0, i).filter((x) => x.side === side).length
  const fromPrev = prev?.sets.filter((x) => x.done && x.side === side)[order]
  return sameSideAbove ?? fromPrev ?? (above?.done ? above : undefined)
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
  const volume = work
    .filter((e) => e.track === 'weight')
    .reduce((a, e) => a + e.sets.filter((x) => x.done).reduce((b, x) => b + (x.weight ?? 0) * (x.reps ?? 0), 0), 0)
  const reps = work
    .filter((e) => e.track === 'bodyweight')
    .reduce((a, e) => a + e.sets.filter((x) => x.done).reduce((b, x) => b + (x.reps ?? 0), 0), 0)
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
  return { minutes: Math.max(1, Math.round(((s.finishedAt ?? Date.now()) - s.startedAt) / 60000)), sets, exercises, volume, reps, prs, skillLogs }
}

/** 운동하는 동안 화면이 꺼지지 않게 (아이폰 16.4+ 지원) */
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active) return
    type WakeLockSentinelLike = { release: () => Promise<void> }
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<WakeLockSentinelLike> } }
    if (!nav.wakeLock) return
    let lock: WakeLockSentinelLike | null = null
    let alive = true
    const acquire = async () => {
      try {
        const l = await nav.wakeLock!.request('screen')
        if (alive) lock = l
        else void l.release()
      } catch {
        /* 배터리 절약 모드 등에서는 실패할 수 있음 */
      }
    }
    void acquire()
    const onVis = () => {
      if (document.visibilityState === 'visible') void acquire()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', onVis)
      void lock?.release()
    }
  }, [active])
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

  const patchEntry = useCallback(
    (i: number, fn: EntryUpdater) => mutate((s) => ({ ...s, entries: s.entries.map((e, j) => (j === i ? fn(e) : e)) })),
    [mutate],
  )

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

  async function finish() {
    const cur = latest.current ?? s
    dirty.current = false
    const made = await finishSession(cur, skills)
    timer.stop()
    const others = all.filter((x) => x.id !== cur.id && !x.deleted)
    setSummary(buildSummary({ ...cur, finishedAt: cur.finishedAt ?? Date.now() }, others, manual, settings.bodyweight, made))
  }

  return (
    <Page
      title={s.title}
      back
      sub={
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <span>{formatKDate(s.date)}</span>
          <span>·</span>
          <Elapsed from={s.startedAt} to={s.finishedAt} />
          <span className="ml-auto">
            <Badge tone="green">
              {doneSets}/{totalSets} 세트
            </Badge>
          </span>
        </div>
      }
    >
      {s.entries.map((e, i) => (
        <div key={`${e.exerciseId}-${i}`} id={`entry-${i}`} className={cx('scroll-mt-28', e.group && 'border-l-4 border-emerald-400 pl-2 dark:border-emerald-700')}>
        <EntryCard
          isCurrent={i === currentIdx}
          entry={e}
          prev={previousEntry(all, e.exerciseId, s)}
          bodyweight={settings.bodyweight}
          onPatch={(fn) => patchEntry(i, fn)}
          onRemove={() => {
            if (!confirmAsk(`${e.name}을(를) 이 기록에서 뺄까요?`)) return
            mutate((cur) => ({ ...cur, entries: cur.entries.filter((_, j) => j !== i) }))
          }}
          onSetDone={() => {
            const sec = parseRestSeconds(e.rest)
            const nextInGroup = e.group ? s.entries.slice(i + 1).find((x) => x.group === e.group) : undefined
            // 슈퍼세트 앞 운동이면 쉬지 않고 바로 다음 운동으로
            if (nextInGroup && nextInGroup.sets.some((x) => !x.done)) {
              toast(`슈퍼세트 → ${nextInGroup.name}`)
              return
            }
            if (sec) timer.start(sec, e.name)
          }}
        />
        </div>
      ))}

      <Button variant="soft" className="w-full" onClick={() => setAddOpen(true)}>
        <IconPlus size={18} /> 운동 추가
      </Button>

      <Card>
        <Field label="오늘 메모">
          <TextInput value={s.note ?? ''} onChange={(ev) => mutate((cur) => ({ ...cur, note: ev.target.value }))} placeholder="컨디션, 통증, 느낀 점" />
        </Field>
      </Card>

      <div className="flex gap-2">
        <Button
          variant="danger"
          aria-label="기록 삭제"
          onClick={async () => {
            if (!confirmAsk('이 운동 기록을 삭제할까요?')) return
            dirty.current = false
            await remove('sessions', s.id)
            nav('/', { replace: true })
          }}
        >
          <IconTrash size={18} />
        </Button>
        <Button className="flex-1" onClick={finish}>
          {s.finishedAt ? '다시 저장하고 닫기' : '운동 끝내기'}
        </Button>
      </div>

      <Sheet
        open={!!summary}
        onClose={() => nav('/', { replace: true })}
        title="운동 완료 🎉"
        footer={
          <Button className="w-full" onClick={() => nav('/', { replace: true })}>
            확인
          </Button>
        }
      >
        {summary && (
          <>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-white p-3 dark:bg-slate-950">
                <div className="text-2xl font-bold tabular-nums">{summary.minutes}</div>
                <div className="text-[11px] text-slate-500">분</div>
              </div>
              <div className="rounded-2xl bg-white p-3 dark:bg-slate-950">
                <div className="text-2xl font-bold tabular-nums">{summary.sets}</div>
                <div className="text-[11px] text-slate-500">세트 · {summary.exercises}종목</div>
              </div>
              <div className="rounded-2xl bg-white p-3 dark:bg-slate-950">
                {summary.volume > 0 ? (
                  <>
                    <div className="text-2xl font-bold tabular-nums">{summary.volume >= 1000 ? `${(summary.volume / 1000).toFixed(1)}t` : summary.volume}</div>
                    <div className="text-[11px] text-slate-500">볼륨 (kg×회)</div>
                  </>
                ) : (
                  <>
                    <div className="text-2xl font-bold tabular-nums">{summary.reps}</div>
                    <div className="text-[11px] text-slate-500">맨몸 반복</div>
                  </>
                )}
              </div>
            </div>
            {summary.prs.length > 0 && (
              <div className="rounded-2xl bg-amber-50 p-3 dark:bg-amber-950/40">
                <div className="mb-1 text-sm font-bold text-amber-800 dark:text-amber-200">🏆 추정 1RM 최고 기록</div>
                {summary.prs.map((p) => (
                  <div key={p.name} className="flex justify-between text-sm">
                    <span>{p.name}</span>
                    <span className="font-semibold tabular-nums">
                      {p.weighted ? '+' : ''}
                      {round1(p.value)}kg {p.prev > 0 && <span className="text-xs font-normal text-slate-500">(이전 {p.weighted ? '+' : ''}{round1(p.prev)})</span>}
                    </span>
                  </div>
                ))}
              </div>
            )}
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
        }}
      />
    </Page>
  )
}

function EntryCard({
  isCurrent,
  entry: e,
  prev,
  bodyweight,
  onPatch,
  onRemove,
  onSetDone,
}: {
  isCurrent: boolean
  entry: SessionEntry
  prev?: SessionEntry
  bodyweight: number
  onPatch: (fn: EntryUpdater) => void
  onRemove: () => void
  onSetDone: () => void
}) {
  const [open, setOpen] = useState(!e.isWarmup && !(e.optional && e.sets.length === 0))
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
  const best = useMemo(() => {
    if (!e.lift) return 0
    const bw = e.track === 'weighted' ? bodyweight : 0
    return Math.max(0, ...e.sets.filter((x) => x.done && x.reps && x.rpe).map((x) => e1rm((x.weight ?? 0) + bw, x.reps ?? 0, x.rpe) - bw))
  }, [e, bodyweight])

  function setAt(i: number, patch: Partial<SetLog>) {
    onPatch((cur) => ({ ...cur, sets: cur.sets.map((st, j) => (j === i ? { ...st, ...patch } : st)) }))
  }

  function toggleDone(i: number) {
    const wasDone = e.sets[i]?.done
    onPatch((cur) => {
      const st = cur.sets[i]
      if (!st) return cur
      if (st.done) return { ...cur, sets: cur.sets.map((x, j) => (j === i ? { ...x, done: false } : x)) }
      // 빈 칸은 지난번 기록(또는 바로 위 세트)으로 채움
      const ref = referenceSet(cur, prev, i)
      const filled: SetLog = { ...st, done: true }
      if (cur.track === 'weight' || cur.track === 'weighted') {
        if (filled.weight == null && ref?.weight != null) filled.weight = ref.weight
        if (filled.reps == null && ref?.reps != null) filled.reps = ref.reps
      }
      if (cur.track === 'bodyweight' && filled.reps == null && ref?.reps != null) filled.reps = ref.reps
      if (cur.track === 'time' && filled.seconds == null && ref?.seconds != null) filled.seconds = ref.seconds
      return { ...cur, sets: cur.sets.map((x, j) => (j === i ? filled : x)) }
    })
    if (!wasDone) onSetDone()
  }

  const prevText = prev ? setSummary(prev) : ''

  if (e.track === 'check') {
    return (
      <Card className={cx(allDone && 'opacity-60')}>
        <div className="flex items-start gap-3">
          <Check checked={allDone} onChange={() => onPatch((cur) => ({ ...cur, sets: [{ done: !(cur.sets[0]?.done ?? false) }] }))} />
          <div className="min-w-0 flex-1">
            <div className={cx('font-semibold', allDone && 'line-through')}>{e.name}</div>
            <div className="text-sm leading-relaxed text-slate-500">{e.prescription}</div>
          </div>
        </div>
      </Card>
    )
  }

  return (
    <Card className={cx(allDone && 'border-emerald-300 dark:border-emerald-900', e.optional && e.sets.length === 0 && 'border-dashed', isCurrent && 'ring-2 ring-emerald-400 dark:ring-emerald-600')}>
      <button type="button" className="flex w-full items-start gap-2 text-left" onClick={() => setOpen((o) => !o)}>
        {e.group && <span className="mt-0.5 rounded-md bg-emerald-500 px-1.5 text-xs font-bold text-white dark:text-slate-950">{e.group}</span>}
        <div className="min-w-0 flex-1">
          <div className="font-semibold">
            {e.name}
            {e.optional && <span className="ml-1.5 align-middle"><Badge tone="slate">선택</Badge></span>}
          </div>
          <div className="text-sm text-slate-500">
            {e.prescription}
            {e.rest ? ` · 휴식 ${e.rest}` : ''}
          </div>
        </div>
        <Badge tone={allDone ? 'green' : 'slate'}>
          {e.sets.filter((x) => x.done).length}/{e.sets.length}
        </Badge>
      </button>
      {open && (
        <div className="mt-3 space-y-2">
          {e.note && <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">{e.note}</p>}
          {prevText && <p className="text-xs text-slate-400">지난번: {prevText}</p>}
          {e.sets.length > 0 && (
            <div className="grid grid-cols-[28px_1fr_1fr_1fr_36px] items-center gap-1.5 text-center text-[11px] font-semibold text-slate-400">
              <span>세트</span>
              {e.track === 'weight' && (<><span>kg</span><span>횟수</span><span>RPE</span></>)}
              {e.track === 'weighted' && (<><span>+kg</span><span>횟수</span><span>RPE</span></>)}
              {e.track === 'bodyweight' && (<><span className="col-span-2">횟수</span><span>RPE</span></>)}
              {e.track === 'time' && <span className="col-span-3">초</span>}
              <span />
            </div>
          )}
          {e.sets.map((st, i) => {
            const ph = referenceSet(e, prev, i)
            return (
              <div key={i} className={cx('grid grid-cols-[28px_1fr_1fr_1fr_36px] items-center gap-1.5', st.done && 'opacity-60')}>
                <span className="text-center text-sm font-bold text-slate-400">{st.side ? (st.side === 'L' ? '왼' : '오') : i + 1}</span>
                {(e.track === 'weight' || e.track === 'weighted') && (
                  <>
                    <NumInput value={st.weight} onChange={(v) => setAt(i, { weight: v })} placeholder={ph?.weight != null ? String(ph.weight) : e.track === 'weighted' ? '0' : 'kg'} className="px-1 py-2" />
                    <NumInput value={st.reps} onChange={(v) => setAt(i, { reps: v })} placeholder={ph?.reps != null ? String(ph.reps) : '회'} className="px-1 py-2" />
                    <NumInput value={st.rpe} onChange={(v) => setAt(i, { rpe: v })} placeholder="RPE" className="px-1 py-2" />
                  </>
                )}
                {e.track === 'bodyweight' && (
                  <>
                    <NumInput value={st.reps} onChange={(v) => setAt(i, { reps: v })} placeholder={ph?.reps != null ? String(ph.reps) : '회'} className="col-span-2 px-1 py-2" />
                    <NumInput value={st.rpe} onChange={(v) => setAt(i, { rpe: v })} placeholder="RPE" className="px-1 py-2" />
                  </>
                )}
                {e.track === 'time' && (
                  <NumInput value={st.seconds} onChange={(v) => setAt(i, { seconds: v })} placeholder={ph?.seconds != null ? `${ph.seconds}초` : '초'} className="col-span-3 px-1 py-2" />
                )}
                <div className="flex justify-center">
                  <Check checked={st.done} onChange={() => toggleDone(i)} size={30} label={`${e.name} ${st.side ? (st.side === 'L' ? '왼쪽 ' : '오른쪽 ') : ''}${i + 1}세트 완료`} />
                </div>
              </div>
            )
          })}
          <div className="flex items-center gap-2 pt-1">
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
              + 세트
            </Button>
            {e.sets.length > 0 && (
              <Button size="sm" variant="soft" onClick={() => onPatch((cur) => ({ ...cur, sets: cur.sets.slice(0, cur.perSide ? -2 : -1) }))}>
                − 세트
              </Button>
            )}
            {best > 0 && (
              <span className="ml-auto text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                추정 1RM {e.track === 'weighted' ? '+' : ''}
                {round1(best)}kg
              </span>
            )}
            <button type="button" aria-label="운동 빼기" className="ml-auto rounded-lg p-1.5 text-slate-400" onClick={onRemove}>
              <IconTrash size={16} />
            </button>
          </div>
        </div>
      )}
    </Card>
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
