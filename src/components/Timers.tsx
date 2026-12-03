import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { beep, haptic, tick, unlockAudio } from '../lib/sound'
import { formatDuration } from '../lib/dates'
import { useWakeLock } from '../hooks/useWakeLock'
import { Button, Chip, ProgressRing, Stepper, cx } from './ui'
import { IconPause, IconPlay, IconRefresh, IconX } from './Icons'

function useFrame(active: boolean): number {
  const [now, setNow] = useState(() => performance.now())
  useEffect(() => {
    if (!active) return
    let id = 0
    const loop = () => {
      setNow(performance.now())
      id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
  }, [active])
  return now
}

// ───────────────── 홀드 타이머 (프론트레버·플란체·L-sit 등) ─────────────────
type HoldPhase = 'ready' | 'count' | 'run' | 'done'

export function HoldTimer({ open, onClose, onDone, target, title, subtitle }: { open: boolean; onClose: () => void; onDone?: (sec: number) => void; target?: number; title: string; subtitle?: string }) {
  const [phase, setPhase] = useState<HoldPhase>('ready')
  const [countdown, setCountdown] = useState(() => localStorage.getItem('hold-countdown') !== '0')
  const [startAt, setStartAt] = useState(0)
  const [result, setResult] = useState(0)
  const [count, setCount] = useState(3)
  const hitTarget = useRef(false)
  const now = useFrame(open && phase === 'run')
  useWakeLock(open)

  useEffect(() => {
    if (open) {
      setPhase('ready')
      setResult(0)
      hitTarget.current = false
    }
  }, [open])

  // 3·2·1 카운트다운
  useEffect(() => {
    if (phase !== 'count') return
    if (count === 0) {
      tick(true)
      haptic('strong')
      setStartAt(performance.now())
      setPhase('run')
      return
    }
    tick()
    const t = setTimeout(() => setCount((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [phase, count])

  const elapsed = phase === 'run' ? Math.max(0, (now - startAt) / 1000) : result
  useEffect(() => {
    if (phase === 'run' && target && !hitTarget.current && elapsed >= target) {
      hitTarget.current = true
      beep(1)
    }
  }, [phase, elapsed, target])

  if (!open) return null

  function start() {
    unlockAudio()
    hitTarget.current = false
    if (countdown) {
      setCount(3)
      setPhase('count')
    } else {
      setStartAt(performance.now())
      setPhase('run')
      haptic('strong')
    }
  }
  function stop() {
    setResult((performance.now() - startAt) / 1000)
    setPhase('done')
    haptic()
  }

  const pct = target ? Math.min(1, elapsed / target) : (elapsed % 60) / 60
  const reached = !!target && elapsed >= target
  const whole = Math.floor(elapsed)

  return createPortal(
    <div className="fixed inset-0 z-[80] flex animate-fade-in flex-col bg-slate-950 text-white">
      <div className="flex items-center gap-3 px-5 pb-2 pt-[calc(env(safe-area-inset-top)+14px)]">
        <div className="min-w-0 flex-1">
          <div className="truncate text-lg font-bold">{title}</div>
          {subtitle && <div className="truncate text-sm text-white/60">{subtitle}</div>}
        </div>
        <button type="button" aria-label="닫기" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 active:scale-90">
          <IconX size={20} />
        </button>
      </div>

      <button
        type="button"
        className="flex flex-1 flex-col items-center justify-center gap-6 outline-none"
        onClick={() => {
          if (phase === 'ready') start()
          else if (phase === 'run') stop()
        }}
        aria-label={phase === 'run' ? '정지' : phase === 'ready' ? '시작' : undefined}
      >
        {phase === 'count' ? (
          <div key={count} className="animate-pop text-[140px] font-black tabular-nums leading-none text-emerald-400">{count || '시작'}</div>
        ) : (
          <ProgressRing pct={phase === 'ready' ? 0 : pct} size={280} stroke={14} color={reached ? '#fbbf24' : '#34d399'} track="rgb(255 255 255 / 0.08)">
            <div className="text-center">
              <div className={cx('font-black tabular-nums leading-none', whole >= 100 ? 'text-[84px]' : 'text-[104px]', reached && 'text-amber-300')}>
                {whole}
                <span className="text-4xl text-white/50">.{Math.floor((elapsed % 1) * 10)}</span>
              </div>
              <div className="mt-2 text-sm font-semibold text-white/60">
                {phase === 'ready' ? '화면을 누르면 시작' : phase === 'run' ? (target ? (reached ? '목표 달성! 누르면 정지' : `목표 ${target}초 · 누르면 정지`) : '누르면 정지') : `${whole}초로 기록`}
              </div>
            </div>
          </ProgressRing>
        )}
      </button>

      <div className="space-y-3 px-5 pb-[calc(env(safe-area-inset-bottom)+20px)]">
        {phase === 'ready' && (
          <div className="flex items-center justify-center gap-2">
            <Chip
              active={countdown}
              onClick={() => {
                setCountdown(!countdown)
                localStorage.setItem('hold-countdown', countdown ? '0' : '1')
              }}
              className={countdown ? '' : 'bg-white/10! text-white/70!'}
            >
              3초 카운트다운 {countdown ? '켜짐' : '꺼짐'}
            </Chip>
            {target ? <span className="text-sm text-white/50">목표 {target}초</span> : null}
          </div>
        )}
        {phase === 'run' && (
          <Button size="lg" variant="white" className="w-full" onClick={stop}>
            <IconPause size={18} /> 정지
          </Button>
        )}
        {phase === 'done' && (
          <div className="flex gap-2">
            <Button size="lg" variant="soft" className="bg-white/10! text-white!" onClick={() => setPhase('ready')}>
              <IconRefresh size={18} /> 다시
            </Button>
            {onDone ? (
              <Button size="lg" className="flex-1" onClick={() => onDone(Math.max(1, whole))}>
                {Math.max(1, whole)}초 기록하기
              </Button>
            ) : (
              <Button size="lg" className="flex-1" onClick={onClose}>
                닫기
              </Button>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

// ───────────────── 스톱워치 · 카운트다운 · 인터벌 (도구 화면) ─────────────────
export interface IntervalPlan {
  label: string
  work: number
  rest: number
  rounds: number
  warmup?: number
}

export const INTERVAL_PRESETS: IntervalPlan[] = [
  { label: '역치 5분 × 3 (조깅 1분)', work: 300, rest: 60, rounds: 3 },
  { label: '역치 5분 × 5 (조깅 1분)', work: 300, rest: 60, rounds: 5 },
  { label: '인터벌 4분 × 4 (조깅 3분)', work: 240, rest: 180, rounds: 4 },
  { label: '스트라이드 20초 × 4 (걷기 60초)', work: 20, rest: 60, rounds: 4 },
  { label: '프론트레버 홀드 6세트 (휴식 2분)', work: 12, rest: 120, rounds: 6 },
]

interface Segment {
  kind: 'work' | 'rest'
  len: number
  round: number
}

function segmentsOf(p: IntervalPlan): Segment[] {
  const out: Segment[] = []
  for (let r = 1; r <= p.rounds; r++) {
    out.push({ kind: 'work', len: p.work, round: r })
    if (r < p.rounds && p.rest > 0) out.push({ kind: 'rest', len: p.rest, round: r })
  }
  return out
}

export function IntervalTimer({ plan }: { plan: IntervalPlan }) {
  const segs = segmentsOf(plan)
  const total = segs.reduce((a, s) => a + s.len, 0)
  const [running, setRunning] = useState(false)
  const [base, setBase] = useState(0) // 멈췄을 때까지 흐른 초
  const [startAt, setStartAt] = useState(0)
  const now = useFrame(running)
  const lastSec = useRef(-1)
  const lastSeg = useRef(-1)
  useWakeLock(running)

  const elapsed = Math.min(total, running ? base + (now - startAt) / 1000 : base)
  let acc = 0
  let idx = segs.length - 1
  for (let i = 0; i < segs.length; i++) {
    if (elapsed < acc + segs[i].len) {
      idx = i
      break
    }
    acc += segs[i].len
  }
  const seg = segs[idx]
  const segStart = segs.slice(0, idx).reduce((a, s) => a + s.len, 0)
  const remain = Math.max(0, seg.len - (elapsed - segStart))
  const finished = elapsed >= total

  useEffect(() => {
    if (!running) return
    if (finished) {
      setRunning(false)
      setBase(total)
      beep(3)
      return
    }
    if (idx !== lastSeg.current) {
      if (lastSeg.current !== -1) beep(seg.kind === 'work' ? 2 : 1)
      lastSeg.current = idx
    }
    const s = Math.ceil(remain)
    if (s !== lastSec.current) {
      lastSec.current = s
      if (s <= 3 && s >= 1) tick()
    }
  }, [running, finished, idx, remain, seg.kind, total])

  useEffect(() => {
    setRunning(false)
    setBase(0)
    lastSeg.current = -1
  }, [plan.label, plan.work, plan.rest, plan.rounds])

  function toggle() {
    unlockAudio()
    if (running) {
      setBase(elapsed)
      setRunning(false)
    } else {
      if (finished) {
        setBase(0)
        lastSeg.current = -1
      }
      setStartAt(performance.now())
      setRunning(true)
    }
  }

  return (
    <div className="space-y-4">
      <div className={cx('rounded-[24px] p-5 text-center text-white transition-colors', finished ? 'bg-slate-800' : seg.kind === 'work' ? 'bg-gradient-to-br from-emerald-500 to-teal-600' : 'bg-gradient-to-br from-sky-500 to-indigo-600')}>
        <div className="text-sm font-bold opacity-90">{finished ? '끝! 수고했어요' : `${seg.kind === 'work' ? '운동' : '회복'} · ${seg.round}/${plan.rounds}`}</div>
        <div className="my-1 text-[72px] font-black tabular-nums leading-none">{formatDuration(finished ? 0 : remain)}</div>
        <div className="text-xs opacity-80">
          전체 {formatDuration(elapsed)} / {formatDuration(total)}
        </div>
        <div className="mt-3 flex gap-1">
          {segs.map((s, i) => (
            <span key={i} className={cx('h-1.5 rounded-full', s.kind === 'work' ? 'flex-[2]' : 'flex-1', i < idx || finished ? 'bg-white' : i === idx ? 'bg-white/70' : 'bg-white/25')} />
          ))}
        </div>
      </div>
      <div className="flex gap-2">
        <Button
          variant="soft"
          onClick={() => {
            setRunning(false)
            setBase(0)
            lastSeg.current = -1
          }}
          aria-label="처음으로"
        >
          <IconRefresh size={18} />
        </Button>
        <Button size="lg" className="flex-1" onClick={toggle}>
          {running ? <><IconPause size={18} /> 일시정지</> : <><IconPlay size={16} /> {base > 0 && !finished ? '계속' : '시작'}</>}
        </Button>
      </div>
      <p className="text-center text-xs text-slate-400">화면을 켜 둔 채로 쓰세요. 앱이 백그라운드에 있으면 소리가 나지 않을 수 있어요.</p>
    </div>
  )
}

export function CountdownTimer() {
  const [minutes, setMinutes] = useState(10)
  const [running, setRunning] = useState(false)
  const [endAt, setEndAt] = useState(0)
  const [left, setLeft] = useState(600)
  const now = useFrame(running)
  useWakeLock(running)
  const remain = running ? Math.max(0, (endAt - now) / 1000) : left

  useEffect(() => {
    if (running && remain <= 0) {
      setRunning(false)
      setLeft(minutes * 60)
      beep(3)
    }
  }, [running, remain, minutes])

  return (
    <div className="space-y-4">
      <div className="rounded-[24px] bg-gradient-to-br from-violet-500 to-fuchsia-600 p-5 text-center text-white">
        <div className="text-sm font-bold opacity-90">카운트다운</div>
        <div className="my-1 text-[72px] font-black tabular-nums leading-none">{formatDuration(remain)}</div>
      </div>
      {!running && (
        <>
          <div className="flex flex-wrap gap-1.5">
            {[1, 3, 5, 10, 15, 20].map((m) => (
              <Chip
                key={m}
                active={minutes === m}
                onClick={() => {
                  setMinutes(m)
                  setLeft(m * 60)
                }}
              >
                {m}분
              </Chip>
            ))}
          </div>
          <Stepper
            value={minutes}
            min={1}
            max={120}
            label="분"
            suffix="분"
            onChange={(v) => {
              setMinutes(v)
              setLeft(v * 60)
            }}
          />
        </>
      )}
      <div className="flex gap-2">
        <Button
          variant="soft"
          aria-label="처음으로"
          onClick={() => {
            setRunning(false)
            setLeft(minutes * 60)
          }}
        >
          <IconRefresh size={18} />
        </Button>
        <Button
          size="lg"
          className="flex-1"
          onClick={() => {
            unlockAudio()
            if (running) {
              setLeft(remain)
              setRunning(false)
            } else {
              setEndAt(performance.now() + (left > 0 ? left : minutes * 60) * 1000)
              setRunning(true)
            }
          }}
        >
          {running ? <><IconPause size={18} /> 일시정지</> : <><IconPlay size={16} /> 시작</>}
        </Button>
      </div>
      <p className="text-center text-xs text-slate-400">핸드스탠드: 월·수·금 10분, 화·목·토 5분</p>
    </div>
  )
}

export function Stopwatch() {
  const [running, setRunning] = useState(false)
  const [base, setBase] = useState(0)
  const [startAt, setStartAt] = useState(0)
  const [laps, setLaps] = useState<number[]>([])
  const now = useFrame(running)
  useWakeLock(running)
  const elapsed = running ? base + (now - startAt) / 1000 : base
  return (
    <div className="space-y-4">
      <div className="rounded-[24px] bg-gradient-to-br from-slate-700 to-slate-900 p-5 text-center text-white">
        <div className="text-sm font-bold opacity-90">스톱워치</div>
        <div className="my-1 text-[64px] font-black tabular-nums leading-none">
          {formatDuration(elapsed)}
          <span className="text-3xl text-white/50">.{Math.floor((elapsed % 1) * 10)}</span>
        </div>
      </div>
      <div className="flex gap-2">
        <Button
          variant="soft"
          onClick={() => {
            if (running) setLaps((l) => [elapsed, ...l])
            else {
              setBase(0)
              setLaps([])
            }
          }}
        >
          {running ? '랩' : '초기화'}
        </Button>
        <Button
          size="lg"
          className="flex-1"
          onClick={() => {
            if (running) {
              setBase(elapsed)
              setRunning(false)
            } else {
              setStartAt(performance.now())
              setRunning(true)
            }
          }}
        >
          {running ? <><IconPause size={18} /> 정지</> : <><IconPlay size={16} /> 시작</>}
        </Button>
      </div>
      {laps.length > 0 && (
        <ul className="divide-y divide-line rounded-2xl bg-surface px-4 text-sm">
          {laps.map((l, i) => (
            <li key={i} className="flex justify-between py-2 tabular-nums">
              <span className="text-slate-500">랩 {laps.length - i}</span>
              <span className="font-semibold">{formatDuration(l)}.{Math.floor((l % 1) * 10)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
