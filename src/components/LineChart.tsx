import { formatShort } from '../lib/dates'

export interface ChartPoint {
  date: string
  value: number
}

/** 가벼운 SVG 선 그래프 (외부 라이브러리 없음) */
export function LineChart({
  points,
  height = 140,
  unit = '',
  target,
  decimals = 1,
  color = '#10b981',
}: {
  points: ChartPoint[]
  height?: number
  unit?: string
  target?: number
  decimals?: number
  color?: string
}) {
  const pts = [...points].sort((a, b) => a.date.localeCompare(b.date))
  if (pts.length === 0) {
    return <div className="flex h-24 items-center justify-center text-sm text-slate-400">기록이 쌓이면 그래프가 보여요</div>
  }
  const W = 320
  const H = height
  const padL = 34
  const padR = 10
  const padT = 14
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
  min -= span * 0.12
  max += span * 0.12
  const x = (i: number) => (pts.length === 1 ? (padL + W - padR) / 2 : padL + (i * (W - padL - padR)) / (pts.length - 1))
  const y = (v: number) => padT + ((max - v) * (H - padT - padB)) / (max - min)
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  const area = `${d} L${x(pts.length - 1).toFixed(1)},${H - padB} L${x(0).toFixed(1)},${H - padB} Z`
  const ticks = [max - (max - min) * 0.12, (max + min) / 2, min + (max - min) * 0.12]
  const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(decimals))
  const labelIdx = pts.length <= 4 ? pts.map((_, i) => i) : [0, Math.floor((pts.length - 1) / 2), pts.length - 1]
  const last = pts[pts.length - 1]
  const gid = `g${Math.round(Math.random() * 1e6)}`
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="기록 그래프">
      <defs>
        <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.25} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeWidth={1} />
          <text x={padL - 5} y={y(t) + 3} textAnchor="end" fontSize={9} className="fill-slate-400">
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
      {pts.length > 1 && <path d={area} fill={`url(#${gid})`} />}
      {pts.length > 1 && <path d={d} fill="none" stroke={color} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />}
      {pts.map((p, i) => (
        <circle key={i} cx={x(i)} cy={y(p.value)} r={pts.length > 20 ? 1.8 : 3} fill={color} />
      ))}
      <text x={x(pts.length - 1)} y={y(last.value) - 7} textAnchor={pts.length === 1 ? 'middle' : 'end'} fontSize={10} fontWeight={700} fill={color}>
        {fmt(last.value)}
        {unit}
      </text>
      {labelIdx.map((i) => (
        <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 && pts.length > 1 ? 'start' : i === pts.length - 1 && pts.length > 1 ? 'end' : 'middle'} fontSize={9} className="fill-slate-400">
          {formatShort(pts[i].date)}
        </text>
      ))}
    </svg>
  )
}
