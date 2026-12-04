import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getMeta, toggleCheck, useAlive, useChecks, useDoc } from '../lib/db'
import { addDays, dayKeyOf, diffDays, formatKDate, fromISO, mondayOf, todayISO } from '../lib/dates'
import { parseLiters, timeWindowEnd, verdictFor, weekInfo } from '../lib/calc'
import { createSession, saveBody } from '../lib/actions'
import { getSyncConfig } from '../lib/sync'
import { indexChecks, itemsForDate, readiness, streakWeeks, weekProgress } from '../lib/stats'
import { measureDayOf } from '../data/measure'
import type { BodyLog, MeasureDoc, MeasureEntry, MeasureItem, NutritionDoc, PlanBlock, PlanExercise, RoutineDoc, SettingsDoc, SkillKey, SkillsDoc, TimelineItem } from '../lib/types'
import { DAY_LABEL, DAY_TYPE_LABEL } from '../lib/types'
import { Badge, Button, Card, Check, IconButton, NumInput, Page, ProgressBar, ProgressRing, SectionHeader, Sheet, cx, toast } from '../components/ui'
import { IconBars, IconBed, IconCalc, IconChevron, IconDrop, IconDumbbell, IconFlame, IconFood, IconGear, IconGymnast, IconHeart, IconInfo, IconNote, IconPill, IconPlay, IconRun, IconScale, IconStopwatch } from '../components/Icons'
import { KIND, KindTile } from '../components/kind'
import { RunSheet, SkillLogSheet } from '../components/Sheets'
import { MeasureSheet } from './Measure'
import { GuideButton, GuideSheet, type GuideTarget } from '../components/Guide'
import { hasGuide } from '../lib/guide'

export function itemsForDay(n: NutritionDoc, dayKey: string): TimelineItem[] {
  // 요일 키로 날짜를 하나 골라 같은 규칙으로 거름
  const mon = mondayOf(todayISO())
  const order = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
  return itemsForDate(n, addDays(mon, Math.max(0, order.indexOf(dayKey))))
}

function nowMinutes(): number {
  const d = new Date()
  return d.getHours() * 60 + d.getMinutes()
}

/** 아직 안 한 것 중 시간대가 안 지난 첫 항목 (다 지났으면 남은 것 중 첫 번째) */
function pickNext<T>(items: T[], timeOf: (t: T) => string | undefined, isDone: (t: T) => boolean): T | undefined {
  const now = nowMinutes()
  const open = items.filter((t) => !isDone(t))
  return (
    open.find((t) => {
      const end = timeWindowEnd(timeOf(t))
      return end == null || end >= now
    }) ?? open[0]
  )
}

const SUP_PREFIX = /^(나우|네추렐로|스포츠리서치|닥터스베스트|잠백이)\s*/

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/

