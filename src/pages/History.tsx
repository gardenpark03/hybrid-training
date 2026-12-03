import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, useAlive, useDoc } from '../lib/db'
import { addDays, formatKDate, formatShort, fromISO, mondayOf, todayISO } from '../lib/dates'
import { setSummary } from '../lib/actions'
import { WEEK_GOAL, dayProgress, indexChecks, loadSpike, monthCells, nutritionAdherence, prBoard, sessionDurationMs, streakWeeks, weekProgress, weeklyLoads, weeklyMuscleSets, workSetsOf, type PrRow } from '../lib/stats'
import { parseVolumeTarget, partMatches } from '../lib/training'
import { e1rm, parseLiters, round1 } from '../lib/calc'
import { LineChart } from '../components/LineChart'
import type { NutritionDoc, RoutineDoc, SettingsDoc, SkillsDoc } from '../lib/types'
import { Badge, Card, Chip, Empty, Page, ProgressBar, ProgressRing, SectionTitle, Segmented, Stat, cx } from '../components/ui'
import { IconBolt, IconChevron, IconDumbbell, IconFlame, IconStopwatch, IconTrophy } from '../components/Icons'

type Tab = 'stats' | 'pr' | 'sessions'

export default function HistoryPage() {
  const [tab, setTab] = useState<Tab>(() => (sessionStorage.getItem('history-tab') as Tab) || 'stats')
  useEffect(() => {
    sessionStorage.setItem('history-tab', tab)
  }, [tab])
  return (
    <Page
      title="기록 · 통계"
      back
      sub={
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'stats', label: '통계' },
            { value: 'pr', label: '최고 기록' },
            { value: 'sessions', label: '운동 기록' },
          ]}
        />
      }
    >
      {tab === 'stats' && <StatsTab />}
      {tab === 'pr' && <PrTab />}
      {tab === 'sessions' && <SessionsTab />}
    </Page>
  )
}

