import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getMeta, toggleCheck, useAlive, useChecks, useDoc } from '../lib/db'
import { addDays, dayKeyOf, diffDays, formatKDate, fromISO, mondayOf, todayISO } from '../lib/dates'
import { parseLiters, timeToMinutes, verdictFor, weekInfo } from '../lib/calc'
import { createSession, saveBody } from '../lib/actions'
import { getSyncConfig } from '../lib/sync'
import { measureDayOf } from '../data/measure'
import type { BodyLog, DayType, MeasureDoc, MeasureEntry, MeasureItem, NutritionDoc, PlanBlock, RoutineDoc, SettingsDoc, SkillKey, SkillsDoc, TimelineItem } from '../lib/types'
import { DAY_LABEL, DAY_TYPE_LABEL } from '../lib/types'
import { Badge, Button, Card, Check, Chip, NumInput, Page, Sheet, cx } from '../components/ui'
import { IconChevron, IconGear, IconHistory, IconPlay, IconRun, IconTarget } from '../components/Icons'
import { RunSheet, SkillLogSheet } from '../components/Sheets'
import { MeasureSheet } from './Measure'

const KIND_STYLE: Record<PlanBlock['kind'], { tone: 'green' | 'blue' | 'violet' | 'amber' | 'slate'; label: string; emoji: string }> = {
  run: { tone: 'blue', label: '러닝', emoji: '🏃' },
  skill: { tone: 'violet', label: '기술', emoji: '🤸' },
  gym: { tone: 'green', label: '헬스장', emoji: '🏋️' },
  home: { tone: 'amber', label: '집', emoji: '🏠' },
  rest: { tone: 'slate', label: '휴식', emoji: '😌' },
}

export function itemsForDay(n: NutritionDoc, dayKey: string): TimelineItem[] {
  const dt: DayType = n.dayTypeOf[dayKey as keyof NutritionDoc['dayTypeOf']]
  return n.timeline.filter((t) => (!t.dayTypes || t.dayTypes.length === 0 || t.dayTypes.includes(dt)) && (!t.days || t.days.length === 0 || t.days.includes(dayKey as never)))
}

function nowMinutes(): number {
  const d = new Date()
  return d.getHours() * 60 + d.getMinutes()
}