export default function TodayPage() {
  const [params, setParams] = useSearchParams()
  const [date, setDate] = useState(() => {
    const d = params.get('d')
    return d && ISO_RE.test(d) ? d : todayISO()
  })
  const nav = useNavigate()

  // 달력에서 넘어온 날짜(?d=)는 한 번 읽고 주소에서 지움
  useEffect(() => {
    if (params.get('d')) setParams({}, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 밤새 앱을 켜 둔 채로 다음 날 열면 '오늘'로 넘어가기
  const lastToday = useRef(todayISO())
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState !== 'visible') return
      const t = todayISO()
      if (t !== lastToday.current) {
        setDate((d) => (d === lastToday.current ? t : d))
        lastToday.current = t
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])
  const settings = useDoc<SettingsDoc>('settings')
  const routine = useDoc<RoutineDoc>('routine')
  const nutrition = useDoc<NutritionDoc>('nutrition')
  const measure = useDoc<MeasureDoc>('measure')
  const checks = useChecks(date)
  const allChecks = useLiveQuery(() => db.checks.toArray(), []) ?? []
  const sessions = useAlive(() => db.sessions.where('date').equals(date).toArray(), [date]) ?? []
  const bodyLogs = useAlive(() => db.bodyLogs.where('date').between(addDays(date, -21), date, true, true).toArray(), [date]) ?? []
  const body = bodyLogs.find((b) => b.date === date) as BodyLog | undefined
  const measures = useAlive(() => db.measures.toArray(), []) ?? []
  const [runOpen, setRunOpen] = useState(false)
  const [skillOpen, setSkillOpen] = useState<SkillKey | null>(null)
  const [skillPick, setSkillPick] = useState(false)
  const [measureItem, setMeasureItem] = useState<MeasureItem | null>(null)
  const [guide, setGuide] = useState<GuideTarget | null>(null)
  const [foodAll, setFoodAll] = useState(() => localStorage.getItem('food-all') === '1')

  useEffect(() => {
    try {
      localStorage.setItem('food-all', foodAll ? '1' : '0')
    } catch {
      /* 무시 */
    }
  }, [foodAll])

  const today = todayISO()
  const isToday = date === today
  const dayKey = dayKeyOf(date)
  const day = routine.days.find((d) => d.key === dayKey)
  const wi = weekInfo(date, settings.startDate, settings.deloadEvery)
  const dayType = nutrition.dayTypeOf[dayKey]
  const target = nutrition.targets[dayType]
  const timeline = useMemo(() => itemsForDate(nutrition, date), [nutrition, date])
  const supName = (id: string) => nutrition.supplements.find((s) => s.id === id)?.name.replace(SUP_PREFIX, '') ?? id
  const idx = useMemo(() => indexChecks(allChecks), [allChecks])
  const streak = useMemo(() => streakWeeks(routine, idx, today, settings.startDate), [routine, idx, today, settings.startDate])
  const ready = readiness(body, bodyLogs, date)

  const blocks = (day?.blocks ?? []).filter((b) => b.kind !== 'rest')
  const restBlock = day?.blocks.find((b) => b.kind === 'rest')
  const blocksDone = blocks.filter((b) => checks[`block:${b.id}`]).length
  const foodDone = timeline.filter((t) => checks[`food:${t.id}`]).length
  const supsPlanned = timeline.reduce((a, t) => a + (t.supplements?.length ?? 0), 0)
  const supsDone = timeline.reduce((a, t) => a + (checks[`food:${t.id}`] ? t.supplements?.length ?? 0 : 0), 0)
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

  // 시간 순서대로 보여줄 식단 목록 (접으면 지금 할 것 위주로)
  const shownFood = useMemo(() => {
    if (foodAll || !isToday) return timeline
    const i = nextFood ? timeline.indexOf(nextFood) : -1
    if (i < 0) return timeline.slice(-3)
    return timeline.slice(Math.max(0, i - 1), i + 3)
  }, [foodAll, isToday, timeline, nextFood])

  const ratios = [blocks.length ? blocksDone / blocks.length : null, timeline.length ? foodDone / timeline.length : null, Math.min(1, water / waterGoal)].filter((x): x is number => x != null)
  const overall = ratios.length ? ratios.reduce((a, b) => a + b, 0) / ratios.length : 0

  async function startBlock(block: PlanBlock) {
    if (!day) return
    if (block.kind === 'run') {
      setRunOpen(true)
      return
    }
    if (block.kind === 'home') {
      document.getElementById(`block-${block.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    const existing = sessions.find((s) => s.blockId === block.id)
    if (existing) {
      nav(`/session/${existing.id}`)
      return
    }
    const s = await createSession(date, day, block, wi)
    nav(`/session/${s.id}`)
  }

  async function toggleHomeEx(b: PlanBlock, exId: string) {
    const k = `ex:${exId}`
    const turningOn = !checks[k]
    await toggleCheck(date, k)
    if (!turningOn || checks[`block:${b.id}`]) return
    const allOn = b.exercises.every((e) => e.id === exId || checks[`ex:${e.id}`])
    if (allOn) {
      await toggleCheck(date, `block:${b.id}`, true)
      toast(`${b.title} 완료! 🎉`)
    }
  }

  return (
    <Page
      title={isToday ? '오늘' : `${fromISO(date).getMonth() + 1}월 ${fromISO(date).getDate()}일`}
      eyebrow={formatKDate(date)}
      right={
        <>
          <IconButton to="/tools" label="도구">
            <IconCalc />
          </IconButton>
          <IconButton to="/history" label="기록·통계">
            <IconBars />
          </IconButton>
          <IconButton to="/settings" label="설정">
            <IconGear />
          </IconButton>
        </>
      }
    >
      <WeekStrip date={date} onPick={setDate} routine={routine} idx={idx} />
      <ResumeBanner />
      <BackupReminder />

      {/* 오늘 요약 */}
      <Hero
        title={wi.beforeStart ? `측정 주까지 D-${diffDays(settings.startDate, date)}` : wi.isMeasureWeek ? '측정 주 · 기준값 재기' : day?.title ?? ''}
        summary={wi.beforeStart ? `${formatKDate(settings.startDate)}부터 측정 주예요. 그 전에는 가볍게 몸을 풀어 두세요.` : wi.isMeasureWeek ? measureSchedule?.text ?? '오늘은 잴 항목이 없어요.' : day?.summary ?? ''}
        weekLabel={wi.label}
        deload={wi.isDeload}
        streak={streak}
        pct={wi.isMeasureWeek ? (todaysMeasureItems.length ? measuredToday / todaysMeasureItems.length : 0) : overall}
        stats={
          wi.isMeasureWeek
            ? [
                { icon: <IconScale size={15} />, label: '측정', value: `${measuredToday}/${todaysMeasureItems.length}` },
                { icon: <IconFood size={15} />, label: '식단', value: `${foodDone}/${timeline.length}` },
                { icon: <IconDrop size={15} />, label: '물', value: `${(water / 1000).toFixed(1)}L` },
              ]
            : [
                { icon: <IconDumbbell size={15} />, label: '운동', value: `${blocksDone}/${blocks.length}` },
                { icon: <IconFood size={15} />, label: '식단', value: `${foodDone}/${timeline.length}` },
                { icon: <IconDrop size={15} />, label: '물', value: `${(water / 1000).toFixed(1)}L` },
              ]
        }
      >
        {wi.beforeStart ? (
          <HeroAction label="시작일 확인" caption="설정" title="측정 주 시작일 바꾸기" onClick={() => nav('/settings')} />
        ) : wi.isMeasureWeek && todaysMeasureItems.length > 0 ? (
          (() => {
            const next = todaysMeasureItems.find((it) => !latestByItem.has(it.id))
            return next ? <HeroAction label="재기" caption={`오늘 잴 것 ${todaysMeasureItems.length - measuredToday}개 남음`} title={next.name} onClick={() => setMeasureItem(next)} /> : <HeroDone text="오늘 측정 끝! 📏" />
          })()
        ) : nextBlock ? (
          <HeroAction
            kind={nextBlock.kind}
            label={nextBlock.kind === 'run' ? '기록' : nextBlock.kind === 'home' ? '보기' : sessions.find((s) => s.blockId === nextBlock.id) ? '이어서' : '시작'}
            caption={`다음${nextBlock.time ? ` · ${nextBlock.time}` : ''}${nextBlock.where ? ` · ${nextBlock.where}` : ''}`}
            title={nextBlock.title}
            onClick={() => startBlock(nextBlock)}
          />
        ) : blocks.length > 0 && blocksDone === blocks.length ? (
          <HeroDone text="오늘 운동 완료! 수고했어요 💪" />
        ) : isToday && nextFood ? (
          <HeroAction label="체크" caption={`다음 · ${nextFood.time}`} title={nextFood.title} onClick={() => toggleCheck(date, `food:${nextFood.id}`, true)} />
        ) : null}
      </Hero>

      {wi.note && !wi.beforeStart && !wi.isMeasureWeek && (
        <div className={cx('flex gap-2.5 rounded-[18px] px-4 py-3 text-[13px] leading-relaxed', wi.isDeload ? 'bg-amber-500/10 text-amber-800 dark:text-amber-200' : 'bg-emerald-500/10 text-emerald-900 dark:text-emerald-200')}>
          <span>{wi.isDeload ? '🔋' : '🧭'}</span>
          <span>{wi.note}</span>
        </div>
      )}

      {wi.isMeasureWeek && (
        <Card>
          <div className="mb-2 flex items-center gap-2">
            <h2 className="flex-1 text-[15px] font-bold">📏 오늘 잴 것</h2>
            {todaysMeasureItems.length > 0 && <Badge tone="violet">{measuredToday}/{todaysMeasureItems.length}</Badge>}
          </div>
          {todaysMeasureItems.length === 0 && <p className="text-sm text-slate-500">오늘은 정해진 측정이 없어요.</p>}
          {todaysMeasureItems.length > 0 && (
            <ul className="divide-y divide-line">
              {todaysMeasureItems.map((it) => {
                const e = latestByItem.get(it.id)
                const v = verdictFor(it, e)
                return (
                  <li key={it.id}>
                    <button type="button" className="flex w-full items-center gap-3 py-2.5 text-left active:opacity-60" onClick={() => setMeasureItem(it)}>
                      <span className={cx('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold', e ? 'bg-violet-500 text-white' : 'border-2 border-slate-300 dark:border-slate-600')}>{e ? '✓' : ''}</span>
                      <span className="min-w-0 flex-1 text-sm">{it.name}</span>
                      <span className="shrink-0 text-xs font-semibold text-slate-500">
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
            <Button
              className="mt-2 w-full"
              variant="soft"
              onClick={() => {
                sessionStorage.setItem('measure-tab', 'strength')
                nav('/measure')
              }}
            >
              근력 3–5RM 기록하기
            </Button>
          ) : null}
        </Card>
      )}

      {/* 컨디션 */}
      <Card>
        <div className="mb-3 flex items-center gap-2">
          <h2 className="flex-1 text-[15px] font-bold">컨디션</h2>
          {ready.level !== 'none' && <Badge tone={ready.level === 'good' ? 'green' : ready.level === 'ok' ? 'amber' : 'rose'}>{ready.level === 'good' ? '좋음' : ready.level === 'ok' ? '조금 피곤' : '회복 필요'}</Badge>}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <MiniField icon={<IconScale size={14} />} label="아침 체중" unit="kg">
            <NumInput value={body?.weight} onChange={(v) => saveBody(date, { weight: v })} placeholder="—" label="아침 체중" />
          </MiniField>
          <MiniField icon={<IconBed size={14} />} label="수면" unit="시간">
            <NumInput value={body?.sleep} onChange={(v) => saveBody(date, { sleep: v })} placeholder="—" label="수면 시간" />
          </MiniField>
          <MiniField icon={<IconHeart size={14} />} label="안정시 심박" unit="bpm">
            <NumInput value={body?.rhr} onChange={(v) => saveBody(date, { rhr: v })} placeholder={ready.rhrBase ? String(Math.round(ready.rhrBase)) : '—'} label="안정시 심박" integer />
          </MiniField>
        </div>
        <div className="mt-3 flex items-center gap-1.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`컨디션 ${n}점`}
              aria-pressed={body?.condition === n}
              onClick={() => saveBody(date, { condition: body?.condition === n ? undefined : n })}
              className={cx(
                'flex h-11 flex-1 flex-col items-center justify-center rounded-2xl text-xl transition active:scale-95',
                body?.condition === n ? 'bg-emerald-500/15 ring-2 ring-emerald-500' : 'bg-surface-2 opacity-70 grayscale-[50%]',
              )}
            >
              {['😫', '😕', '🙂', '😀', '🔥'][n - 1]}
            </button>
          ))}
        </div>
        {ready.level !== 'none' && ready.level !== 'good' && (
          <p className={cx('mt-3 rounded-2xl px-3 py-2.5 text-[13px] leading-relaxed', ready.level === 'low' ? 'bg-rose-500/10 text-rose-800 dark:text-rose-200' : 'bg-amber-500/10 text-amber-800 dark:text-amber-200')}>
            <b>{ready.flags.join(' · ')}</b> — {ready.tip}
          </p>
        )}
        {ready.level === 'good' && <p className="mt-3 text-center text-xs text-slate-400">{ready.tip}</p>}
      </Card>

      {/* 물 */}
      <Card padded="sm">
        <div className="flex items-center gap-2">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-300">
            <IconDrop size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-1">
              <span className="text-[17px] font-extrabold tabular-nums">{(water / 1000).toFixed(2)}L</span>
              <span className="text-xs text-slate-400">/ {target.water}</span>
            </div>
            <ProgressBar pct={water / waterGoal} color="bg-gradient-to-r from-sky-400 to-cyan-400" className="mt-1" />
          </div>
          {water > 0 && (
            <button type="button" aria-label="물 250ml 빼기" className="flex h-10 w-8 items-center justify-center rounded-xl text-lg text-slate-400 active:scale-90" onClick={() => saveBody(date, { water: Math.max(0, water - 250) })}>
              −
            </button>
          )}
          <button type="button" className="h-10 rounded-xl bg-sky-500/12 px-3 text-sm font-extrabold text-sky-700 active:scale-95 dark:text-sky-300" onClick={() => saveBody(date, { water: water + 250 })}>
            +250
          </button>
          <button type="button" className="h-10 rounded-xl bg-sky-500 px-3 text-sm font-extrabold text-white active:scale-95" onClick={() => saveBody(date, { water: water + 500 })}>
            +500
          </button>
        </div>
      </Card>

      {/* 운동 */}
      <SectionHeader
        title="운동"
        caption={wi.isMeasureWeek ? '측정 주에는 루틴 대신 측정을 해요. 아래는 다음 주부터의 루틴이에요.' : undefined}
        right={blocks.length > 0 ? <Badge tone={blocksDone === blocks.length ? 'green' : 'slate'}>{blocksDone}/{blocks.length}</Badge> : undefined}
      />
      {restBlock && blocks.length === 0 && (
        <Card>
          <div className="flex items-center gap-3">
            <KindTile kind="rest" />
            <div>
              <p className="font-bold">{restBlock.title}</p>
              {restBlock.note && <p className="mt-0.5 text-[13px] text-slate-500">{restBlock.note}</p>}
            </div>
          </div>
        </Card>
      )}
      {restBlock && blocks.length > 0 && restBlock.note && <p className="px-1 text-xs text-slate-500">😌 {restBlock.title}: {restBlock.note}</p>}

      {blocks.map((b) => (
        <BlockCard
          key={b.id}
          block={b}
          done={!!checks[`block:${b.id}`]}
          isNext={nextBlock?.id === b.id}
          session={sessions.find((s) => s.blockId === b.id)}
          deload={wi.isDeload}
          checks={checks}
          onToggle={() => toggleCheck(date, `block:${b.id}`)}
          onToggleEx={(exId) => toggleHomeEx(b, exId)}
          onSkill={(k) => setSkillOpen(k)}
          onStart={() => startBlock(b)}
          onGuide={setGuide}
        />
      ))}

      {/* 빠른 기록 */}
      <div className="grid grid-cols-4 gap-2 pt-1">
        <QuickTile icon={<IconRun size={20} />} label="러닝 기록" tone="sky" onClick={() => setRunOpen(true)} />
        <QuickTile icon={<IconGymnast size={20} />} label="기술 기록" tone="violet" onClick={() => setSkillPick(true)} />
        <QuickTile icon={<IconStopwatch size={20} />} label="타이머" tone="emerald" onClick={() => nav('/tools?t=timer')} />
        <QuickTile icon={<IconCalc size={20} />} label="원판 계산" tone="amber" onClick={() => nav('/tools?t=plates')} />
      </div>

      {/* 식단 */}
      <SectionHeader title="식단 · 영양제" caption={nutrition.dayNotes[dayKey]} right={<Badge tone="violet">{DAY_TYPE_LABEL[dayType]}</Badge>} />
      <Card padded={false} className="overflow-hidden">
        <div className="grid grid-cols-3 divide-x divide-line border-b border-line text-center">
          <div className="px-2 py-3">
            <div className="text-[11px] font-semibold text-slate-500">먹은 열량</div>
            <div className="text-[15px] font-extrabold tabular-nums">
              {kcalDone.toLocaleString()}
              <span className="text-xs font-medium text-slate-400">/{kcalPlan.toLocaleString()}</span>
            </div>
          </div>
          <div className="px-2 py-3">
            <div className="text-[11px] font-semibold text-slate-500">단백질 목표</div>
            <div className="text-[15px] font-extrabold">{target.protein.replace('약 ', '')}</div>
          </div>
          <div className="px-2 py-3">
            <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-500">
              <IconPill size={12} /> 영양제
            </div>
            <div className={cx('text-[15px] font-extrabold tabular-nums', supsPlanned > 0 && supsDone === supsPlanned && 'text-violet-600 dark:text-violet-300')}>
              {supsDone}/{supsPlanned}
            </div>
          </div>
        </div>
        <ul className="divide-y divide-line">
          {shownFood.map((t) => {
            const k = `food:${t.id}`
            const on = !!checks[k]
            const isNext = nextFood?.id === t.id
            return (
              <li key={t.id} className={cx('flex cursor-pointer items-start gap-3 px-4 py-3 transition-colors', isNext && !on && 'bg-violet-500/[0.07]')} onClick={() => toggleCheck(date, k)}>
                <Check size={24} checked={on} onChange={() => toggleCheck(date, k)} color="violet" label={`${t.title} 체크`} />
                <div className="w-12 shrink-0 pt-0.5">
                  <div className={cx('text-xs font-bold tabular-nums', isNext && !on ? 'text-violet-600 dark:text-violet-300' : 'text-slate-400')}>{t.time}</div>
                  {isNext && !on && <div className="text-[10px] font-bold text-violet-500">다음</div>}
                </div>
                <div className="min-w-0 flex-1">
                  <div className={cx('text-sm font-semibold', on && 'text-slate-400 line-through')}>
                    {t.title}
                    {t.kcal ? <span className="ml-1 text-xs font-normal text-slate-400">{t.kcal}kcal</span> : null}
                  </div>
                  {t.detail && <div className={cx('text-xs leading-relaxed', on ? 'text-slate-400' : 'text-slate-500')}>{t.detail}</div>}
                  {t.supplements && t.supplements.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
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
          <button type="button" className="w-full border-t border-line py-3 text-sm font-bold text-emerald-600 active:bg-black/5 dark:text-emerald-400" onClick={() => setFoodAll(true)}>
            전체 보기 ({timeline.length}개)
          </button>
        )}
        {isToday && foodAll && (
          <button type="button" className="w-full border-t border-line py-3 text-sm font-bold text-slate-500 active:bg-black/5" onClick={() => setFoodAll(false)}>
            지금 할 것만 보기
          </button>
        )}
      </Card>

      <MemoCard date={date} note={body?.note} />

      <RunSheet open={runOpen} onClose={() => setRunOpen(false)} date={date} defaultType={dayKey === 'mon' && wi.week >= 5 ? '역치' : '이지런'} />
      {skillOpen && <SkillLogSheet open={!!skillOpen} onClose={() => setSkillOpen(null)} skill={skillOpen} date={date} />}
      <SkillPicker
        open={skillPick}
        onClose={() => setSkillPick(false)}
        onPick={(k) => {
          setSkillPick(false)
          setSkillOpen(k)
        }}
      />
      {measureItem && <MeasureSheet item={measureItem} entries={measures.filter((m) => m.itemId === measureItem.id)} onClose={() => setMeasureItem(null)} />}
      {guide && <GuideSheet ex={guide} onClose={() => setGuide(null)} />}
    </Page>
  )
}

// ───────────────── 오늘 요약 카드 ─────────────────
function Hero({ title, summary, weekLabel, deload, streak, pct, stats, children }: { title: string; summary: string; weekLabel: string; deload: boolean; streak: number; pct: number; stats: { icon: ReactNode; label: string; value: string }[]; children?: ReactNode }) {
  return (
    <section className="relative overflow-hidden rounded-[26px] bg-[#0b1220] p-5 text-white shadow-[0_20px_40px_-24px_rgb(6_78_59/0.9)] ring-1 ring-white/[0.06]">
      <div className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full bg-emerald-500/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-10 h-56 w-56 rounded-full bg-cyan-500/15 blur-3xl" />
      <div className="relative">
        <div className="flex items-center gap-2">
          <Badge tone="white">{weekLabel}</Badge>
          {deload && <Badge className="bg-amber-400/20 text-amber-200">디로드</Badge>}
          {streak > 0 && (
            <span className="ml-auto flex items-center gap-1 text-xs font-extrabold text-amber-300">
              <IconFlame size={15} /> {streak}주 연속 달성
            </span>
          )}
        </div>
        <div className="mt-3.5 flex items-center gap-4">
          <ProgressRing pct={pct} size={78} stroke={8} color="#34d399" track="rgb(255 255 255 / 0.1)">
            <span className="text-[17px] font-black tabular-nums">{Math.round(pct * 100)}%</span>
          </ProgressRing>
          <div className="min-w-0 flex-1">
            <h2 className="text-[19px] font-extrabold leading-snug tracking-tight">{title}</h2>
            {summary && <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-white/60">{summary}</p>}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {stats.map((s) => (
            <div key={s.label} className="rounded-2xl bg-white/[0.07] px-3 py-2">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-white/55">
                {s.icon}
                {s.label}
              </div>
              <div className="text-[16px] font-extrabold tabular-nums">{s.value}</div>
            </div>
          ))}
        </div>
        {children && <div className="mt-3">{children}</div>}
      </div>
    </section>
  )
}

function HeroAction({ kind, label, caption, title, onClick }: { kind?: PlanBlock['kind']; label: string; caption: string; title: string; onClick: () => void }) {
  const K = kind ? KIND[kind] : undefined
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-2xl bg-white/10 px-3 py-3 text-left transition active:scale-[0.98] active:bg-white/15">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-300 to-emerald-500 text-slate-950">{K ? <K.Icon size={20} /> : <IconPlay size={16} />}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11px] font-bold text-emerald-300">{caption}</span>
        <span className="block truncate text-[15px] font-bold">{title}</span>
      </span>
      <span className="flex items-center gap-0.5 rounded-xl bg-emerald-400 px-3 py-2 text-sm font-extrabold text-slate-950">
        {label}
        <IconChevron size={15} />
      </span>
    </button>
  )
}

function HeroDone({ text }: { text: string }) {
  return <div className="rounded-2xl bg-emerald-400/15 px-4 py-3 text-center text-sm font-extrabold text-emerald-200">{text}</div>
}

// ───────────────── 운동 블록 ─────────────────
function BlockCard({
  block: b,
  done,
  isNext,
  session: ses,
  deload,
  checks,
  onToggle,
  onToggleEx,
  onSkill,
  onStart,
  onGuide,
}: {
  block: PlanBlock
  done: boolean
  isNext: boolean
  session?: { id: string; finishedAt?: number }
  deload: boolean
  checks: Record<string, boolean>
  onToggle: () => void
  onToggleEx: (exId: string) => void
  onSkill: (k: SkillKey) => void
  onStart: () => void
  onGuide: (ex: PlanExercise) => void
}) {
  const K = KIND[b.kind]
  const loggable = b.exercises.some((e) => e.track !== 'check')
  const homeDone = b.kind === 'home' ? b.exercises.filter((e) => checks[`ex:${e.id}`]).length : 0
  const work = b.exercises.filter((e) => !e.isWarmup)
  return (
    <Card id={`block-${b.id}`} className={cx('scroll-mt-20 transition', done && 'opacity-60', isNext && !done && K.ring)}>
      <div className="flex items-start gap-3">
        <KindTile kind={b.kind} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[12px] font-semibold text-slate-500">
            <span className={K.text}>{K.label}</span>
            {b.time && <span>· {b.time}</span>}
            {isNext && !done && <Badge tone="green">다음</Badge>}
            {ses?.finishedAt && <Badge tone="green">기록 완료</Badge>}
            {ses && !ses.finishedAt && <Badge tone="amber">기록 중</Badge>}
          </div>
          <h3 className={cx('mt-0.5 text-[16px] font-bold leading-snug', done && 'line-through')}>{b.title}</h3>
        </div>
        <Check checked={done} onChange={onToggle} color={K.check} label={`${b.title} 완료`} />
      </div>
      {b.note && <p className="mt-2 text-xs leading-relaxed text-slate-500">{b.note}</p>}
      {deload && b.kind !== 'run' && <p className="mt-1.5 text-xs font-bold text-amber-600">🔋 디로드: 세트 절반, 강도 유지</p>}

      {b.kind === 'home' ? (
        <>
          <div className="mt-3 flex items-center gap-2">
            <ProgressBar pct={b.exercises.length ? homeDone / b.exercises.length : 0} color="bg-amber-500" className="flex-1" />
            <span className="text-xs font-bold tabular-nums text-slate-500">
              {homeDone}/{b.exercises.length}
            </span>
          </div>
          <ul className="mt-2.5 space-y-1.5">
            {b.exercises.map((ex) => {
              const k = `ex:${ex.id}`
              const on = !!checks[k]
              return (
                <li key={ex.id} className="flex cursor-pointer items-center gap-2.5 rounded-2xl bg-surface-2 px-3 py-2.5 active:scale-[0.99]" onClick={() => onToggleEx(ex.id)}>
                  <Check size={24} checked={on} onChange={() => onToggleEx(ex.id)} color="amber" label={`${ex.name} 완료`} />
                  <div className="min-w-0 flex-1">
                    <div className={cx('text-sm font-semibold', on && 'text-slate-400 line-through')}>{ex.name}</div>
                    <div className="text-xs text-slate-500">{ex.prescription}</div>
                  </div>
                  {hasGuide(ex) && <GuideButton onClick={() => onGuide(ex)} className="-my-1" />}
                  {ex.skill && (
                    <Button
                      size="sm"
                      variant="soft"
                      onClick={(ev) => {
                        ev.stopPropagation()
                        onSkill(ex.skill!)
                      }}
                    >
                      기록
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      ) : (
        <>
          <ul className="mt-3 space-y-1.5">
            {work.map((ex) => {
              const rx = ex.prescription.split(',')[0]
              const long = rx.length > 14
              const canGuide = hasGuide(ex)
              const row = (
                <>
                  <span className={cx('w-4 shrink-0 text-center text-[11px] font-black', K.text)}>{ex.group ?? '•'}</span>
                  {long ? (
                    <span className="min-w-0 flex-1">
                      <span className={cx('block truncate', ex.optional && 'text-slate-400')}>{ex.name}</span>
                      <span className="block text-xs leading-snug text-slate-500">{rx}</span>
                    </span>
                  ) : (
                    <>
                      <span className={cx('min-w-0 flex-1 truncate', ex.optional && 'text-slate-400')}>{ex.name}</span>
                      <span className="shrink-0 text-right text-xs tabular-nums text-slate-500">{rx}</span>
                    </>
                  )}
                  {canGuide && <IconInfo size={14} className="shrink-0 self-center text-slate-300 dark:text-slate-600" />}
                </>
              )
              return (
                <li key={ex.id}>
                  {canGuide ? (
                    <button type="button" onClick={() => onGuide(ex)} aria-label={`${ex.name} 자세·설명 보기`} className="-mx-1.5 flex w-[calc(100%+0.75rem)] items-baseline gap-2 rounded-xl px-1.5 py-0.5 text-left text-sm transition active:bg-slate-900/[0.05] dark:active:bg-white/[0.06]">
                      {row}
                    </button>
                  ) : (
                    <div className="flex items-baseline gap-2 text-sm">{row}</div>
                  )}
                </li>
              )
            })}
          </ul>
          {(b.kind === 'run' || loggable) && (
            <Button className="mt-3.5 w-full" variant={isNext || (ses && !ses.finishedAt) ? 'primary' : 'soft'} onClick={onStart}>
              {b.kind === 'run' ? (
                <>
                  <IconRun size={18} /> 러닝 기록
                </>
              ) : (
                <>
                  <IconPlay size={14} /> {ses ? (ses.finishedAt ? '기록 보기' : '이어서 기록') : '기록 시작'}
                </>
              )}
            </Button>
          )}
        </>
      )}
    </Card>
  )
}

function QuickTile({ icon, label, tone, onClick }: { icon: ReactNode; label: string; tone: 'sky' | 'violet' | 'emerald' | 'amber'; onClick: () => void }) {
  const tones: Record<string, string> = {
    sky: 'bg-sky-500/12 text-sky-600 dark:text-sky-300',
    violet: 'bg-violet-500/12 text-violet-600 dark:text-violet-300',
    emerald: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300',
    amber: 'bg-amber-500/15 text-amber-600 dark:text-amber-300',
  }
  return (
    <button type="button" onClick={onClick} className="flex flex-col items-center gap-1.5 rounded-[18px] bg-surface py-3 text-[11.5px] font-bold text-slate-600 shadow-[0_1px_2px_rgb(15_23_42/0.04)] ring-1 ring-black/[0.035] transition active:scale-95 dark:text-slate-300 dark:ring-white/[0.06]">
      <span className={cx('flex h-9 w-9 items-center justify-center rounded-xl', tones[tone])}>{icon}</span>
      {label}
    </button>
  )
}

function MiniField({ icon, label, unit, children }: { icon: ReactNode; label: string; unit: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-500">
        <span className="text-slate-400">{icon}</span>
        <span className="truncate">{label}</span>
        <span className="ml-auto font-normal text-slate-400">{unit}</span>
      </div>
      {children}
    </div>
  )
}

function MemoCard({ date, note }: { date: string; note?: string }) {
  const [text, setText] = useState(note ?? '')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastDate = useRef(date)
  useEffect(() => {
    // 날짜를 바꿨거나 다른 곳에서 바뀌었으면 반영 (입력 중엔 덮어쓰지 않음)
    if (lastDate.current !== date || !timer.current) setText(note ?? '')
    lastDate.current = date
  }, [date, note])
  return (
    <Card>
      <div className="mb-2 flex items-center gap-1.5 text-[15px] font-bold">
        <IconNote size={17} className="text-slate-400" /> 오늘 메모
      </div>
      <textarea
        value={text}
        rows={2}
        placeholder="통증, 기분, 특이사항… (자동 저장)"
        onChange={(e) => {
          const v = e.target.value
          setText(v)
          if (timer.current) clearTimeout(timer.current)
          timer.current = setTimeout(() => {
            timer.current = null
            void saveBody(date, { note: v.trim() ? v : undefined })
          }, 500)
        }}
        className="w-full resize-none rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-[15px] leading-relaxed outline-none placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15"
      />
    </Card>
  )
}

// ───────────────── 주간 달력 ─────────────────
function WeekStrip({ date, onPick, routine, idx }: { date: string; onPick: (d: string) => void; routine: RoutineDoc; idx: ReturnType<typeof indexChecks> }) {
  const mon = mondayOf(date)
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i))
  const today = todayISO()
  const wp = weekProgress(routine, idx, mon)

  return (
    <Card padded="sm">
      <div className="mb-2 flex items-center gap-1 px-1">
        <button type="button" aria-label="지난주" onClick={() => onPick(addDays(date, -7))} className="rounded-full p-1.5 text-slate-400 active:bg-black/5 dark:active:bg-white/10">
          <IconChevron size={16} className="rotate-180" />
        </button>
        <span className="text-[13px] font-bold text-slate-600 dark:text-slate-300">
          {fromISO(mon).getMonth() + 1}월 {fromISO(mon).getDate()}일 주
        </span>
        <button type="button" aria-label="다음 주" onClick={() => onPick(addDays(date, 7))} className="rounded-full p-1.5 text-slate-400 active:bg-black/5 dark:active:bg-white/10">
          <IconChevron size={16} />
        </button>
        {date !== today && (
          <button type="button" className="ml-1 rounded-full bg-emerald-500/12 px-2.5 py-1 text-xs font-bold text-emerald-700 active:scale-95 dark:text-emerald-300" onClick={() => onPick(today)}>
            오늘로
          </button>
        )}
        <span className="ml-auto text-xs font-semibold text-slate-400">
          {mon === mondayOf(today) ? '이번 주' : '이 주'} 블록 <b className="text-slate-600 dark:text-slate-300">{wp.done}/{wp.planned}</b>
        </span>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const blocks = routine.days.find((x) => x.key === dayKeyOf(d))?.blocks.filter((b) => b.kind !== 'rest') ?? []
          const set = idx.get(d)
          const doneN = set ? blocks.filter((b) => set.has(`block:${b.id}`)).length : 0
          const pct = blocks.length ? doneN / blocks.length : 0
          const sel = d === date
          const isT = d === today
          return (
            <button
              key={d}
              type="button"
              aria-label={`${formatKDate(d)}${blocks.length ? ` 운동 ${doneN}/${blocks.length}` : ' 휴식'}`}
              aria-current={sel ? 'date' : undefined}
              onClick={() => onPick(d)}
              className={cx('flex flex-col items-center gap-1 rounded-2xl py-1.5 transition active:scale-95', sel && 'bg-slate-900 text-white dark:bg-white dark:text-slate-900')}
            >
              <span className={cx('text-[10.5px] font-bold', !sel && (isT ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'))}>{isT && !sel ? '오늘' : DAY_LABEL[dayKeyOf(d)]}</span>
              <ProgressRing pct={pct} size={30} stroke={3} color={pct >= 1 ? '#10b981' : '#f59e0b'} track={sel ? 'rgb(148 163 184 / 0.35)' : undefined}>
                <span className="text-[12px] font-extrabold tabular-nums">{fromISO(d).getDate()}</span>
              </ProgressRing>
              {blocks.length === 0 && <span className="-mt-0.5 text-[9px] font-bold text-slate-400">휴식</span>}
            </button>
          )
        })}
      </div>
    </Card>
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
            <button key={s.key} type="button" onClick={() => onPick(s.key)} className="rounded-[18px] bg-surface p-3.5 text-left ring-1 ring-black/[0.04] active:scale-[0.97] dark:ring-white/[0.06]">
              <div className="font-bold">{s.name}</div>
              <div className="text-xs font-semibold text-violet-600 dark:text-violet-300">{stage?.name}</div>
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
    <button type="button" onClick={() => nav(`/session/${recent.id}`)} className="flex w-full items-center gap-3 rounded-[20px] bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-3 text-left text-white shadow-[0_10px_24px_-12px_rgb(16_185_129/0.9)] active:scale-[0.99]">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20">
        <IconPlay size={15} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-extrabold">기록 중 · {recent.title}</span>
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
    <button type="button" onClick={() => nav('/settings')} className="w-full rounded-[18px] bg-amber-500/12 px-4 py-3 text-left text-[13px] font-medium text-amber-800 active:scale-[0.99] dark:text-amber-200">
      💾 백업한 지 2주가 넘었어요. 설정에서 백업하거나 동기화를 켜 두세요 ›
    </button>
  )
}