// ───────────────── 통계 ─────────────────
function StatsTab() {
  const nav = useNavigate()
  const routine = useDoc<RoutineDoc>('routine')
  const nutrition = useDoc<NutritionDoc>('nutrition')
  const settings = useDoc<SettingsDoc>('settings')
  const sessions = useAlive(() => db.sessions.toArray(), []) ?? []
  const runs = useAlive(() => db.runs.toArray(), []) ?? []
  const checks = useLiveQuery(() => db.checks.toArray(), []) ?? []
  const today = todayISO()
  const bodyLogs = useAlive(() => db.bodyLogs.where('date').between(addDays(today, -35), today, true, true).toArray(), [today]) ?? []
  const idx = useMemo(() => indexChecks(checks), [checks])
  const [weekOff, setWeekOff] = useState(0)
  const [month, setMonth] = useState(() => {
    const d = fromISO(today)
    return { y: d.getFullYear(), m: d.getMonth() }
  })

  const monday = addDays(mondayOf(today), weekOff * 7)
  const sunday = addDays(monday, 6)
  const wp = weekProgress(routine, idx, monday)
  const weekSessions = sessions.filter((s) => s.date >= monday && s.date <= sunday && s.finishedAt)
  const weekSets = weekSessions.reduce((a, s) => a + s.entries.reduce((b, e) => b + workSetsOf(e), 0), 0)
  const weekMin = weekSessions.reduce((a, s) => a + sessionDurationMs(s) / 60000, 0)
  const weekKm = runs.filter((r) => r.date >= monday && r.date <= sunday).reduce((a, r) => a + r.distanceKm, 0)
  const streak = streakWeeks(routine, idx, today, settings.startDate)

  const muscles = useMemo(() => weeklyMuscleSets(routine, sessions, idx, monday), [routine, sessions, idx, monday])
  const volumeRows = routine.volume
    .map((v) => {
      let done = 0
      for (const [m, n] of muscles) if (partMatches(v.part, m)) done += n
      return { part: v.part, target: parseVolumeTarget(v.sets), done, text: v.sets }
    })
    .filter((r) => r.target != null || r.done > 0)

  const mondays = Array.from({ length: 8 }, (_, i) => addDays(mondayOf(today), (i - 7) * 7))
  const loads = weeklyLoads(sessions, runs, mondays)
  const spike = loadSpike(loads)
  const maxLoad = Math.max(1, ...loads.map((l) => l.load))

  const from7 = addDays(today, -6)
  const adh = nutritionAdherence(nutrition, idx, from7, today)
  const recent = bodyLogs.filter((b) => b.date >= from7)
  const sleeps = recent.filter((b) => b.sleep != null).map((b) => b.sleep!)
  const waters = recent.filter((b) => (b.water ?? 0) > 0).map((b) => b.water!)
  const avgSleep = sleeps.length ? sleeps.reduce((a, b) => a + b, 0) / sleeps.length : null
  const avgWater = waters.length ? waters.reduce((a, b) => a + b, 0) / waters.length : null
  const waterGoal = (parseLiters(nutrition.targets.gym.water) ?? 2.5) * 1000

  const cells = monthCells(month.y, month.m)

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <Stat icon={<IconFlame size={14} />} tone="amber" label="연속 달성" value={`${streak}주`} sub={`계획의 ${Math.round(WEEK_GOAL * 100)}% 이상 한 주`} />
        <Stat icon={<IconDumbbell size={14} />} label="총 운동 기록" value={`${sessions.filter((s) => s.finishedAt).length}회`} sub={`러닝 ${runs.length}회`} />
      </div>

      {/* 주간 요약 */}
      <Card>
        <div className="mb-3 flex items-center gap-1">
          <button type="button" aria-label="지난주" className="rounded-full p-1.5 text-slate-400 active:bg-black/5" onClick={() => setWeekOff((w) => w - 1)}>
            <IconChevron size={16} className="rotate-180" />
          </button>
          <h2 className="text-[15px] font-bold">{weekOff === 0 ? '이번 주' : weekOff === -1 ? '지난주' : `${formatShort(monday)} 주`}</h2>
          <button type="button" aria-label="다음 주" disabled={weekOff >= 0} className="rounded-full p-1.5 text-slate-400 active:bg-black/5 disabled:opacity-30" onClick={() => setWeekOff((w) => Math.min(0, w + 1))}>
            <IconChevron size={16} />
          </button>
          <span className="ml-auto text-xs text-slate-400">
            {formatShort(monday)}–{formatShort(sunday)}
          </span>
        </div>
        <div className="flex items-center gap-4">
          <ProgressRing pct={wp.planned ? wp.done / wp.planned : 0} size={84} stroke={9} color={wp.planned && wp.done / wp.planned >= WEEK_GOAL ? '#10b981' : '#f59e0b'}>
            <div className="text-center leading-tight">
              <div className="text-[17px] font-black tabular-nums">
                {wp.done}/{wp.planned}
              </div>
              <div className="text-[10px] font-semibold text-slate-400">블록</div>
            </div>
          </ProgressRing>
          <div className="grid flex-1 grid-cols-2 gap-x-3 gap-y-2 text-sm">
            <MiniStat label="운동 기록" value={`${weekSessions.length}회`} />
            <MiniStat label="본 세트" value={`${weekSets}세트`} />
            <MiniStat label="운동 시간" value={`${Math.round(weekMin)}분`} />
            <MiniStat label="러닝" value={`${Math.round(weekKm * 10) / 10}km`} />
          </div>
        </div>
      </Card>

      {/* 부위별 볼륨 */}
      <Card>
        <SectionTitle right={<span className="text-[11px] text-slate-400">목표는 루틴 탭 → 주간 볼륨</span>}>부위별 세트</SectionTitle>
        {volumeRows.length === 0 ? (
          <Empty>운동을 기록하면 부위별 세트가 쌓여요</Empty>
        ) : (
          <ul className="space-y-2.5">
            {volumeRows.map((r) => {
              const pct = r.target ? r.done / r.target : r.done > 0 ? 1 : 0
              return (
                <li key={r.part}>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-semibold">{r.part}</span>
                    <span className="tabular-nums text-slate-500">
                      <b className={cx(pct >= 1 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-800 dark:text-slate-100')}>{Math.round(r.done * 10) / 10}</b>
                      {r.target != null ? ` / ${r.target}` : ''}
                    </span>
                  </div>
                  <ProgressBar pct={pct} color={pct >= 1 ? 'bg-emerald-500' : pct >= 0.6 ? 'bg-teal-400' : 'bg-amber-400'} />
                </li>
              )
            })}
          </ul>
        )}
        <p className="mt-3 text-[11px] leading-relaxed text-slate-400">운동 기록에서 체크한 본 세트 기준 (좌우 따로 하는 운동은 한 쌍을 1세트로). 집 루틴은 체크한 운동의 계획 세트로 셈해요.</p>
      </Card>

      {/* 훈련 부하 */}
      <Card>
        <SectionTitle right={<IconBolt size={16} className="text-amber-500" />}>주간 훈련 부하</SectionTitle>
        {loads.every((l) => l.load === 0) ? (
          <Empty>운동을 끝낼 때 '얼마나 힘들었나요(1–10)'를 고르면 부하(RPE × 분)가 쌓여요. 러닝은 RPE를 넣으면 같이 계산돼요.</Empty>
        ) : (
          <>
            <div className="flex h-32 items-end gap-1.5">
              {loads.map((l, i) => (
                <div key={l.monday} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-[9px] font-bold tabular-nums text-slate-400">{l.load > 0 ? l.load : ''}</span>
                  <div className={cx('w-full rounded-t-lg transition-all', i === loads.length - 1 ? 'bg-gradient-to-t from-emerald-500 to-teal-400' : 'bg-slate-300 dark:bg-slate-700')} style={{ height: `${Math.max(3, (l.load / maxLoad) * 96)}px` }} />
                  <span className="text-[9px] text-slate-400">{formatShort(l.monday)}</span>
                </div>
              ))}
            </div>
            {spike != null && spike >= 1.3 && (
              <p className="mt-3 rounded-xl bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
                이번 주 부하가 지난 4주 평균의 {spike.toFixed(1)}배예요. 갑자기 많이 늘리면 다치기 쉬워요 — 남은 날은 고립 운동부터 줄이기.
              </p>
            )}
          </>
        )}
      </Card>

      {/* 생활 */}
      <Card>
        <SectionTitle right={<span className="text-[11px] text-slate-400">최근 7일</span>}>식단 · 회복</SectionTitle>
        <div className="space-y-3">
          <Meter label="식사 체크" done={adh.meals.done} total={adh.meals.planned} color="bg-violet-500" />
          <Meter label="영양제 체크" done={adh.sups.done} total={adh.sups.planned} color="bg-fuchsia-500" />
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="rounded-2xl bg-surface-2 px-3 py-2.5">
              <div className="text-[11px] font-semibold text-slate-500">평균 수면</div>
              <div className={cx('text-lg font-extrabold tabular-nums', avgSleep != null && avgSleep < 7 && 'text-amber-600')}>{avgSleep != null ? `${avgSleep.toFixed(1)}시간` : '—'}</div>
            </div>
            <div className="rounded-2xl bg-surface-2 px-3 py-2.5">
              <div className="text-[11px] font-semibold text-slate-500">평균 물</div>
              <div className={cx('text-lg font-extrabold tabular-nums', avgWater != null && avgWater < waterGoal * 0.8 && 'text-amber-600')}>{avgWater != null ? `${(avgWater / 1000).toFixed(1)}L` : '—'}</div>
            </div>
          </div>
        </div>
      </Card>

      {/* 달력 */}
      <Card>
        <div className="mb-3 flex items-center gap-1">
          <button
            type="button"
            aria-label="지난달"
            className="rounded-full p-1.5 text-slate-400 active:bg-black/5"
            onClick={() => setMonth(({ y, m }) => (m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 }))}
          >
            <IconChevron size={16} className="rotate-180" />
          </button>
          <h2 className="text-[15px] font-bold tabular-nums">
            {month.y}년 {month.m + 1}월
          </h2>
          <button
            type="button"
            aria-label="다음 달"
            className="rounded-full p-1.5 text-slate-400 active:bg-black/5"
            onClick={() => setMonth(({ y, m }) => (m === 11 ? { y: y + 1, m: 0 } : { y, m: m + 1 }))}
          >
            <IconChevron size={16} />
          </button>
          <div className="ml-auto flex items-center gap-1.5 text-[10px] text-slate-400">
            <span className="h-2.5 w-2.5 rounded-[4px] bg-surface-2 ring-1 ring-black/5 dark:ring-white/10" />
            <span className="h-2.5 w-2.5 rounded-[4px] bg-emerald-300/70" />
            <span className="h-2.5 w-2.5 rounded-[4px] bg-emerald-500" />
            완료
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400">
          {['월', '화', '수', '목', '금', '토', '일'].map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {cells.map((c) => {
            const p = dayProgress(routine, idx, c.date)
            const pct = p.planned ? p.done / p.planned : 0
            const future = c.date > today
            return (
              <button
                key={c.date}
                type="button"
                onClick={() => nav(`/?d=${c.date}`)}
                aria-label={`${formatKDate(c.date)} ${p.planned ? `${p.done}/${p.planned}` : '휴식'}`}
                className={cx(
                  'flex aspect-square flex-col items-center justify-center rounded-xl text-[12px] font-bold tabular-nums transition active:scale-90',
                  !c.inMonth && 'opacity-30',
                  future ? 'text-slate-300 dark:text-slate-600' : pct >= 1 ? 'bg-emerald-500 text-white' : pct > 0 ? 'bg-emerald-300/60 text-emerald-950 dark:bg-emerald-700/50 dark:text-emerald-100' : p.planned ? 'bg-surface-2 text-slate-500' : 'text-slate-400',
                  c.date === today && 'ring-2 ring-slate-900 dark:ring-white',
                )}
              >
                {fromISO(c.date).getDate()}
              </button>
            )
          })}
        </div>
        <p className="mt-2 text-[11px] text-slate-400">날짜를 누르면 그날 화면으로 가요. 빈 칸은 휴식일.</p>
      </Card>

      <p className="px-1 text-center text-[11px] text-slate-400">
        <IconStopwatch size={11} className="mr-0.5 inline" /> 운동 시간은 기록을 연 시각(늦게 시작했으면 첫 세트 시각) 기준이에요.
      </p>
    </>
  )
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] font-semibold text-slate-400">{label}</div>
      <div className="font-extrabold tabular-nums">{value}</div>
    </div>
  )
}

