import { useEffect, useMemo, useRef, useState } from 'react'
import { add, angleOf, compile, dir, mul, resolve, sub, type Compiled, type FigureSpec, type Frame, type Muscle, type Prop, type Skeleton, type Vec } from '../lib/figure'
import { IconPlay } from './Icons'
import { cx } from './ui'

// 마디 굵기 (그림 단위)
const W = { torso: 10, ua: 6.6, fa: 5.6, hand: 4.4, th: 8.4, sh: 6.8, foot: 4.8, neck: 4.5 }
const pt = (v: Vec) => ({ x: v[0], y: -v[1] })
const path = (vs: Vec[]) => vs.map((v, i) => `${i ? 'L' : 'M'}${v[0].toFixed(2)} ${(-v[1]).toFixed(2)}`).join(' ')

function Line({ a, b, w, className }: { a: Vec; b: Vec; w: number; className?: string }) {
  const p1 = pt(a)
  const p2 = pt(b)
  return <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} strokeWidth={w} stroke="currentColor" strokeLinecap="round" className={className} />
}

/** 그림 한 장 (정지) */
export function FigureSvg({ c, frame, className }: { c: Compiled; frame: Frame; className?: string }) {
  const { spec } = c
  const sk = frame.sk
  const view = spec.view ?? 'side'
  const props = spec.props ?? []
  const back = props.filter((p) => (p.z ?? defaultZ(p)) === 'back')
  const front = props.filter((p) => (p.z ?? defaultZ(p)) === 'front')
  const [bx, by, bw, bh] = c.box
  const floorY = spec.floor === false ? null : (spec.floor ?? 0)
  const hasHand = (spec.lens?.hand ?? 0) > 0

  const arm = (i: 0 | 1) => (
    <g key={`a${i}`}>
      <Line a={sk.sh[i]} b={sk.el[i]} w={W.ua} />
      <Line a={sk.el[i]} b={sk.wr[i]} w={W.fa} />
      {hasHand && <Line a={sk.wr[i]} b={sk.ha[i]} w={W.hand} />}
    </g>
  )
  const leg = (i: 0 | 1) => (
    <g key={`l${i}`}>
      <Line a={sk.hip[i]} b={sk.kn[i]} w={W.th} />
      <Line a={sk.kn[i]} b={sk.an[i]} w={W.sh} />
      <Line a={sk.an[i]} b={sk.toe[i]} w={W.foot} />
    </g>
  )
  const muscles = spec.muscles ?? []
  const musclesOf = (pred: (m: Muscle) => boolean, limb?: 0 | 1) => muscles.filter(pred).flatMap((m, j) => musclePaths(m, sk, view, limb).map((d, k) => <path key={`${j}-${k}`} d={d} strokeWidth={m.w ?? (m.seg === 'torso' ? 5 : 3.8)} />))
  const limbMuscle = (i: 0 | 1) => musclesOf((m) => m.seg !== 'torso' && (m.limb == null || m.limb === i + 1), i)

  const head = (
    <g>
      {view !== 'top' && <Line a={sk.neck} b={add(sk.neck, mul(dir(sk.h), 4))} w={W.neck} />}
      <circle cx={sk.head[0]} cy={-sk.head[1]} r={6} fill="currentColor" />
    </g>
  )
  const eye = view === 'side' ? add(sk.head, mul(dir(sk.h - 72), 3)) : null

  return (
    <svg viewBox={`${bx} ${by} ${bw} ${bh}`} className={cx('block h-full w-full', className)} aria-hidden="true">
      {floorY != null && <line x1={bx} x2={bx + bw} y1={-floorY + 1} y2={-floorY + 1} strokeWidth={1.6} className="stroke-slate-300 dark:stroke-slate-600" />}
      {back.map((p, i) => <PropEl key={`b${i}`} p={p} sk={sk} />)}
      {view === 'side' && (
        <>
          <g className="text-slate-400/70 dark:text-slate-500/80">
            {leg(1)}
            {arm(1)}
          </g>
          <g fill="none" strokeLinecap="round" className="stroke-emerald-400/60">{limbMuscle(1)}</g>
          <g className="text-slate-700 dark:text-slate-200">
            <path d={path([sk.pelvis, sk.mid, sk.neck])} fill="none" stroke="currentColor" strokeWidth={W.torso} strokeLinecap="round" strokeLinejoin="round" />
            {head}
          </g>
          <g fill="none" strokeLinecap="round" strokeLinejoin="round" className="stroke-emerald-500">{musclesOf((m) => m.seg === 'torso')}</g>
          {eye && <circle cx={eye[0]} cy={-eye[1]} r={1} className="fill-surface" />}
          <g className="text-slate-700 dark:text-slate-200">
            {leg(0)}
            {arm(0)}
          </g>
          <g fill="none" strokeLinecap="round" className="stroke-emerald-500">{limbMuscle(0)}</g>
        </>
      )}
      {view === 'front' && (
        <>
          <g className="text-slate-600 dark:text-slate-300">
            {leg(0)}
            {leg(1)}
          </g>
          <g className="text-slate-700 dark:text-slate-200">
            <path d={path([sk.sh[0], sk.sh[1], sk.hip[1], sk.hip[0]]) + 'Z'} fill="currentColor" stroke="currentColor" strokeWidth={4} strokeLinejoin="round" />
            {head}
            {arm(0)}
            {arm(1)}
          </g>
          <g fill="none" strokeLinecap="round" strokeLinejoin="round" className="stroke-emerald-500">
            {musclesOf((m) => m.seg === 'torso')}
            {limbMuscle(0)}
            {limbMuscle(1)}
          </g>
        </>
      )}
      {view === 'top' && (
        <>
          <g className="text-slate-700 dark:text-slate-200">
            <ellipse cx={sk.pelvis[0]} cy={-sk.pelvis[1]} rx={HALF_TOP_W} ry={6.5} fill="currentColor" transform={`rotate(${-(sk.t - 90)} ${sk.pelvis[0]} ${-sk.pelvis[1]})`} />
            {arm(0)}
            {arm(1)}
          </g>
          <g fill="none" strokeLinecap="round" className="stroke-emerald-500">
            {limbMuscle(0)}
            {limbMuscle(1)}
          </g>
          <circle cx={sk.head[0]} cy={-sk.head[1]} r={6.3} className="fill-slate-500 stroke-surface dark:fill-slate-400" strokeWidth={1.4} />
        </>
      )}
      {front.map((p, i) => <PropEl key={`f${i}`} p={p} sk={sk} />)}
    </svg>
  )
}
const HALF_TOP_W = 12

