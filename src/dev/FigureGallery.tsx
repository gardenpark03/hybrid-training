import { useMemo } from 'react'
import { FIGURES } from '../data/figures'
import { FigureSvg } from '../components/ExerciseFigure'
import { compile, solve } from '../lib/figure'

/** 개발용: 모든 동작 그림의 자세(키프레임)를 한눈에 */
export default function FigureGallery() {
  const filter = new URLSearchParams(location.hash.split('?')[1] ?? '').get('only')
  const list = Object.entries(FIGURES).filter(([k]) => !filter || filter.split(',').includes(k))
  return (
    <div className="space-y-1 p-1">
      {list.map(([k, f]) => (
        <Row key={k} name={k} spec={f} />
      ))}
    </div>
  )
}

function Row({ name, spec }: { name: string; spec: (typeof FIGURES)[string] }) {
  const c = useMemo(() => compile(spec), [spec])
  return (
    <div className="flex items-center gap-1 rounded-lg bg-surface p-1" data-fig={name}>
      <div className="w-16 shrink-0 text-[10px] font-bold">{name}</div>
      {spec.poses.map((p, i) => (
        <div key={i} className="aspect-[16/10] w-40 shrink-0 rounded bg-surface-2">
          <FigureSvg c={c} frame={{ sk: solve(p, spec) }} />
        </div>
      ))}
    </div>
  )
}
