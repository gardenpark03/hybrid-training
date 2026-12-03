import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { db, toggleCheck, useAlive, useChecks, useDoc } from '../lib/db'
import { addDays, dayKeyOf, diffDays, formatKDate, todayISO } from '../lib/dates'
import { weekInfo } from '../lib/calc'
import { createSession, saveBody } from '../lib/actions'
import type { BodyLog, DayType, MeasureDoc, NutritionDoc, PlanBlock, RoutineDoc, SettingsDoc, SkillKey, TimelineItem } from '../lib/types'
import { DAY_TYPE_LABEL } from '../lib/types'
import { Badge, Button, Card, Check, Chip, NumInput, Page, SectionTitle, cx } from '../components/ui'
import { IconBack, IconChevron, IconGear, IconHistory, IconPlay, IconRun } from '../components/Icons'
import { RunSheet, SkillLogSheet } from '../components/Sheets'

const KIND_STYLE: Record<PlanBlock['kind'], { tone: 'green' | 'blue' | 'violet' | 'amber' | 'slate'; label: string }> = {
  run: { tone: 'blue', label: '러닝' },
  skill: { tone: 'violet', label: '기술' },
  gym: { tone: 'green', label: '헬스장' },
  home: { tone: 'amber', label: '집' },
  rest: { tone: 'slate', label: '휴식' },
}

export function itemsForDay(n: NutritionDoc, dayKey: string): TimelineItem[] {
  const dt: DayType = n.dayTypeOf[dayKey as keyof NutritionDoc['dayTypeOf']]
  return n.timeline.filter((t) => (!t.dayTypes || t.dayTypes.length === 0 || t.dayTypes.includes(dt)) && (!t.days || t.days.length === 0 || t.days.includes(dayKey as never)))
}

