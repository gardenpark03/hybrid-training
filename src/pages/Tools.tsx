import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { db, useAlive, useDoc } from '../lib/db'
import { e1rm, round1, strengthHistory } from '../lib/calc'
import { formatDuration } from '../lib/dates'
import { percentTable } from '../lib/training'
import type { LiftKey, SettingsDoc } from '../lib/types'
import { Card, Chip, Field, NumInput, Page, SectionTitle, Segmented, Stepper } from '../components/ui'
import { PlateCalculator } from '../components/Plates'
import { CountdownTimer, HoldTimer, INTERVAL_PRESETS, IntervalTimer, Stopwatch, type IntervalPlan } from '../components/Timers'
import { Button } from '../components/ui'
import { IconStopwatch } from '../components/Icons'

type Tab = 'plates' | 'rm' | 'timer' | 'pace'

export default function ToolsPage() {
  const [params] = useSearchParams()
  const [tab, setTab] = useState<Tab>(() => (params.get('t') as Tab) || (sessionStorage.getItem('tools-tab') as Tab) || 'plates')
  useEffect(() => {
    sessionStorage.setItem('tools-tab', tab)
  }, [tab])
  return (
    <Page
      title="도구"
      back
      sub={
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'plates', label: '원판' },
            { value: 'rm', label: '1RM' },
            { value: 'timer', label: '타이머' },
            { value: 'pace', label: '러닝' },
          ]}
        />
      }
    >
      {tab === 'plates' && (
        <Card>
          <PlateCalculator initial={Number(params.get('w')) || 60} />
        </Card>
      )}
      {tab === 'rm' && <RmTool />}
      {tab === 'timer' && <TimerTool />}
      {tab === 'pace' && <PaceTool />}
    </Page>
  )
}

// ───────── 1RM ─────────
const LIFTS: { key: LiftKey; label: string; weighted?: boolean }[] = [
  { key: 'bench', label: '벤치' },
  { key: 'squat', label: '스쿼트' },
  { key: 'deadlift', label: '데드' },
  { key: 'ohp', label: 'OHP' },
  { key: 'wpu', label: '중량 풀업', weighted: true },
  { key: 'wdip', label: '중량 딥스', weighted: true },
]

