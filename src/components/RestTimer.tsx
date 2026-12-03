import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { beep, haptic, unlockAudio } from '../lib/sound'
import { formatDuration } from '../lib/dates'
import { IconX } from './Icons'

interface TimerState {
  endAt: number
  total: number
  label: string
}

interface TimerApi {
  start: (seconds: number, label?: string) => void
  stop: () => void
  active: boolean
}

const Ctx = createContext<TimerApi>({ start: () => {}, stop: () => {}, active: false })

const KEY = 'hybrid-rest-timer'

export function RestTimerProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const [state, setState] = useState<TimerState | null>(() => {
    try {
      const raw = sessionStorage.getItem(KEY)
      const s = raw ? (JSON.parse(raw) as TimerState) : null
      return s && s.endAt > Date.now() ? s : null
    } catch {
      return null
    }
  })
  const [now, setNow] = useState(Date.now())
  const [finished, setFinished] = useState<string | null>(null)

  useEffect(() => {
    try {
      if (state) sessionStorage.setItem(KEY, JSON.stringify(state))
      else sessionStorage.removeItem(KEY)
    } catch {
      /* 무시 */
    }
  }, [state])

  useEffect(() => {
    if (!state) return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [state])

  useEffect(() => {
    if (state && now >= state.endAt) {
      setFinished(state.label)
      setState(null)
      beep()
      const t = setTimeout(() => setFinished(null), 4000)
      return () => clearTimeout(t)
    }
  }, [now, state])

  const start = useCallback((seconds: number, label = '휴식') => {
    unlockAudio()
    setFinished(null)
    setNow(Date.now())
    setState({ endAt: Date.now() + seconds * 1000, total: seconds, label })
  }, [])
  const stop = useCallback(() => setState(null), [])
  const api = useMemo(() => ({ start, stop, active: !!state }), [start, stop, state])

  const remain = state ? Math.max(0, (state.endAt - now) / 1000) : 0
  const pct = state ? Math.min(1, 1 - remain / state.total) : 0
  const bottom = pathname.startsWith('/session/') ? 'bottom-[calc(env(safe-area-inset-bottom)+12px)]' : 'bottom-[calc(env(safe-area-inset-bottom)+80px)]'
  const r = 17
  const c = 2 * Math.PI * r

  return (
    <Ctx.Provider value={api}>
      {children}
      {state && (
        <div className={`fixed inset-x-0 z-40 flex justify-center px-3 ${bottom}`}>
          <div className="flex w-full max-w-lg animate-toast items-center gap-3 rounded-[22px] bg-slate-900/95 py-2 pl-2.5 pr-2 text-white shadow-[0_12px_32px_-8px_rgb(0_0_0/0.5)] ring-1 ring-white/10 backdrop-blur-xl">
            <svg width={42} height={42} viewBox="0 0 42 42" className="shrink-0 -rotate-90">
              <circle cx={21} cy={21} r={r} fill="none" stroke="rgb(255 255 255 / 0.12)" strokeWidth={4} />
              <circle cx={21} cy={21} r={r} fill="none" stroke="#34d399" strokeWidth={4} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} className="transition-[stroke-dashoffset] duration-200" />
            </svg>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[11px] font-medium text-white/60">휴식 · {state.label}</div>
              <div className="text-[22px] font-extrabold tabular-nums leading-tight">{formatDuration(remain)}</div>
            </div>
            <button type="button" aria-label="15초 줄이기" className="h-10 rounded-xl bg-white/10 px-3 text-sm font-bold active:scale-95" onClick={() => setState((s) => (s ? { ...s, endAt: s.endAt - 15000 } : s))}>
              −15
            </button>
            <button type="button" aria-label="15초 늘리기" className="h-10 rounded-xl bg-white/10 px-3 text-sm font-bold active:scale-95" onClick={() => setState((s) => (s ? { ...s, endAt: s.endAt + 15000, total: s.total + 15 } : s))}>
              +15
            </button>
            <button
              type="button"
              aria-label="휴식 건너뛰기"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 active:scale-95"
              onClick={() => {
                haptic()
                stop()
              }}
            >
              <IconX size={18} />
            </button>
          </div>
        </div>
      )}
      {!state && finished && (
        <div className={`fixed inset-x-0 z-40 flex justify-center px-3 ${bottom}`}>
          <div className="w-full max-w-lg animate-pop rounded-[22px] bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-3.5 text-center text-base font-extrabold text-white shadow-xl">
            휴식 끝! 다음 세트 · {finished}
          </div>
        </div>
      )}
    </Ctx.Provider>
  )
}

export function useRestTimer(): TimerApi {
  return useContext(Ctx)
}