export default function TodayPage() {
  const [date, setDate] = useState(todayISO())
  const nav = useNavigate()
  const settings = useDoc<SettingsDoc>('settings')
  const routine = useDoc<RoutineDoc>('routine')
  const nutrition = useDoc<NutritionDoc>('nutrition')
  const measure = useDoc<MeasureDoc>('measure')
  const checks = useChecks(date)
  const sessions = useAlive(() => db.sessions.where('date').equals(date).toArray(), [date]) ?? []
  const body = useAlive(() => db.bodyLogs.where('date').equals(date).toArray(), [date])?.[0] as BodyLog | undefined
  const measuredIds = useAlive(() => db.measures.toArray(), [])
  const [runOpen, setRunOpen] = useState(false)
  const [skillOpen, setSkillOpen] = useState<SkillKey | null>(null)

  const isToday = date === todayISO()
  const dayKey = dayKeyOf(date)
  const day = routine.days.find((d) => d.key === dayKey)
  const wi = weekInfo(date, settings.startDate, settings.deloadEvery)
  const dayType = nutrition.dayTypeOf[dayKey]
  const timeline = useMemo(() => itemsForDay(nutrition, dayKey), [nutrition, dayKey])
  const supName = (id: string) => nutrition.supplements.find((s) => s.id === id)?.name.replace(/^(나우|네추렐로|스포츠리서치|닥터스베스트|잠백이)\s*/, '') ?? id

  const kcalPlan = timeline.reduce((a, t) => a + (t.kcal ?? 0), 0)
  const kcalDone = timeline.reduce((a, t) => a + (checks[`food:${t.id}`] ? t.kcal ?? 0 : 0), 0)
  const foodDone = timeline.filter((t) => checks[`food:${t.id}`]).length

  const measureSchedule = measure.schedule.find((s) => s.day === dayKey)
  const measuredCount = new Set((measuredIds ?? []).filter((m) => m.date >= settings.startDate).map((m) => m.itemId)).size

  async function startBlock(block: PlanBlock) {
    if (!day) return
    const existing = sessions.find((s) => s.blockId === block.id)
    if (existing) {
      nav(`/session/${existing.id}`)
      return
    }
    const s = await createSession(date, day, block, wi)
    nav(`/session/${s.id}`)
  }

  return (
    <Page
      title={isToday ? '오늘' : formatKDate(date)}
      right={
        <div className="flex items-center gap-1">
          <Link to="/history" aria-label="운동 기록" className="rounded-full p-2 text-slate-500 active:bg-slate-200 dark:active:bg-slate-800">
            <IconHistory />
          </Link>
          <Link to="/settings" aria-label="설정" className="rounded-full p-2 text-slate-500 active:bg-slate-200 dark:active:bg-slate-800">
            <IconGear />
          </Link>
        </div>
      }
      sub={
        <div className="flex items-center gap-2">
          <button type="button" aria-label="전날" onClick={() => setDate(addDays(date, -1))} className="rounded-full p-1 text-slate-400 active:bg-slate-200 dark:active:bg-slate-800">
            <IconBack size={18} />
          </button>
          <span className="text-sm font-medium text-slate-500">{formatKDate(date, true)}</span>
          <button type="button" aria-label="다음날" onClick={() => setDate(addDays(date, 1))} className="rounded-full p-1 text-slate-400 active:bg-slate-200 dark:active:bg-slate-800">
            <IconChevron size={18} />
          </button>
          {!isToday && (
            <button type="button" onClick={() => setDate(todayISO())} className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              오늘로
            </button>
          )}
          <span className="ml-auto">
            <Badge tone={wi.isDeload ? 'amber' : wi.isMeasureWeek ? 'violet' : 'green'}>{wi.label}</Badge>
          </span>
        </div>
      }
    >
      {wi.beforeStart && (
        <Card className="border-violet-200 bg-violet-50 dark:border-violet-900 dark:bg-violet-950/40">
          <p className="text-sm font-semibold text-violet-900 dark:text-violet-200">
            📏 측정 주 시작: {formatKDate(settings.startDate)} · {diffDays(settings.startDate, date)}일 남음
          </p>
          <p className="mt-1 text-xs text-violet-800/80 dark:text-violet-300/80">측정 주에 기준값을 재고, 다음 주부터 1주차가 시작돼요. 날짜는 설정에서 바꿀 수 있어요.</p>
          <Button size="sm" variant="soft" className="mt-2" onClick={() => nav('/settings')}>
            시작일 바꾸기
          </Button>
        </Card>
      )}

      {wi.note && !wi.beforeStart && (
        <div className={cx('rounded-2xl px-4 py-3 text-sm', wi.isDeload ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200' : 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200')}>
          {wi.note}
        </div>
      )}

      {wi.isMeasureWeek && measureSchedule && (
        <Card>
          <SectionTitle right={<Badge tone="violet">{measuredCount}/{measure.items.length} 항목</Badge>}>📏 측정 주 · 오늘 잴 것</SectionTitle>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{measureSchedule.text}</p>
          <Button className="mt-3 w-full" variant="soft" onClick={() => nav('/measure')}>
            측정 기록하러 가기
          </Button>
        </Card>
      )}

      <Card>
        <SectionTitle>컨디션</SectionTitle>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <div className="mb-1 text-[11px] font-semibold text-slate-500">아침 체중 (kg)</div>
            <NumInput value={body?.weight} onChange={(v) => saveBody(date, { weight: v })} placeholder="kg" />
          </div>
          <div>
            <div className="mb-1 text-[11px] font-semibold text-slate-500">수면 (시간)</div>
            <NumInput value={body?.sleep} onChange={(v) => saveBody(date, { sleep: v })} placeholder="시간" />
          </div>
          <div>
            <div className="mb-1 text-[11px] font-semibold text-slate-500">안정시 심박</div>
            <NumInput value={body?.rhr} onChange={(v) => saveBody(date, { rhr: v })} placeholder="bpm" />
          </div>
        </div>
        <div className="mt-3 flex items-center gap-1.5">
          <span className="mr-1 text-[11px] font-semibold text-slate-500">컨디션</span>
          {[1, 2, 3, 4, 5].map((n) => (
            <Chip key={n} active={body?.condition === n} onClick={() => saveBody(date, { condition: body?.condition === n ? undefined : n })}>
              {['😫', '😕', '🙂', '😀', '🔥'][n - 1]}
            </Chip>
          ))}
        </div>
      </Card>

      <div>
        <SectionTitle>🏋️ 오늘 운동</SectionTitle>
        <p className="-mt-1 text-xs text-slate-500">{day?.summary}</p>
      </div>
      {wi.isMeasureWeek && <p className="-mt-1 text-xs text-slate-500">측정 주에는 루틴 대신 측정을 해요. 아래는 다음 주부터의 루틴이에요.</p>}
      {day?.blocks.map((b) => {
        const done = !!checks[`block:${b.id}`]
        const ses = sessions.find((s) => s.blockId === b.id)
        const style = KIND_STYLE[b.kind]
        const loggable = b.exercises.some((e) => e.track !== 'check')
        return (
          <Card key={b.id} className={cx(done && 'opacity-70')}>
            <div className="flex items-start gap-3">
              <Check checked={done} onChange={() => toggleCheck(date, `block:${b.id}`)} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={style.tone}>{style.label}</Badge>
                  {b.time && <span className="text-xs text-slate-400">{b.time}</span>}
                  {ses?.finishedAt && <Badge tone="green">기록 완료</Badge>}
                  {ses && !ses.finishedAt && <Badge tone="amber">기록 중</Badge>}
                </div>
                <h3 className={cx('mt-1 font-semibold', done && 'line-through')}>{b.title}</h3>
                {b.note && <p className="mt-1 text-xs leading-relaxed text-slate-500">{b.note}</p>}
                {wi.isDeload && b.kind !== 'rest' && b.kind !== 'run' && <p className="mt-1 text-xs font-semibold text-amber-600">디로드: 세트 절반, 강도 유지</p>}
              </div>
            </div>

            {b.kind === 'home' ? (
              <ul className="mt-3 space-y-1.5">
                {b.exercises.map((ex) => {
                  const k = `ex:${ex.id}`
                  return (
                    <li key={ex.id} className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-950/50">
                      <Check size={22} checked={!!checks[k]} onChange={() => toggleCheck(date, k)} />
                      <div className="min-w-0 flex-1">
                        <div className={cx('text-sm font-medium', checks[k] && 'text-slate-400 line-through')}>{ex.name}</div>
                        <div className="text-xs text-slate-500">{ex.prescription}</div>
                      </div>
                      {ex.skill && (
                        <Button size="sm" variant="soft" onClick={() => setSkillOpen(ex.skill!)}>
                          기록
                        </Button>
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : b.kind === 'rest' ? null : (
              <>
                <ul className="mt-3 space-y-1">
                  {b.exercises
                    .filter((e) => !e.isWarmup)
                    .map((ex) => (
                      <li key={ex.id} className="flex items-baseline gap-2 text-sm">
                        <span className="w-4 shrink-0 text-center text-[11px] font-bold text-emerald-500">{ex.group ?? '•'}</span>
                        <span className="min-w-0 flex-1 truncate">{ex.name}</span>
                        <span className="max-w-[45%] shrink-0 truncate text-right text-xs text-slate-500">{ex.prescription.split(',')[0]}</span>
                      </li>
                    ))}
                </ul>
                <div className="mt-3 flex gap-2">
                  {b.kind === 'run' ? (
                    <Button className="flex-1" variant="soft" onClick={() => setRunOpen(true)}>
                      <IconRun size={18} /> 러닝 기록
                    </Button>
                  ) : loggable ? (
                    <Button className="flex-1" onClick={() => startBlock(b)}>
                      <IconPlay size={16} /> {ses ? (ses.finishedAt ? '기록 보기' : '이어서 기록') : '기록 시작'}
                    </Button>
                  ) : null}
                </div>
              </>
            )}
          </Card>
        )
      })}

      <SectionTitle right={<Badge tone="slate">{DAY_TYPE_LABEL[dayType]}</Badge>}>🍚 식단 · 영양제</SectionTitle>
      <Card>
        <div className="mb-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-slate-50 py-2 dark:bg-slate-950/60">
            <div className="text-[11px] text-slate-500">체크한 열량</div>
            <div className="font-bold tabular-nums">
              {kcalDone}
              <span className="text-xs font-medium text-slate-400">/{kcalPlan}</span>
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 py-2 dark:bg-slate-950/60">
            <div className="text-[11px] text-slate-500">목표</div>
            <div className="text-sm font-bold">{nutrition.targets[dayType].kcal.replace('약 ', '')}</div>
          </div>
          <div className="rounded-xl bg-slate-50 py-2 dark:bg-slate-950/60">
            <div className="text-[11px] text-slate-500">단백질 · 물</div>
            <div className="text-sm font-bold">
              {nutrition.targets[dayType].protein.replace('약 ', '')} · {nutrition.targets[dayType].water}
            </div>
          </div>
        </div>
        <p className="mb-3 text-xs text-slate-500">{nutrition.dayNotes[dayKey]}</p>
        <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${timeline.length ? (foodDone / timeline.length) * 100 : 0}%` }} />
        </div>
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {timeline.map((t) => {
            const k = `food:${t.id}`
            const on = !!checks[k]
            return (
              <li key={t.id} className="flex items-start gap-3 py-2.5" onClick={() => toggleCheck(date, k)}>
                <Check size={22} checked={on} onChange={() => toggleCheck(date, k)} />
                <div className="w-14 shrink-0 pt-0.5 text-xs font-semibold tabular-nums text-slate-400">{t.time}</div>
                <div className="min-w-0 flex-1">
                  <div className={cx('text-sm font-semibold', on && 'text-slate-400 line-through')}>
                    {t.title}
                    {t.kcal ? <span className="ml-1 text-xs font-normal text-slate-400">{t.kcal}kcal</span> : null}
                  </div>
                  {t.detail && <div className="text-xs leading-relaxed text-slate-500">{t.detail}</div>}
                  {t.supplements && t.supplements.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {t.supplements.map((s) => (
                        <Badge key={s} tone="violet">
                          💊 {supName(s)}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </Card>

      <RunSheet open={runOpen} onClose={() => setRunOpen(false)} date={date} defaultType={dayKey === 'mon' && wi.week >= 5 ? '역치' : '이지런'} />
      {skillOpen && <SkillLogSheet open={!!skillOpen} onClose={() => setSkillOpen(null)} skill={skillOpen} date={date} />}
    </Page>
  )
}
