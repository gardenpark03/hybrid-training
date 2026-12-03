import { useId, useState, type PointerEvent } from 'react'
import { addDays, formatShort, fromISO } from '../lib/dates'

export interface ChartPoint {
  date: string
  value: number
}

/** 날짜 기준 이동 평균 (그날 포함 지난 N일 평균) */
export function movingAverage(points: ChartPoint[], days: number): ChartPoint[] {
  const pts = [...points].sort((a, b) => a.date.localeCompare(b.date))
  return pts.map((p) => {
    const from = addDays(p.date, -(days - 1))
    const win = pts.filter((q) => q.date >= from && q.date <= p.date)
    return { date: p.date, value: win.reduce((a, q) => a + q.value, 0) / win.length }
  })
}

/**
 * 가벼운 SVG 선 그래프 (외부 라이브러리 없음).
 * 가로축은 실제 날짜 간격. 손가락으로 누르거나 끌면 그 날 값이 보여요.
 * smooth=7 이면 7일 이동 평균선을 굵게, 원래 값은 옅은 점으로.
 */
export function LineChart({
  points,
  height = 150,
  unit = '',
  target,
  decimals = 1,
  color = '#10b981',
  smooth,
  format,
}: {
  points: ChartPoint[]
  height?: number
  unit?: string
  target?: number
  decimals?: number
  color?: string
  smooth?: number
  format?: (v: number) => string
}) {
  const gid = useId().replace(/:/g, '')
  const [active, setActive] = useState<number | null>(null)
  const pts = [...points].sort((a, b) => a.date.localeCompare(b.date))
  if (pts.length === 0) {
    return <div className="flex h-24 items-center justify-center rounded-2xl bg-surface-2 text-sm text-slate-400">기록이 쌓이면 그래프가 보여요</div>
  }
  const avg = smooth && pts.length > 2 ? movingAverage(pts, smooth) : null
  const W = 320
  const H = height
  const padL = 34
  const padR = 12
  const padT = 18
  const padB = 22
  const values = pts.map((p) => p.value)
  if (target != null) values.push(target)
  let min = Math.min(...values)
  let max = Math.max(...values)
  if (min === max) {
    min -= 1
    max += 1
  }
  const span = max - min
  min -= span * 0.14
  max += span * 0.14
  const t0 = fromISO(pts[0].date).getTime()
  const t1 = fromISO(pts[pts.length - 1].date).getTime()
  const x = (date: string) => (t1 === t0 ? (padL + W - padR) / 2 : padL + ((fromISO(date).getTime() - t0) * (W - padL - padR)) / (t1 - t0))
  const y = (v: number) => padT + ((max - v) * (H - padT - padB)) / (max - min)
  const pathOf = (list: ChartPoint[]) => list.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  const main = avg ?? pts
  const d = pathOf(main)
  const area = `${d} L${x(main[main.length - 1].date).toFixed(1)},${H - padB} L${x(main[0].date).toFixed(1)},${H - padB} Z`
  const ticks = [max - (max - min) * 0.14, (max + min) / 2, min + (max - min) * 0.14]
  const fmt = format ?? ((v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(decimals)))
  const labelDates = pts.length <= 3 ? pts.map((p) => p.date) : [pts[0].date, pts[pts.length - 1].date]
  const last = main[main.length - 1]
  const sel = active != null ? pts[active] : null

  function pick(e: PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    let best = 0
    let bestD = Infinity
    pts.forEach((p, i) => {
      const dd = Math.abs(x(p.date) - px)
      if (dd < bestD) {
        bestD = dd
        best = i
      }
    })
    setActive(best)
  }

  const tipX = sel ? Math.min(W - padR - 44, Math.max(padL + 44, x(sel.date))) : 0

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full touch-pan-y select-none"
      role="img"
      aria-label={`기록 그래프, 최근 ${fmt(pts[pts.length - 1].value)}${unit}`}
      onPointerDown={pick}
      onPointerMove={(e) => e.buttons > 0 || e.pointerType === 'mouse' ? pick(e) : undefined}
      onPointerLeave={() => setActive(null)}
      onPointerUp={(e) => e.pointerType !== 'mouse' && setTimeout(() => setActive(null), 1600)}
    >
      <defs>
        <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.28} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="currentColor" className="text-slate-900/[0.06] dark:text-white/[0.07]" strokeWidth={1} />
          <text x={padL - 6} y={y(t) + 3} textAnchor="end" fontSize={9} className="fill-slate-400">
            {fmt(t)}
          </text>
        </g>
      ))}
      {target != null && (
        <g>
          <line x1={padL} x2={W - padR} y1={y(target)} y2={y(target)} stroke="#f59e0b" strokeDasharray="4 3" strokeWidth={1.2} />
          <text x={W - padR} y={y(target) - 3} textAnchor="end" fontSize={9} fill="#f59e0b">
            목표 {fmt(target)}
          </text>
        </g>
      )}
      {main.length > 1 && <path d={area} fill={`url(#${gid})`} />}
      {avg &&
        pts.map((p, i) => <circle key={i} cx={x(p.date)} cy={y(p.value)} r={2.2} fill={color} opacity={0.35} />)}
      {main.length > 1 && <path d={d} fill="none" stroke={color} strokeWidth={avg ? 2.8 : 2.2} strokeLinejoin="round" strokeLinecap="round" />}
      {!avg &&
        pts.map((p, i) => <circle key={i} cx={x(p.date)} cy={y(p.value)} r={pts.length > 24 ? 1.8 : 3} fill={color} />)}
      {!sel && (
        <text x={x(last.date)} y={y(last.value) - 8} textAnchor={pts.length === 1 ? 'middle' : 'end'} fontSize={10} fontWeight={700} fill={color}>
          {fmt(last.value)}
          {unit}
          {avg ? ` (${smooth}일 평균)` : ''}
        </text>
      )}
      {labelDates.map((dt, i) => (
        <text key={dt} x={x(dt)} y={H - 6} textAnchor={labelDates.length > 1 && i === 0 ? 'start' : labelDates.length > 1 && i === labelDates.length - 1 ? 'end' : 'middle'} fontSize={9} className="fill-slate-400">
          {formatShort(dt)}
        </text>
      ))}
      {sel && (
        <g pointerEvents="none">
          <line x1={x(sel.date)} x2={x(sel.date)} y1={padT - 4} y2={H - padB} stroke="currentColor" className="text-slate-400/60" strokeWidth={1} />
          <circle cx={x(sel.date)} cy={y(sel.value)} r={5} fill={color} stroke="white" strokeWidth={2} />
          <rect x={tipX - 44} y={0} width={88} height={16} rx={8} className="fill-slate-900 dark:fill-white" />
          <text x={tipX} y={11} textAnchor="middle" fontSize={9.5} fontWeight={700} className="fill-white dark:fill-slate-900">
            {formatShort(sel.date)} · {fmt(sel.value)}
            {unit}
          </text>
        </g>
      )}
    </svg>
  )
}
