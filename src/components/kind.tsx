import type { BlockKind } from '../lib/types'
import { IconDumbbell, IconGymnast, IconHome, IconMoon, IconRun } from './Icons'
import { cx } from './ui'

export const KIND: Record<BlockKind, { label: string; Icon: typeof IconRun; tile: string; ring: string; dot: string; text: string; check: 'emerald' | 'violet' | 'amber' | 'sky' }> = {
  run: { label: '러닝', Icon: IconRun, tile: 'bg-sky-500/12 text-sky-600 dark:bg-sky-400/15 dark:text-sky-300', ring: 'ring-2 ring-sky-400/70', dot: 'bg-sky-500', text: 'text-sky-600 dark:text-sky-400', check: 'sky' },
  skill: { label: '기술', Icon: IconGymnast, tile: 'bg-violet-500/12 text-violet-600 dark:bg-violet-400/15 dark:text-violet-300', ring: 'ring-2 ring-violet-400/70', dot: 'bg-violet-500', text: 'text-violet-600 dark:text-violet-400', check: 'violet' },
  gym: { label: '헬스장', Icon: IconDumbbell, tile: 'bg-emerald-500/12 text-emerald-600 dark:bg-emerald-400/15 dark:text-emerald-300', ring: 'ring-2 ring-emerald-400/70', dot: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-400', check: 'emerald' },
  home: { label: '집', Icon: IconHome, tile: 'bg-amber-500/15 text-amber-600 dark:bg-amber-400/15 dark:text-amber-300', ring: 'ring-2 ring-amber-400/70', dot: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400', check: 'amber' },
  rest: { label: '휴식', Icon: IconMoon, tile: 'bg-slate-500/10 text-slate-500 dark:bg-white/10 dark:text-slate-300', ring: 'ring-2 ring-slate-300', dot: 'bg-slate-400', text: 'text-slate-500', check: 'emerald' },
}

export function KindTile({ kind, size = 40 }: { kind: BlockKind; size?: number }) {
  const k = KIND[kind]
  return (
    <span className={cx('flex shrink-0 items-center justify-center rounded-2xl', k.tile)} style={{ width: size, height: size }}>
      <k.Icon size={Math.round(size * 0.52)} />
    </span>
  )
}