function defaultZ(p: Prop): 'back' | 'front' {
  if (p.k === 'pad' || p.k === 'wall') return 'back'
  if (p.k === 'line' && p.s === 'post') return 'back'
  return 'front'
}

function PropEl({ p, sk }: { p: Prop; sk: Skeleton }) {
  switch (p.k) {
    case 'plate': {
      const c = resolve(p.at, sk)
      return (
        <g className="text-slate-500 dark:text-slate-400">
          <circle cx={c[0]} cy={-c[1]} r={p.r ?? 12} fill="currentColor" fillOpacity={0.16} stroke="currentColor" strokeWidth={2.2} />
          <circle cx={c[0]} cy={-c[1]} r={1.8} fill="currentColor" />
        </g>
      )
    }
    case 'bar': {
      const c = resolve(p.at, sk)
      // 옆에서 본 철봉 단면: 손 위에 겹쳐도 보이게 테두리
      return <circle cx={c[0]} cy={-c[1]} r={3.4} strokeWidth={1.4} className="fill-slate-500 stroke-surface-2 dark:fill-slate-400" />
    }
    case 'hbar': {
      const c = resolve(p.at, sk)
      const l = (p.len ?? 60) / 2
      return (
        <g className="text-slate-500 dark:text-slate-400">
          <line x1={c[0] - l} x2={c[0] + l} y1={-c[1]} y2={-c[1]} stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" />
          {p.plates && [-1, 1].map((s) => <rect key={s} x={c[0] + s * (l - 3) - 2} y={-c[1] - 8} width={4} height={16} rx={1.2} fill="currentColor" />)}
        </g>
      )
    }
    case 'db': {
      const c = resolve(p.at, sk)
      const r = p.r ?? 4.3
      if (p.angle == null) return <circle cx={c[0]} cy={-c[1]} r={r} className="fill-slate-500 stroke-surface dark:fill-slate-400" strokeWidth={0.8} />
      const ang = p.angle === 'obj' ? sk.obj : p.angle
      // end: 손잡이 끝을 쥔 해머 그립 (한쪽 끝에만 원판)
      const e1 = add(c, mul(dir(ang), p.end ? 10 : 5))
      const e2 = p.end ? c : sub(c, mul(dir(ang), 5))
      return (
        <g className="text-slate-500 dark:text-slate-400">
          <Line a={e1} b={e2} w={2.2} />
          <circle cx={e1[0]} cy={-e1[1]} r={r * 0.8} fill="currentColor" />
          {!p.end && <circle cx={e2[0]} cy={-e2[1]} r={r * 0.8} fill="currentColor" />}
        </g>
      )
    }
    case 'pad': {
      const a = resolve(p.a, sk)
      const b = resolve(p.b, sk)
      return <Line a={a} b={b} w={p.w ?? 5} className="text-slate-300 dark:text-slate-600" />
    }
    case 'line': {
      const a = resolve(p.a, sk)
      const b = resolve(p.b, sk)
      const s = p.s ?? 'cable'
      const style = { cable: { w: 1.1, c: 'text-slate-400' }, band: { w: 2, c: 'text-amber-500' }, post: { w: 3, c: 'text-slate-300 dark:text-slate-600' }, strap: { w: 1.4, c: 'text-slate-400' } }[s]
      return <Line a={a} b={b} w={style.w} className={style.c} />
    }
    case 'ring': {
      const c = resolve(p.at, sk)
      return <circle cx={c[0]} cy={-c[1]} r={p.r} fill="none" strokeWidth={p.w ?? 2.4} className="stroke-slate-500 dark:stroke-slate-400" />
    }
    case 'disc': {
      const c = resolve(p.at, sk)
      return <circle cx={c[0]} cy={-c[1]} r={p.r} className="fill-slate-400 dark:fill-slate-500" />
    }
    case 'wall':
      return <line x1={p.x} x2={p.x} y1={1} y2={-(p.top ?? 110)} strokeWidth={3} strokeLinecap="round" className="stroke-slate-300 dark:stroke-slate-600" />
  }
}

