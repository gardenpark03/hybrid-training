import { useMemo, useState, type ReactNode } from 'react'
import { FIGURES } from '../data/figures'
import type { Guide } from '../data/guides'
import { guidesFor, normalizeName, type GuideStep, type GuideTarget } from '../lib/guide'
import { ExerciseFigure } from './ExerciseFigure'
import { IconChevron, IconInfo, IconSparkle, IconX } from './Icons'
import { Badge, Segmented, Sheet, cx } from './ui'

/** "RDL (루마니안 데드리프트)" → "RDL" */
const shortName = (name: string) => name.replace(/\s*\([^)]*\)/g, '').trim()

/**
 * 종목을 누르면 뜨는 설명: 움직이는 그림 + 무슨 운동인지 + 자세 꿀팁 + 자주 하는 실수 + 주의.
 * 그림 데이터가 커서 components/Guide.tsx 에서 처음 열 때 따로 불러옴.
 */
export default function GuideSheet({ ex, onClose }: { ex: GuideTarget; onClose: () => void }) {
  const m = useMemo(() => guidesFor(ex), [ex])
  const [sel, setSel] = useState(m.guides[0]?.key ?? '')
  const g = m.guides.find((x) => x.key === sel) ?? m.guides[0]
  const isSteps = !!ex.isWarmup && m.steps.length > 0

  return (
    <Sheet open onClose={onClose} title={ex.name}>
      {isSteps ? (
        <>
          {ex.note && <p className="text-sm text-amber-600 dark:text-amber-400">{ex.note}</p>}
          <Steps steps={m.steps} />
        </>
      ) : g ? (
        <>
          {m.guides.length > 1 && (
            <div className="space-y-1.5">
              <p className="text-xs text-slate-500">둘 중 하나를 골라서 해요</p>
              <Segmented value={g.key} options={m.guides.map((x) => ({ value: x.key, label: x.short ?? shortName(x.name) }))} onChange={setSel} />
            </div>
          )}
          <GuideBody key={g.key} g={g} plan={ex} />
        </>
      ) : (
        <NoGuide ex={ex} />
      )}
    </Sheet>
  )
}

function GuideBody({ g, plan, compact }: { g: Guide; plan?: GuideTarget; compact?: boolean }) {
  const fig = g.fig ? FIGURES[g.fig] : undefined
  return (
    <div className="space-y-3.5">
      {fig && (
        <div>
          <ExerciseFigure spec={fig} />
          <p className="mt-1.5 text-center text-[11px] text-slate-400">그림을 누르면 멈추고, 다시 누르면 움직여요</p>
        </div>
      )}

      <div className="space-y-2">
        {g.muscles.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {g.muscles.map((x) => (
              <Badge key={x} tone="green">
                {x}
              </Badge>
            ))}
          </div>
        )}
        <p className="text-[15px] leading-relaxed text-slate-700 dark:text-slate-200">{g.what}</p>
      </div>

      {plan && !plan.isWarmup && (plan.prescription || plan.rest || plan.note) && (
        <div className="rounded-2xl bg-surface-2 px-3.5 py-2.5">
          <div className="text-[11px] font-bold text-slate-400">내 루틴</div>
          {(plan.prescription || plan.rest) && (
            <div className="text-sm font-semibold">
              {plan.prescription}
              {plan.rest ? `${plan.prescription ? ' · ' : ''}휴식 ${plan.rest}` : ''}
            </div>
          )}
          {plan.note && <div className="mt-0.5 text-xs text-amber-600 dark:text-amber-400">{plan.note}</div>}
        </div>
      )}

      <Block title="자세 꿀팁" flat={compact}>
        <ol className="space-y-2.5">
          {g.cues.map((c, i) => (
            <li key={i} className="flex gap-2.5 text-sm leading-relaxed">
              <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-[11px] font-black text-white">{i + 1}</span>
              <span>{c}</span>
            </li>
          ))}
        </ol>
      </Block>

      {!compact && g.mistakes && g.mistakes.length > 0 && (
        <Block title="자주 하는 실수">
          <ul className="space-y-2.5">
            {g.mistakes.map((c, i) => (
              <li key={i} className="flex gap-2.5 text-sm leading-relaxed">
                <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-500/12 text-rose-600 dark:bg-rose-400/15 dark:text-rose-300">
                  <IconX size={12} strokeWidth={2.6} />
                </span>
                <span>{c}</span>
              </li>
            ))}
          </ul>
        </Block>
      )}

      {g.tip && (
        <Note tone="violet" icon={<IconSparkle size={17} />}>
          {g.tip}
        </Note>
      )}
      {g.caution && (
        <Note tone="amber" icon={<IconInfo size={17} />}>
          {g.caution}
        </Note>
      )}
    </div>
  )
}