function Meter({ label, done, total, color }: { label: string; done: number; total: number; color: string }) {
  const pct = total ? done / total : 0
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span className="font-semibold">{label}</span>
        <span className="tabular-nums text-slate-500">
          <b className="text-slate-800 dark:text-slate-100">{Math.round(pct * 100)}%</b> ({done}/{total})
        </span>
      </div>
      <ProgressBar pct={pct} color={color} />
    </div>
  )
}

// ───────────────── 최고 기록 ─────────────────
function PrTab() {
  const settings = useDoc<SettingsDoc>('settings')
  const skills = useDoc<SkillsDoc>('skills')
  const sessions = useAlive(() => db.sessions.toArray(), []) ?? []
  const manual = useAlive(() => db.strength.toArray(), []) ?? []
  const skillLogs = useAlive(() => db.skillLogs.toArray(), []) ?? []
  const runs = useAlive(() => db.runs.toArray(), []) ?? []
  const rows = useMemo(() => prBoard(sessions, manual, skillLogs, skills, runs, settings.bodyweight), [sessions, manual, skillLogs, skills, runs, settings.bodyweight])
  const groups: PrRow['group'][] = ['근력', '맨몸', '기술', '러닝']
  if (rows.length === 0) return <Empty icon={<IconTrophy size={32} />}>기록이 쌓이면 종목별 최고 기록이 여기 모여요</Empty>
  return (
    <>
      {groups.map((g) => {
        const list = rows.filter((r) => r.group === g)
        if (!list.length) return null
        return (
          <Card key={g} padded={false} className="overflow-hidden">
            <div className="flex items-center gap-1.5 border-b border-line px-4 py-2.5 text-[13px] font-bold text-slate-500">
              <IconTrophy size={15} className="text-amber-500" /> {g}
            </div>
            <ul className="divide-y divide-line">
              {list.map((r) => (
                <li key={r.label} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold">{r.label}</div>
                    <div className="text-[11px] text-slate-400">
                      {r.sub ? `${r.sub} · ` : ''}
                      {r.date ? formatKDate(r.date) : ''}
                    </div>
                  </div>
                  <div className="text-lg font-black tabular-nums">{r.value}</div>
                </li>
              ))}
            </ul>
          </Card>
        )
      })}
      <p className="px-1 text-[11px] leading-relaxed text-slate-400">근력은 추정 1RM(Epley + 남은 반복), 기술은 가장 높은 단계에서의 최고 기록이에요.</p>
    </>
  )
}