function RmTool() {
  const settings = useDoc<SettingsDoc>('settings')
  const manual = useAlive(() => db.strength.toArray(), []) ?? []
  const sessions = useAlive(() => db.sessions.toArray(), []) ?? []
  const [load, setLoad] = useState<number | undefined>(100)
  const [reps, setReps] = useState<number | undefined>(5)
  const [rpe, setRpe] = useState<number | undefined>(8)
  const est = load && reps ? e1rm(load, reps, rpe) : 0
  const table = useMemo(() => (est ? percentTable(est) : []), [est])

  return (
    <>
      <Card>
        <SectionTitle>내 기록으로 불러오기</SectionTitle>
        <div className="flex flex-wrap gap-1.5">
          {LIFTS.map((l) => {
            const h = strengthHistory(l.key, manual, sessions, settings.bodyweight)
            const last = h[h.length - 1]
            return (
              <Chip
                key={l.key}
                onClick={() => {
                  if (!last) return
                  // 추정 1RM을 1회 RPE 10으로 넣으면 표가 그대로 나옴
                  setLoad(round1(last.value))
                  setReps(1)
                  setRpe(10)
                }}
                className={last ? '' : 'opacity-40'}
              >
                {l.label}
                {last ? ` ${l.weighted ? `+${round1(last.added ?? 0)}` : round1(last.value)}` : ''}
              </Chip>
            )
          })}
        </div>
        <p className="mt-2 text-[11px] text-slate-400">중량 풀업·딥스는 체중을 더한 전체 무게예요 (체중 {settings.bodyweight}kg).</p>
      </Card>
      <Card>
        <div className="grid grid-cols-3 gap-2">
          <Field label="무게 (kg)">
            <NumInput value={load} onChange={setLoad} />
          </Field>
          <Field label="횟수">
            <NumInput value={reps} onChange={setReps} integer />
          </Field>
          <Field label="RPE">
            <NumInput value={rpe} onChange={setRpe} />
          </Field>
        </div>
        <div className="mt-4 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 p-4 text-center text-white">
          <div className="text-xs font-semibold opacity-90">추정 1RM</div>
          <div className="text-4xl font-black tabular-nums">{est ? `${round1(est)}kg` : '—'}</div>
          <div className="mt-1 text-[11px] opacity-80">Epley + 남은 반복(10 − RPE)</div>
        </div>
      </Card>
      {table.length > 0 && (
        <Card padded={false}>
          <div className="grid grid-cols-3 border-b border-line px-4 py-2 text-[11px] font-semibold text-slate-400">
            <span>강도</span>
            <span className="text-center">무게</span>
            <span className="text-right">대략 횟수</span>
          </div>
          <ul className="divide-y divide-line">
            {table.map((r) => (
              <li key={r.pct} className="grid grid-cols-3 px-4 py-2.5 text-sm tabular-nums">
                <span className="font-semibold text-slate-500">{r.pct}%</span>
                <span className="text-center font-bold">{r.weight}kg</span>
                <span className="text-right text-slate-500">{r.reps}회</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  )
}

// ───────── 타이머 ─────────
type TimerMode = 'interval' | 'countdown' | 'stopwatch' | 'hold'

function TimerTool() {
  const [mode, setMode] = useState<TimerMode>(() => (sessionStorage.getItem('timer-mode') as TimerMode) || 'interval')
  const [preset, setPreset] = useState(0)
  const [custom, setCustom] = useState<IntervalPlan>({ label: '직접', work: 60, rest: 60, rounds: 5 })
  const [holdOpen, setHoldOpen] = useState(false)
  useEffect(() => {
    sessionStorage.setItem('timer-mode', mode)
  }, [mode])
  const plan = preset >= 0 ? INTERVAL_PRESETS[preset] : custom

  return (
    <>
      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
        {(
          [
            ['interval', '인터벌'],
            ['countdown', '카운트다운'],
            ['stopwatch', '스톱워치'],
            ['hold', '홀드'],
          ] as [TimerMode, string][]
        ).map(([k, l]) => (
          <Chip key={k} active={mode === k} tone="dark" onClick={() => setMode(k)}>
            {l}
          </Chip>
        ))}
      </div>
      {mode === 'interval' && (
        <>
          <Card>
            <SectionTitle>프로그램</SectionTitle>
            <div className="flex flex-wrap gap-1.5">
              {INTERVAL_PRESETS.map((p, i) => (
                <Chip key={p.label} active={preset === i} onClick={() => setPreset(i)} className="text-xs">
                  {p.label}
                </Chip>
              ))}
              <Chip active={preset === -1} onClick={() => setPreset(-1)} className="text-xs">
                직접 설정
              </Chip>
            </div>
            {preset === -1 && (
              <div className="mt-3 space-y-2">
                <Field label="운동 (초)">
                  <Stepper value={custom.work} step={5} min={5} max={1800} onChange={(v) => setCustom({ ...custom, work: v })} label="운동 시간" suffix="초" />
                </Field>
                <Field label="회복 (초)">
                  <Stepper value={custom.rest} step={5} min={0} max={900} onChange={(v) => setCustom({ ...custom, rest: v })} label="회복 시간" suffix="초" />
                </Field>
                <Field label="반복">
                  <Stepper value={custom.rounds} step={1} min={1} max={30} onChange={(v) => setCustom({ ...custom, rounds: v })} label="반복" suffix="회" />
                </Field>
              </div>
            )}
          </Card>
          <IntervalTimer plan={plan} />
        </>
      )}
      {mode === 'countdown' && <CountdownTimer />}
      {mode === 'stopwatch' && <Stopwatch />}
      {mode === 'hold' && (
        <Card>
          <SectionTitle>홀드 타이머</SectionTitle>
          <p className="mb-3 text-sm text-slate-500">프론트레버·플란체·L-sit 홀드를 3·2·1 카운트다운으로 재요. 운동 기록 화면의 시간 세트에서 ⏱를 누르면 바로 기록돼요.</p>
          <Button size="lg" className="w-full" onClick={() => setHoldOpen(true)}>
            <IconStopwatch size={20} /> 홀드 타이머 열기
          </Button>
          <HoldTimer open={holdOpen} onClose={() => setHoldOpen(false)} title="홀드 타이머" />
        </Card>
      )}
    </>
  )
}

// ───────── 러닝 ─────────
function PaceTool() {
  const [km, setKm] = useState<number | undefined>(5)
  const [min, setMin] = useState<number | undefined>(25)
  const [age, setAge] = useState<number | undefined>(() => Number(localStorage.getItem('age')) || new Date().getFullYear() - 2003)
  const [paceMin, setPaceMin] = useState<number | undefined>(5)
  const [paceSec, setPaceSec] = useState<number | undefined>(30)
  useEffect(() => {
    if (age) localStorage.setItem('age', String(age))
  }, [age])

  const pace = km && min ? (min * 60) / km : 0
  const targetPace = (paceMin ?? 0) * 60 + (paceSec ?? 0)
  // 최대 심박 추정 (Tanaka 2001): 208 − 0.7 × 나이
  const hrMax = age ? Math.round(208 - 0.7 * age) : 0
  const zones = hrMax
    ? [
        { name: '이지 (대화 가능)', lo: 0.6, hi: 0.75, note: '금요일 이지런 · 150 이하 권장' },
        { name: '템포', lo: 0.8, hi: 0.87 },
        { name: '역치', lo: 0.87, hi: 0.92, note: '월요일 역치 5분 반복' },
        { name: '인터벌 (VO₂max)', lo: 0.9, hi: 0.95, note: '월요일 인터벌 4분 × 4' },
      ]
    : []

  return (
    <>
      <Card>
        <SectionTitle>페이스 계산</SectionTitle>
        <div className="grid grid-cols-2 gap-2">
          <Field label="거리 (km)">
            <NumInput value={km} onChange={setKm} />
          </Field>
          <Field label="시간 (분)">
            <NumInput value={min} onChange={setMin} />
          </Field>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-2xl bg-surface-2 p-3">
            <div className="text-[11px] font-semibold text-slate-500">페이스</div>
            <div className="text-2xl font-black tabular-nums">{pace ? `${formatDuration(pace)}` : '—'}</div>
            <div className="text-[11px] text-slate-400">/km</div>
          </div>
          <div className="rounded-2xl bg-surface-2 p-3">
            <div className="text-[11px] font-semibold text-slate-500">속도</div>
            <div className="text-2xl font-black tabular-nums">{km && min ? round1((km / min) * 60) : '—'}</div>
            <div className="text-[11px] text-slate-400">km/h</div>
          </div>
        </div>
      </Card>

      <Card>
        <SectionTitle>목표 페이스 → 완주 시간</SectionTitle>
        <div className="grid grid-cols-2 gap-2">
          <Field label="분">
            <NumInput value={paceMin} onChange={setPaceMin} integer />
          </Field>
          <Field label="초">
            <NumInput value={paceSec} onChange={setPaceSec} integer />
          </Field>
        </div>
        {targetPace > 0 && (
          <ul className="mt-3 divide-y divide-line text-sm">
            {[1, 3, 5, 10].map((d) => (
              <li key={d} className="flex justify-between py-2 tabular-nums">
                <span className="text-slate-500">{d}km</span>
                <span className="font-bold">{formatDuration(targetPace * d)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <SectionTitle>심박 구간</SectionTitle>
        <div className="grid grid-cols-2 gap-2">
          <Field label="나이">
            <NumInput value={age} onChange={setAge} integer />
          </Field>
          <div className="rounded-2xl bg-surface-2 p-3 text-center">
            <div className="text-[11px] font-semibold text-slate-500">추정 최대 심박</div>
            <div className="text-2xl font-black tabular-nums">{hrMax || '—'}</div>
          </div>
        </div>
        {zones.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {zones.map((z) => (
              <li key={z.name} className="flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold">{z.name}</div>
                  {z.note && <div className="text-[11px] text-slate-500">{z.note}</div>}
                </div>
                <div className="text-sm font-bold tabular-nums">
                  {Math.round(hrMax * z.lo)}–{Math.round(hrMax * z.hi)}
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-[11px] leading-relaxed text-slate-400">최대 심박 = 208 − 0.7 × 나이 (Tanaka 2001). 실제와 ±10 정도 차이 날 수 있어요.</p>
      </Card>
    </>
  )
}