function Block({ title, children, flat }: { title: string; children: ReactNode; flat?: boolean }) {
  return (
    <section className={flat ? '' : 'rounded-[20px] bg-surface p-4 ring-1 ring-black/[0.035] dark:ring-white/[0.06]'}>
      <h4 className="mb-2.5 text-[13px] font-bold text-slate-500 dark:text-slate-400">{title}</h4>
      {children}
    </section>
  )
}

function Note({ tone, icon, children }: { tone: 'violet' | 'amber'; icon: ReactNode; children: ReactNode }) {
  return (
    <div
      className={cx(
        'flex gap-2.5 rounded-2xl px-3.5 py-3 text-sm leading-relaxed',
        tone === 'violet' ? 'bg-violet-500/10 text-violet-900 dark:bg-violet-400/12 dark:text-violet-100' : 'bg-amber-500/12 text-amber-900 dark:bg-amber-400/12 dark:text-amber-100',
      )}
    >
      <span className={cx('mt-0.5 shrink-0', tone === 'violet' ? 'text-violet-500' : 'text-amber-500')}>{icon}</span>
      <span>{children}</span>
    </div>
  )
}

/** 워밍업·스트레칭: 순서 목록, 누르면 그 동작 설명이 펼쳐짐 */
function Steps({ steps }: { steps: GuideStep[] }) {
  const [open, setOpen] = useState(() => steps.findIndex((s) => s.guide))
  return (
    <div className="space-y-2.5">
      <p className="text-sm text-slate-500">위에서부터 순서대로 해요. 동작을 누르면 그림과 꿀팁이 나와요.</p>
      <ol className="space-y-2">
        {steps.map((s, i) => {
          const g = s.guide
          const isOpen = open === i && !!g
          // 단계 글에 이미 동작 이름이 들어 있으면 이름을 또 쓰지 않음
          const showName = g && !normalizeName(s.text).includes(normalizeName(shortName(g.name)))
          return (
            <li key={i} className="overflow-hidden rounded-[20px] bg-surface ring-1 ring-black/[0.035] dark:ring-white/[0.06]">
              <button
                type="button"
                disabled={!g}
                aria-expanded={g ? isOpen : undefined}
                onClick={() => setOpen(isOpen ? -1 : i)}
                className="flex w-full items-center gap-3 px-3.5 py-3 text-left disabled:cursor-default"
              >
                <span className={cx('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-black', isOpen ? 'bg-emerald-500 text-white' : 'bg-slate-900/[0.06] text-slate-600 dark:bg-white/[0.08] dark:text-slate-300')}>{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{s.text}</span>
                  {showName && <span className="block text-xs text-slate-400">{shortName(g.name)}</span>}
                </span>
                {g && <IconChevron size={16} className={cx('shrink-0 text-slate-400 transition-transform', isOpen ? '-rotate-90' : 'rotate-90')} />}
              </button>
              {isOpen && (
                <div className="border-t border-line px-3.5 pb-4 pt-3.5">
                  <GuideBody g={g} compact />
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function NoGuide({ ex }: { ex: GuideTarget }) {
  return (
    <div className="space-y-3">
      {(ex.prescription || ex.note) && (
        <div className="rounded-2xl bg-surface-2 px-3.5 py-2.5 text-sm">
          {ex.prescription && <div className="font-semibold">{ex.prescription}</div>}
          {ex.note && <div className="mt-0.5 text-xs text-amber-600 dark:text-amber-400">{ex.note}</div>}
        </div>
      )}
      <div className="rounded-[20px] bg-surface px-4 py-6 text-center text-sm leading-relaxed text-slate-500 ring-1 ring-black/[0.035] dark:ring-white/[0.06]">
        이 운동은 아직 설명이 없어요.
        <br />
        이름을 흔히 쓰는 이름(예: 벤치프레스, 풀업)으로 바꾸면 설명이 붙어요.
      </div>
    </div>
  )
}