/** 근육 표시 선: 마디 옆에 붙은 짧은 굵은 선 */
function musclePaths(m: Muscle, sk: Skeleton, view: Skeleton['view'], only?: 0 | 1): string[] {
  const side = m.side ?? 0
  if (m.seg === 'torso') {
    if (view === 'top') return []
    const poly: Vec[] = [sk.pelvis, sk.mid, sk.neck]
    const at = (u: number): { p: Vec; n: Vec } => {
      const seg = u < 0.5 ? 0 : 1
      const k = seg === 0 ? u / 0.5 : (u - 0.5) / 0.5
      const a = poly[seg]
      const b = poly[seg + 1]
      const d = sub(b, a)
      const ang = angleOf(d)
      return { p: add(a, mul(d, k)), n: dir(view === 'front' ? ang + 90 : ang - 90) }
    }
    const sample = (off: number) => {
      const vs: Vec[] = []
      for (let s = 0; s <= 6; s++) {
        const u = m.from + ((m.to - m.from) * s) / 6
        const { p, n } = at(Math.max(0, Math.min(1, u)))
        vs.push(add(p, mul(n, off)))
      }
      return path(vs)
    }
    if (view === 'front') return side === 0 ? [sample(0)] : [sample(6.5), sample(-6.5)]
    return [sample(side * 3.4)]
  }
  const out: string[] = []
  for (const i of [0, 1] as const) {
    if (only != null && i !== only) continue
    if (m.limb != null && m.limb !== i + 1) continue
    const [a, b] = m.seg === 'ua' ? [sk.sh[i], sk.el[i]] : m.seg === 'fa' ? [sk.el[i], sk.wr[i]] : m.seg === 'th' ? [sk.hip[i], sk.kn[i]] : [sk.kn[i], sk.an[i]]
    const d = sub(b, a)
    const ang = angleOf(d)
    const thick = m.seg === 'th' ? W.th : m.seg === 'sh' ? W.sh : m.seg === 'ua' ? W.ua : W.fa
    let n: Vec
    if (view === 'side') n = dir(ang + 90)
    else n = dir(i === 0 ? ang - 90 : ang + 90)
    const off = side * thick * 0.42
    const p1 = add(add(a, mul(d, m.from)), mul(n, off))
    const p2 = add(add(a, mul(d, m.to)), mul(n, off))
    out.push(path([p1, p2]))
  }
  return out
}

function reducedMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/** 움직이는 운동 그림. 누르면 멈춤/재생 */
export function ExerciseFigure({ spec, still, className, showLabel = true }: { spec: FigureSpec; still?: boolean; className?: string; showLabel?: boolean }) {
  const c = useMemo(() => compile(spec), [spec])
  const [playing, setPlaying] = useState(() => !still && !reducedMotion())
  const [time, setTime] = useState(0)
  const timeRef = useRef(0)
  const animated = c.spec.poses.length > 1

  useEffect(() => {
    if (!playing || !animated) return
    let raf = 0
    let last = 0
    const start = performance.now() - timeRef.current * 1000
    const tick = (now: number) => {
      if (now - last > 30) {
        last = now
        timeRef.current = (now - start) / 1000
        setTime(timeRef.current)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, animated, c])

  const frame = still || (!playing && time === 0) ? c.still : c.frame(time)
  const hasLabels = c.spec.poses.some((p) => p.label)

  if (still) return <FigureSvg c={c} frame={frame} className={className} />
  return (
    <button
      type="button"
      onClick={() => animated && setPlaying((p) => !p)}
      aria-label={playing ? '그림 멈추기' : '그림 움직이기'}
      className={cx('relative block w-full overflow-hidden rounded-2xl bg-surface-2 text-left', className)}
    >
      <div className="aspect-[16/10] w-full">
        <FigureSvg c={c} frame={frame} />
      </div>
      {showLabel && hasLabels && frame.label && (
        <span className="absolute left-3 top-2.5 rounded-full bg-surface/90 px-2.5 py-0.5 text-xs font-bold text-slate-600 shadow-sm dark:text-slate-300">{frame.label}</span>
      )}
      {animated && !playing && (
        <span className="absolute bottom-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/60 text-white">
          <IconPlay size={13} />
        </span>
      )}
    </button>
  )
}
