import { useEffect, useState } from 'react'
import { ALL_PLATES, getBarWeight, getPlateSet, setBarWeight, setPlateSet } from '../lib/prefs'
import { PLATE_COLOR, platesFor, warmupSets } from '../lib/training'
import { round1 } from '../lib/calc'
import { Chip, Field, Sheet, Stepper, cx } from './ui'

/** 바벨 그림: 한쪽에 끼울 원판 */
export function PlateBar({ perSide, compact }: { perSide: number[]; compact?: boolean }) {
  const h = (p: number) => (compact ? 18 : 26) + (Math.min(p, 25) / 25) * (compact ? 26 : 46)
  return (
    <div className="flex items-center" aria-label={`한쪽 원판 ${perSide.join(', ') || '없음'}`}>
      <div className={cx('rounded-l-sm bg-slate-400 dark:bg-slate-500', compact ? 'h-2 w-10' : 'h-3 w-16')} />
      <div className={cx('rounded-sm bg-slate-500 dark:bg-slate-400', compact ? 'h-5 w-1.5' : 'h-7 w-2')} />
      <div className="flex items-center gap-[2px] px-0.5">
        {perSide.map((p, i) => (
          <div
            key={i}
            className="flex items-center justify-center rounded-[3px] text-[9px] font-black text-slate-900/70 ring-1 ring-black/10"
            style={{ height: h(p), width: compact ? 9 : p >= 10 ? 14 : 11, background: PLATE_COLOR[String(p)] ?? '#64748b' }}
          />
        ))}
      </div>
      <div className={cx('rounded-r-sm bg-slate-400 dark:bg-slate-500', compact ? 'h-2 w-6' : 'h-3 w-8')} />
    </div>
  )
}

export function PlateSummary({ total }: { total: number }) {
  const bar = getBarWeight()
  const r = platesFor(total, bar, getPlateSet())
  if (total <= 0) return null
  return (
    <div className="flex items-center gap-3">
      <PlateBar perSide={r.perSide} compact />
      <div className="min-w-0 text-xs text-slate-500">
        {total < bar ? (
          <span>빈 봉({bar}kg)보다 가벼워요</span>
        ) : (
          <>
            한쪽 <b className="text-slate-700 dark:text-slate-200">{r.perSide.length ? r.perSide.join(' + ') : '없음'}</b>
            {r.remainder > 0 && <span className="text-amber-600"> · {r.achieved}kg까지만 가능</span>}
          </>
        )}
      </div>
    </div>
  )
}

/** 원판 계산 + 워밍업 세트 */
export function PlateCalculator({ initial = 60, showWarmup = true }: { initial?: number; showWarmup?: boolean }) {
  const [total, setTotal] = useState(initial)
  const [bar, setBar] = useState(getBarWeight())
  const [plates, setPlates] = useState<number[]>(getPlateSet())
  useEffect(() => setTotal(initial), [initial])
  const r = platesFor(total, bar, plates)
  const warm = warmupSets(total, bar)

  return (
    <div className="space-y-4">
      <Field label="목표 무게 (kg)">
        <Stepper value={total} onChange={setTotal} step={2.5} min={0} max={400} label="목표 무게" suffix="kg" />
      </Field>
      <div className="rounded-[20px] bg-surface p-4 ring-1 ring-black/[0.04] dark:ring-white/[0.06]">
        <div className="flex justify-center py-2">
          <PlateBar perSide={r.perSide} />
        </div>
        <div className="mt-2 text-center">
          {total < bar ? (
            <p className="text-sm text-slate-500">빈 봉({bar}kg)보다 가벼워요</p>
          ) : (
            <>
              <p className="text-[15px] font-bold">
                한쪽: {r.perSide.length ? r.perSide.map((p) => `${p}`).join(' + ') : '원판 없음'} <span className="text-sm font-medium text-slate-400">kg</span>
              </p>
              {r.remainder > 0 ? (
                <p className="mt-1 text-xs font-semibold text-amber-600">가진 원판으로는 {r.achieved}kg까지 ({round1(r.remainder)}kg 모자람)</p>
              ) : (
                <p className="mt-1 text-xs text-slate-400">봉 {bar}kg + 원판 {round1(total - bar)}kg</p>
              )}
            </>
          )}
        </div>
      </div>
      <Field label="봉 무게">
        <div className="flex gap-1.5">
          {[20, 15, 10, 7].map((b) => (
            <Chip
              key={b}
              active={bar === b}
              onClick={() => {
                setBar(b)
                setBarWeight(b)
              }}
            >
              {b}kg
            </Chip>
          ))}
        </div>
      </Field>
      <Field label="헬스장에 있는 원판">
        <div className="flex flex-wrap gap-1.5">
          {ALL_PLATES.map((p) => (
            <Chip
              key={p}
              active={plates.includes(p)}
              onClick={() => {
                const next = plates.includes(p) ? plates.filter((x) => x !== p) : [...plates, p]
                if (next.length === 0) return
                setPlates(next.sort((a, b) => b - a))
                setPlateSet(next)
              }}
            >
              {p}
            </Chip>
          ))}
        </div>
      </Field>
      {showWarmup && warm.length > 0 && (
        <div>
          <div className="mb-1.5 text-xs font-semibold text-slate-500">워밍업 (램프 세트)</div>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface ring-1 ring-black/[0.04] dark:ring-white/[0.06]">
            {warm.map((w, i) => {
              const pr = platesFor(w.weight, bar, plates)
              return (
                <li key={i} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="w-20 font-bold tabular-nums">
                    {w.weight}kg × {w.reps}
                  </span>
                  <span className="flex-1 truncate text-xs text-slate-500">{w.weight <= bar ? '빈 봉' : `한쪽 ${pr.perSide.join('+')}`}</span>
                </li>
              )
            })}
            <li className="flex items-center gap-3 bg-emerald-500/10 px-4 py-2.5 text-sm">
              <span className="w-20 font-bold tabular-nums text-emerald-700 dark:text-emerald-300">{total}kg</span>
              <span className="flex-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">본 세트</span>
            </li>
          </ul>
          <p className="mt-1.5 text-[11px] text-slate-400">세트 사이는 짧게 (1분 안쪽). 마지막 램프 세트 뒤 2–3분 쉬고 본 세트.</p>
        </div>
      )}
    </div>
  )
}

export function PlateSheet({ open, onClose, initial }: { open: boolean; onClose: () => void; initial: number }) {
  return (
    <Sheet open={open} onClose={onClose} title="원판 · 워밍업 계산">
      <PlateCalculator initial={initial} />
    </Sheet>
  )
}