/** 아직 안 한 것 중 지금 시간에 가장 가까운 항목 */
function pickNext<T>(items: T[], timeOf: (t: T) => string | undefined, isDone: (t: T) => boolean): T | undefined {
  const now = nowMinutes()
  const open = items.filter((t) => !isDone(t))
  return open.find((t) => {
    const m = timeToMinutes(timeOf(t))
    return m == null || m >= now - 60
  }) ?? open[0]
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
  const measures = useAlive(() => db.measures.toArray(), []) ?? []
  const [runOpen, setRunOpen] = useState(false)
  const [skillOpen, setSkillOpen] = useState<SkillKey | null>(null)
  const [skillPick, setSkillPick] = useState(false)
  const [measureItem, setMeasureItem] = useState<MeasureItem | null>(null)
  const [foodAll, setFoodAll] = useState(() => localStorage.getItem('food-all') === '1')

  useEffect(() => {
    try {
      localStorage.setItem('food-all', foodAll ? '1' : '0')
    } catch {
      /* 무시 */
    }
  }, [foodAll])

  const isToday = date === todayISO()
  const dayKey = dayKeyOf(date)
  const day = routine.days.find((d) => d.key === dayKey)
  const wi = weekInfo(date, settings.startDate, settings.deloadEvery)
  const dayType = nutrition.dayTypeOf[dayKey]
  const target = nutrition.targets[dayType]
  const timeline = useMemo(() => itemsForDay(nutrition, dayKey), [nutrition, dayKey])
  const supName = (id: string) => nutrition.supplements.find((s) => s.id === id)?.name.replace(/^(나우|네추렐로|스포츠리서치|닥터스베스트|잠백이)\s*/, '') ?? id

  const blocks = (day?.blocks ?? []).filter((b) => b.kind !== 'rest')
  const restBlock = day?.blocks.find((b) => b.kind === 'rest')
  const blocksDone = blocks.filter((b) => checks[`block:${b.id}`]).length
  const foodDone = timeline.filter((t) => checks[`food:${t.id}`]).length
  const kcalPlan = timeline.reduce((a, t) => a + (t.kcal ?? 0), 0)
  const kcalDone = timeline.reduce((a, t) => a + (checks[`food:${t.id}`] ? t.kcal ?? 0 : 0), 0)
  const waterGoal = (parseLiters(target.water) ?? 2.5) * 1000
  const water = body?.water ?? 0

  const nextBlock = isToday ? pickNext(blocks, (b) => b.time, (b) => !!checks[`block:${b.id}`]) : undefined
  const nextFood = isToday ? pickNext(timeline, (t) => t.time, (t) => !!checks[`food:${t.id}`]) : undefined

  // 측정 주: 오늘 잴 항목
  const latestByItem = useMemo(() => {
    const m = new Map<string, MeasureEntry>()
    for (const e of measures) {
      if (e.date < settings.startDate) continue
      const cur = m.get(e.itemId)
      if (!cur || cur.date < e.date) m.set(e.itemId, e)
    }
    return m
  }, [measures, settings.startDate])
  const todaysMeasureItems = wi.isMeasureWeek ? measure.items.filter((it) => measureDayOf(it) === dayKey) : []
  const measuredToday = todaysMeasureItems.filter((it) => latestByItem.has(it.id)).length
  const measureSchedule = measure.schedule.find((s) => s.day === dayKey)

  // 시간 순서대로 보여줄 식단 목록 (접으면 다음 것 위주로)
  const shownFood = useMemo(() => {
    if (foodAll || !isToday) return timeline
    const idx = nextFood ? timeline.indexOf(nextFood) : -1
    if (idx < 0) return timeline.slice(-3)
    return timeline.slice(Math.max(0, idx - 1), idx + 3)
  }, [foodAll, isToday, timeline, nextFood])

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
        <div className="flex items-center gap-0.5">
          <Link to="/history" aria-label="운동 기록" className="rounded-full p-2 text-slate-500 active:bg-slate-200 dark:active:bg-slate-800">
            <IconHistory />
          </Link>
          <Link to="/settings" aria-label="설정" className="rounded-full p-2 text-slate-500 active:bg-slate-200 dark:active:bg-slate-800">
            <IconGear />
          </Link>
        </div>
      }
      sub={<WeekStrip date={date} onPick={setDate} routine={routine} label={wi.label} labelTone={wi.isDeload ? 'amber' : wi.isMeasureWeek || wi.beforeStart ? 'violet' : 'green'} />}
    >
      <BackupReminder />
      <ResumeBanner />

      {wi.beforeStart && (
        <Card className="border-violet-200 bg-violet-50 dark:border-violet-900 dark:bg-violet-950/40">
          <p className="text-sm font-semibold text-violet-900 dark:text-violet-200">
            📏 측정 주 시작 {formatKDate(settings.startDate)} · {diffDays(settings.startDate, date)}일 남음
          </p>
          <p className="mt-1 text-xs text-violet-800/80 dark:text-violet-300/80">측정 주에 기준값을 재고, 다음 주부터 1주차가 시작돼요.</p>
          <Button size="sm" variant="soft" className="mt-2" onClick={() => nav('/settings')}>
            시작일 바꾸기
          </Button>
        </Card>
      )}

      {wi.note && !wi.beforeStart && (
        <div className={cx('rounded-2xl px-4 py-3 text-sm leading-relaxed', wi.isDeload ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200' : 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200')}>
          {wi.note}
        </div>
      )}

      {/* 오늘 진행 요약 */}
      <Card className="p-3">
        <div className="grid grid-cols-3 gap-2">
          <Ring label="운동" done={blocksDone} total={blocks.length} color="#10b981" />
          <Ring label="식단" done={foodDone} total={timeline.length} color="#8b5cf6" />
          <Ring label="물" done={water} total={waterGoal} color="#0ea5e9" text={`${(water / 1000).toFixed(1)}L`} />
        </div>
      </Card>

      {wi.isMeasureWeek && (
        <Card>
          <div className="mb-2 flex items-center gap-2">
            <h2 className="flex-1 text-[15px] font-semibold">📏 측정 주 · 오늘 잴 것</h2>
            {todaysMeasureItems.length > 0 && <Badge tone="violet">{measuredToday}/{todaysMeasureItems.length}</Badge>}
          </div>
          {measureSchedule && <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{measureSchedule.text}</p>}
          {todaysMeasureItems.length > 0 && (
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {todaysMeasureItems.map((it) => {
                const e = latestByItem.get(it.id)
                const v = verdictFor(it, e)
                return (
                  <li key={it.id}>
                    <button type="button" className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => setMeasureItem(it)}>
                      <span className={cx('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold', e ? 'bg-violet-500 text-white' : 'border-2 border-slate-300 dark:border-slate-600')}>{e ? '✓' : ''}</span>
                      <span className="min-w-0 flex-1 text-sm">{it.name}</span>
                      <span className="shrink-0 text-xs text-slate-500">
                        {e ? (it.kind === 'bilateral' ? `${e.left}/${e.right}` : e.value) : '입력'} {e ? it.unit : ''}
                      </span>
                      {v.level === 'warn' || v.level === 'alert' ? <Badge tone={v.level === 'alert' ? 'rose' : 'amber'}>!</Badge> : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          {dayKey === 'mon' || dayKey === 'tue' || dayKey === 'fri' ? (
            <Button className="mt-2 w-full" variant="soft" onClick={() => { sessionStorage.setItem('measure-tab', 'strength'); nav('/measure') }}>
              근력 3–5RM 기록하기
            </Button>
          ) : null}
        </Card>
      )}

      {/* 컨디션 */}
      <Card>
        <div className="grid grid-cols-3 gap-2">
          <MiniField label="아침 체중" unit="kg">
            <NumInput value={body?.weight} onChange={(v) => saveBody(date, { weight: v })} placeholder="—" />
          </MiniField>
          <MiniField label="수면" unit="시간">
            <NumInput value={body?.sleep} onChange={(v) => saveBody(date, { sleep: v })} placeholder="—" />
          </MiniField>
          <MiniField label="안정시 심박" unit="bpm">
            <NumInput value={body?.rhr} onChange={(v) => saveBody(date, { rhr: v })} placeholder="—" />
          </MiniField>
        </div>
        <div className="mt-3 flex items-center gap-1.5">
          <span className="w-12 shrink-0 text-[11px] font-semibold text-slate-500">컨디션</span>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`컨디션 ${n}`}
              onClick={() => saveBody(date, { condition: body?.condition === n ? undefined : n })}
              className={cx('flex h-10 flex-1 items-center justify-center rounded-xl text-xl transition', body?.condition === n ? 'bg-emerald-100 ring-2 ring-emerald-500 dark:bg-emerald-950' : 'bg-slate-50 grayscale-[60%] dark:bg-slate-950/60')}
            >
              {['😫', '😕', '🙂', '😀', '🔥'][n - 1]}
            </button>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-1.5">
          <span className="w-12 shrink-0 text-[11px] font-semibold text-slate-500">물</span>
          <div className="relative h-10 flex-1 overflow-hidden rounded-xl bg-sky-50 dark:bg-sky-950/40">
            <div className="absolute inset-y-0 left-0 bg-sky-400/40 transition-all" style={{ width: `${Math.min(100, (water / waterGoal) * 100)}%` }} />
            <div className="relative flex h-full items-center justify-center text-sm font-bold text-sky-800 tabular-nums dark:text-sky-200">
              {(water / 1000).toFixed(2)}L <span className="ml-1 text-xs font-medium opacity-70">/ {target.water}</span>
            </div>
          </div>
          <button type="button" className="h-10 rounded-xl bg-sky-500 px-3 text-sm font-bold text-white active:bg-sky-600" onClick={() => saveBody(date, { water: water + 250 })}>
            +250
          </button>
          <button type="button" className="h-10 rounded-xl bg-sky-100 px-2.5 text-sm font-bold text-sky-700 active:bg-sky-200 dark:bg-sky-950 dark:text-sky-300" onClick={() => saveBody(date, { water: water + 500 })}>
            +500
          </button>
          {water > 0 && (
            <button type="button" aria-label="물 250ml 빼기" className="h-10 rounded-xl px-2 text-sm text-slate-400" onClick={() => saveBody(date, { water: Math.max(0, water - 250) })}>
              −
            </button>
          )}
        </div>
      </Card>

      {/* 운동 */}
      <div className="flex items-end gap-2 pt-1">
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold">🏋️ 오늘 운동</h2>
          <p className="text-xs text-slate-500">{day?.summary}</p>
        </div>
      </div>
      {wi.isMeasureWeek && <p className="-mt-1 text-xs text-slate-500">측정 주에는 루틴 대신 측정을 해요. 아래는 다음 주부터의 루틴이에요.</p>}
      {restBlock && blocks.length === 0 && (
        <Card>
          <p className="text-sm font-semibold">😌 {restBlock.title}</p>
          {restBlock.note && <p className="mt-1 text-xs text-slate-500">{restBlock.note}</p>}
        </Card>
      )}
      {restBlock && blocks.length > 0 && restBlock.note && <p className="text-xs text-slate-500">😌 {restBlock.title}: {restBlock.note}</p>}

      {blocks.map((b) => {
        const done = !!checks[`block:${b.id}`]
        const ses = sessions.find((s) => s.blockId === b.id)
        const style = KIND_STYLE[b.kind]
        const loggable = b.exercises.some((e) => e.track !== 'check')
        const isNext = nextBlock?.id === b.id
        const homeDone = b.kind === 'home' ? b.exercises.filter((e) => checks[`ex:${e.id}`]).length : 0
        return (
          <Card key={b.id} className={cx(done && 'opacity-60', isNext && !done && 'ring-2 ring-emerald-400 dark:ring-emerald-600')}>
            <div className="flex items-start gap-3">
              <Check checked={done} onChange={() => toggleCheck(date, `block:${b.id}`)} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={style.tone}>
                    {style.emoji} {style.label}
                  </Badge>
                  {b.time && <span className="text-xs font-medium text-slate-400">{b.time}</span>}
                  {isNext && !done && <Badge tone="green">다음</Badge>}
                  {ses?.finishedAt && <Badge tone="green">기록 완료</Badge>}
                  {ses && !ses.finishedAt && <Badge tone="amber">기록 중</Badge>}
                  {b.kind === 'home' && <span className="ml-auto text-xs text-slate-400">{homeDone}/{b.exercises.length}</span>}
                </div>
                <h3 className={cx('mt-1 font-semibold', done && 'line-through')}>{b.title}</h3>
                {b.note && <p className="mt-1 text-xs leading-relaxed text-slate-500">{b.note}</p>}
                {wi.isDeload && b.kind !== 'run' && <p className="mt-1 text-xs font-semibold text-amber-600">디로드: 세트 절반, 강도 유지</p>}
              </div>
            </div>

            {b.kind === 'home' ? (
              <ul className="mt-3 space-y-1.5">
                {b.exercises.map((ex) => {
                  const k = `ex:${ex.id}`
                  return (
                    <li key={ex.id} className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-950/50" onClick={() => toggleCheck(date, k)}>
                      <Check size={22} checked={!!checks[k]} onChange={() => toggleCheck(date, k)} />
                      <div className="min-w-0 flex-1">
                        <div className={cx('text-sm font-medium', checks[k] && 'text-slate-400 line-through')}>{ex.name}</div>
                        <div className="text-xs text-slate-500">{ex.prescription}</div>
                      </div>
                      {ex.skill && (
                        <Button
                          size="sm"
                          variant="soft"
                          onClick={(ev) => {
                            ev.stopPropagation()
                            setSkillOpen(ex.skill!)
                          }}
                        >
                          기록
                        </Button>
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : (
              <>
                <ul className="mt-3 space-y-1">
                  {b.exercises
                    .filter((e) => !e.isWarmup)
                    .map((ex) => (
                      <li key={ex.id} className="flex items-baseline gap-2 text-sm">
                        <span className="w-4 shrink-0 text-center text-[11px] font-bold text-emerald-500">{ex.group ?? '•'}</span>
                        <span className={cx('min-w-0 flex-1 truncate', ex.optional && 'text-slate-400')}>{ex.name}</span>
                        <span className="max-w-[45%] shrink-0 truncate text-right text-xs text-slate-500">{ex.prescription.split(',')[0]}</span>
                      </li>
                    ))}
                </ul>
                <div className="mt-3 flex gap-2">
                  {b.kind === 'run' ? (
                    <Button className="flex-1" variant={isNext ? 'primary' : 'soft'} onClick={() => setRunOpen(true)}>
                      <IconRun size={18} /> 러닝 기록
                    </Button>
                  ) : loggable ? (
                    <Button className="flex-1" variant={ses?.finishedAt ? 'soft' : 'primary'} onClick={() => startBlock(b)}>
                      <IconPlay size={16} /> {ses ? (ses.finishedAt ? '기록 보기' : '이어서 기록') : '기록 시작'}
                    </Button>
                  ) : null}
                </div>
              </>
            )}
          </Card>
        )
      })}

      {/* 빠른 기록 */}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="soft" onClick={() => setRunOpen(true)}>
          <IconRun size={18} /> 러닝 기록
        </Button>
        <Button variant="soft" onClick={() => setSkillPick(true)}>
          <IconTarget size={18} /> 기술 기록
        </Button>
      </div>

      {/* 식단 */}
      <div className="flex items-end gap-2 pt-1">
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold">🍚 식단 · 영양제</h2>
          <p className="text-xs text-slate-500">{nutrition.dayNotes[dayKey]}</p>
        </div>
        <Badge tone="slate">{DAY_TYPE_LABEL[dayType]}</Badge>
      </div>
      <Card className="p-0">
        <div className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-100 text-center dark:divide-slate-800 dark:border-slate-800">
          <div className="px-2 py-2.5">
            <div className="text-[11px] text-slate-500">체크한 열량</div>
            <div className="text-sm font-bold tabular-nums">
              {kcalDone.toLocaleString()}
              <span className="text-xs font-medium text-slate-400">/{kcalPlan.toLocaleString()}</span>
            </div>
          </div>
          <div className="px-2 py-2.5">
            <div className="text-[11px] text-slate-500">목표 열량</div>
            <div className="text-sm font-bold">{target.kcal.replace('약 ', '')}</div>
          </div>
          <div className="px-2 py-2.5">
            <div className="text-[11px] text-slate-500">단백질</div>
            <div className="text-sm font-bold">{target.protein.replace('약 ', '')}</div>
          </div>
        </div>
        <ul className="divide-y divide-slate-100 px-4 dark:divide-slate-800">
          {shownFood.map((t) => {
            const k = `food:${t.id}`
            const on = !!checks[k]
            const isNext = nextFood?.id === t.id
            return (
              <li key={t.id} className={cx('-mx-4 flex items-start gap-3 px-4 py-3', isNext && !on && 'bg-violet-50/70 dark:bg-violet-950/30')} onClick={() => toggleCheck(date, k)}>
                <Check size={24} checked={on} onChange={() => toggleCheck(date, k)} />
                <div className="w-14 shrink-0 pt-0.5">
                  <div className={cx('text-xs font-bold tabular-nums', isNext && !on ? 'text-violet-600 dark:text-violet-300' : 'text-slate-400')}>{t.time}</div>
                  {isNext && !on && <div className="text-[10px] font-semibold text-violet-500">다음</div>}
                </div>
                <div className="min-w-0 flex-1">
                  <div className={cx('text-sm font-semibold', on && 'text-slate-400 line-through')}>
                    {t.title}
                    {t.kcal ? <span className="ml-1 text-xs font-normal text-slate-400">{t.kcal}kcal</span> : null}
                  </div>
                  {t.detail && <div className={cx('text-xs leading-relaxed', on ? 'text-slate-400' : 'text-slate-500')}>{t.detail}</div>}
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
        {isToday && timeline.length > shownFood.length && !foodAll && (
          <button type="button" className="w-full border-t border-slate-100 py-2.5 text-sm font-semibold text-emerald-600 dark:border-slate-800 dark:text-emerald-400" onClick={() => setFoodAll(true)}>
            전체 보기 ({timeline.length}개)
          </button>
        )}
        {isToday && foodAll && (
          <button type="button" className="w-full border-t border-slate-100 py-2.5 text-sm font-semibold text-slate-500 dark:border-slate-800" onClick={() => setFoodAll(false)}>
            지금 할 것만 보기
          </button>
        )}
      </Card>

      <RunSheet open={runOpen} onClose={() => setRunOpen(false)} date={date} defaultType={dayKey === 'mon' && wi.week >= 5 ? '역치' : '이지런'} />
      {skillOpen && <SkillLogSheet open={!!skillOpen} onClose={() => setSkillOpen(null)} skill={skillOpen} date={date} />}
      <SkillPicker open={skillPick} onClose={() => setSkillPick(false)} onPick={(k) => { setSkillPick(false); setSkillOpen(k) }} />
      {measureItem && <MeasureSheet item={measureItem} entries={measures.filter((m) => m.itemId === measureItem.id)} onClose={() => setMeasureItem(null)} />}
    </Page>
  )
}

function MiniField({ label, unit, children }: { label: string; unit: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-[11px] font-semibold text-slate-500">
        <span>{label}</span>
        <span className="font-normal text-slate-400">{unit}</span>
      </div>
      {children}
    </div>
  )
}

function Ring({ label, done, total, color, text }: { label: string; done: number; total: number; color: string; text?: string }) {
  const pct = total > 0 ? Math.min(1, done / total) : 0
  const r = 22
  const c = 2 * Math.PI * r
  return (
    <div className="flex items-center gap-2">
      <svg width={52} height={52} viewBox="0 0 52 52" className="shrink-0 -rotate-90">
        <circle cx={26} cy={26} r={r} fill="none" stroke="currentColor" strokeWidth={6} className="text-slate-100 dark:text-slate-800" />
        <circle cx={26} cy={26} r={r} fill="none" stroke={color} strokeWidth={6} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} className="transition-all duration-500" />
      </svg>
      <div className="min-w-0">
        <div className="truncate text-[11px] font-medium text-slate-500">{label}</div>
        <div className="text-sm font-bold tabular-nums">{text ?? `${done}/${total}`}</div>
      </div>
    </div>
  )
}

function WeekStrip({ date, onPick, routine, label, labelTone }: { date: string; onPick: (d: string) => void; routine: RoutineDoc; label: string; labelTone: 'amber' | 'violet' | 'green' }) {
  const mon = mondayOf(date)
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i))
  const sun = days[6]
  const weekChecks = useLiveQuery(() => db.checks.where('date').between(mon, sun, true, true).toArray(), [mon, sun]) ?? []
  const today = todayISO()

  function status(d: string): 'none' | 'part' | 'full' | 'rest' {
    const key = dayKeyOf(d)
    const blocks = routine.days.find((x) => x.key === key)?.blocks.filter((b) => b.kind !== 'rest') ?? []
    if (blocks.length === 0) return 'rest'
    const done = blocks.filter((b) => weekChecks.some((c) => c.date === d && c.key === `block:${b.id}` && c.done && !c.deleted)).length
    if (done === 0) return 'none'
    return done >= blocks.length ? 'full' : 'part'
  }

  return (
    <div>
      <div className="mb-1.5 flex items-center gap-2">
        <button type="button" aria-label="지난주" onClick={() => onPick(addDays(date, -7))} className="rounded-full p-1 text-slate-400 active:bg-slate-200 dark:active:bg-slate-800">
          <IconChevron size={16} className="rotate-180" />
        </button>
        <span className="text-sm font-medium text-slate-500">
          {fromISO(mon).getMonth() + 1}월 {fromISO(mon).getDate()}일 주
        </span>
        <button type="button" aria-label="다음 주" onClick={() => onPick(addDays(date, 7))} className="rounded-full p-1 text-slate-400 active:bg-slate-200 dark:active:bg-slate-800">
          <IconChevron size={16} />
        </button>
        {date !== today && (
          <Chip className="px-2 py-0.5 text-xs" onClick={() => onPick(today)}>
            오늘로
          </Chip>
        )}
        <span className="ml-auto">
          <Badge tone={labelTone}>{label}</Badge>
        </span>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const st = status(d)
          const sel = d === date
          const isT = d === today
          return (
            <button
              key={d}
              type="button"
              onClick={() => onPick(d)}
              className={cx(
                'flex flex-col items-center rounded-xl py-1.5 transition',
                sel ? 'bg-slate-900 text-white dark:bg-emerald-500 dark:text-slate-950' : 'text-slate-600 dark:text-slate-300',
              )}
            >
              <span className={cx('text-[10px] font-semibold', !sel && (isT ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'))}>{DAY_LABEL[dayKeyOf(d)]}</span>
              <span className="text-[15px] font-bold tabular-nums">{fromISO(d).getDate()}</span>
              <span
                className={cx(
                  'mt-0.5 h-1.5 w-1.5 rounded-full',
                  st === 'full' && 'bg-emerald-500',
                  st === 'part' && 'bg-amber-400',
                  st === 'none' && (sel ? 'bg-white/40' : 'bg-slate-300 dark:bg-slate-700'),
                  st === 'rest' && 'bg-transparent',
                )}
              />
            </button>
          )
        })}
      </div>
    </div>
  )
}

function SkillPicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (k: SkillKey) => void }) {
  const skills = useDoc<SkillsDoc>('skills')
  return (
    <Sheet open={open} onClose={onClose} title="어떤 기술을 기록할까요?">
      <div className="grid grid-cols-2 gap-2">
        {skills.skills.map((s) => {
          const stage = s.stages.find((x) => x.id === skills.current[s.key])
          return (
            <button key={s.key} type="button" onClick={() => onPick(s.key)} className="rounded-2xl border border-slate-200 bg-white p-3 text-left active:scale-[0.98] dark:border-slate-800 dark:bg-slate-900">
              <div className="font-semibold">{s.name}</div>
              <div className="text-xs text-emerald-600 dark:text-emerald-400">{stage?.name}</div>
            </button>
          )
        })}
      </div>
    </Sheet>
  )
}

/** 끝내지 않은 운동 기록이 있으면 이어서 하기 */
function ResumeBanner() {
  const nav = useNavigate()
  const open = useLiveQuery(() => db.sessions.filter((s) => !s.finishedAt && !s.deleted).toArray(), []) ?? []
  const recent = open.filter((s) => Date.now() - s.startedAt < 12 * 3600_000).sort((a, b) => b.startedAt - a.startedAt)[0]
  if (!recent) return null
  const work = recent.entries.filter((e) => !e.isWarmup && e.track !== 'check')
  const done = work.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0)
  const total = work.reduce((a, e) => a + e.sets.length, 0)
  return (
    <button type="button" onClick={() => nav(`/session/${recent.id}`)} className="flex w-full items-center gap-3 rounded-2xl bg-emerald-500 px-4 py-3 text-left text-white shadow-sm active:bg-emerald-600 dark:text-slate-950">
      <IconPlay size={18} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold">기록 중: {recent.title}</span>
        <span className="block text-xs opacity-90">
          {done}/{total} 세트 · 눌러서 이어서 하기
        </span>
      </span>
      <IconChevron size={18} />
    </button>
  )
}

function BackupReminder() {
  const [show, setShow] = useState(false)
  const nav = useNavigate()
  const count = useLiveQuery(() => db.sessions.count(), []) ?? 0
  useEffect(() => {
    if (getSyncConfig() || count < 3) {
      setShow(false)
      return
    }
    void getMeta<number>('lastBackupAt', 0).then((t) => setShow(Date.now() - t > 14 * 86_400_000))
  }, [count])
  if (!show) return null
  return (
    <button type="button" onClick={() => nav('/settings')} className="w-full rounded-2xl bg-amber-50 px-4 py-3 text-left text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
      💾 백업한 지 2주가 넘었어요. 설정에서 백업하거나 동기화를 켜 두세요 ›
    </button>
  )
}