// ───────────────── 운동 기록 목록 ─────────────────
function SessionsTab() {
  const nav = useNavigate()
  const sessions = useAlive(() => db.sessions.orderBy('date').reverse().toArray(), []) ?? []
  const [q, setQ] = useState<string>('')

  // 많이 한 운동부터
  const names = useMemo(() => {
    const count = new Map<string, number>()
    sessions.forEach((s) => s.entries.forEach((e) => !e.isWarmup && e.track !== 'check' && e.sets.some((x) => x.done) && count.set(e.name, (count.get(e.name) ?? 0) + 1)))
    return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([n]) => n)
  }, [sessions])
  const short = (n: string) => n.replace(/\s*\(.*?\)\s*/g, ' ').trim()

  const settings = useDoc<SettingsDoc>('settings')
  // 고른 운동의 추이: 무게 운동은 추정 1RM, 맨몸은 최고 횟수, 시간 운동은 최고 초
  const trend = useMemo(() => {
    if (!q) return null
    let kind: 'e1rm' | 'reps' | 'sec' = 'reps'
    const pts: { date: string; value: number }[] = []
    for (const s of [...sessions].reverse()) {
      for (const e of s.entries) {
        if (e.name !== q) continue
        const done = e.sets.filter((x) => x.done)
        if (!done.length) continue
        if (e.track === 'weight' || e.track === 'weighted') {
          kind = 'e1rm'
          const bw = e.track === 'weighted' ? settings.bodyweight : 0
          const best = Math.max(0, ...done.filter((x) => (x.reps ?? 0) > 0).map((x) => e1rm((x.weight ?? 0) + bw, x.reps ?? 0, x.rpe) - bw))
          if (best > 0) pts.push({ date: s.date, value: round1(best) })
        } else if (e.track === 'time') {
          kind = 'sec'
          const best = Math.max(0, ...done.map((x) => x.seconds ?? 0))
          if (best > 0) pts.push({ date: s.date, value: best })
        } else {
          const best = Math.max(0, ...done.map((x) => x.reps ?? 0))
          if (best > 0) pts.push({ date: s.date, value: best })
        }
      }
    }
    return { kind, pts }
  }, [q, sessions, settings.bodyweight])

  const exerciseHistory = useMemo(() => {
    if (!q) return []
    const rows: { date: string; id: string; text: string; memo?: string }[] = []
    for (const s of sessions) {
      for (const e of s.entries) {
        if (e.name === q) {
          const t = setSummary(e)
          if (t) rows.push({ date: s.date, id: s.id, text: t, memo: e.memo })
        }
      }
    }
    return rows
  }, [q, sessions])

  return (
    <>
      {names.length > 0 && (
        <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
          <Chip active={!q} onClick={() => setQ('')} tone="dark">
            전체
          </Chip>
          {names.map((n) => (
            <Chip key={n} active={q === n} onClick={() => setQ(n)} tone="dark">
              {short(n)}
            </Chip>
          ))}
        </div>
      )}

      {q && trend && trend.pts.length > 0 && (
        <Card>
          <SectionTitle right={<span className="text-[11px] text-slate-400">최고 {Math.max(...trend.pts.map((p) => p.value))}{trend.kind === 'sec' ? '초' : trend.kind === 'reps' ? '회' : 'kg'}</span>}>
            {trend.kind === 'e1rm' ? '추정 1RM 추이' : trend.kind === 'sec' ? '최고 시간 추이' : '최고 횟수 추이'}
          </SectionTitle>
          <LineChart points={trend.pts} unit={trend.kind === 'sec' ? '초' : trend.kind === 'reps' ? '회' : 'kg'} decimals={trend.kind === 'e1rm' ? 1 : 0} color="#0ea5e9" />
        </Card>
      )}
      {q ? (
        exerciseHistory.length === 0 ? (
          <Empty>아직 기록이 없어요</Empty>
        ) : (
          exerciseHistory.map((r, i) => (
            <Card key={`${r.id}-${i}`} onClick={() => nav(`/session/${r.id}`)}>
              <div className="text-xs font-semibold text-slate-400">{formatKDate(r.date, true)}</div>
              <div className="mt-1 text-sm font-medium tabular-nums">{r.text}</div>
              {r.memo && <div className="mt-1 text-xs text-slate-500">📝 {r.memo}</div>}
            </Card>
          ))
        )
      ) : sessions.length === 0 ? (
        <Empty icon={<IconDumbbell size={32} />}>오늘 화면에서 '기록 시작'을 누르면 여기에 쌓여요</Empty>
      ) : (
        sessions.map((s) => {
          const work = s.entries.filter((e) => !e.isWarmup && e.track !== 'check')
          const done = work.reduce((a, e) => a + workSetsOf(e), 0)
          return (
            <Card key={s.id} onClick={() => nav(`/session/${s.id}`)}>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-400">{formatKDate(s.date, true)}</span>
                <span className="ml-auto flex items-center gap-1">
                  {s.rpe ? <Badge tone="violet">RPE {s.rpe}</Badge> : null}
                  {s.finishedAt ? <Badge tone="green">완료 · {Math.max(1, Math.round(sessionDurationMs(s) / 60000))}분</Badge> : <Badge tone="amber">진행 중</Badge>}
                </span>
              </div>
              <div className="mt-1 font-bold">{s.title}</div>
              <div className="mt-0.5 text-xs text-slate-500">
                {work.filter((e) => e.sets.some((x) => x.done)).length}종목 · {done}세트
                {s.note ? ` · ${s.note}` : ''}
              </div>
            </Card>
          )
        })
      )}
    </>
  )
}
