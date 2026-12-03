import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { beep, unlockAudio } from '../lib/sound'
import { formatDuration } from '../lib/dates'
import { IconTimer, IconX } from './Icons'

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
  const pct = state ? Math.min(100, (1 - remain / state.total) * 100) : 0

  return (
    <Ctx.Provider value={api}>
      {children}
      {state && (
        <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+64px)] z-40 flex justify-center px-3">
          <div className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-slate-900 text-white shadow-xl dark:bg-slate-800">
            <div className="absolute inset-y-0 left-0 bg-emerald-500/25 transition-[width] duration-200" style={{ width: `${pct}%` }} />
            <div className="relative flex items-center gap-3 px-4 py-2.5">
              <IconTimer size={20} />
              <div className="flex-1">
                <div className="text-[11px] text-slate-300">{state.label}</div>
                <div className="text-xl font-bold tabular-nums">{formatDuration(remain)}</div>
              </div>
              <button type="button" className="rounded-lg bg-white/10 px-2.5 py-1.5 text-sm font-semibold" onClick={() => setState((s) => (s ? { ...s, endAt: s.endAt - 15000 } : s))}>
                −15
              </button>
              <button type="button" className="rounded-lg bg-white/10 px-2.5 py-1.5 text-sm font-semibold" onClick={() => setState((s) => (s ? { ...s, endAt: s.endAt + 15000, total: s.total + 15 } : s))}>
                +15
              </button>
              <button type="button" aria-label="타이머 끄기" className="rounded-lg bg-white/10 p-1.5" onClick={stop}>
                <IconX size={18} />
              </button>
            </div>
          </div>
        </div>
      )}
      {!state && finished && (
        <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+64px)] z-40 flex justify-center px-3">
          <div className="w-full max-w-lg rounded-2xl bg-emerald-500 px-4 py-3 text-center text-base font-bold text-white shadow-xl dark:text-slate-950">
            휴식 끝! 다음 세트 ({finished})
          </div>
        </div>
      )}
    </Ctx.Provider>
  )
}

export function useRestTimer(): TimerApi {
  return useContext(Ctx)
}
