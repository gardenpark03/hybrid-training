import { useEffect, useMemo, useState } from 'react'
import { db, newId, remove, save, saveDoc, useAlive, useDoc } from '../lib/db'
import { addDays, dayKeyOf, formatKDate, todayISO } from '../lib/dates'
import { asymmetry, e1rm, paceText, round1, runCap, strengthHistory, verdictFor, weeklyWeights, weightAdvice, weekInfo } from '../lib/calc'
import { saveBody } from '../lib/actions'
import type { BodyLog, LiftKey, MeasureDoc, MeasureEntry, MeasureItem, RunLog, SettingsDoc, StrengthEntry } from '../lib/types'
import { DAY_LABEL } from '../lib/types'
import { MEASURE_CATS, measureDayOf } from '../data/measure'
import { Badge, Button, Card, Chip, Collapse, Empty, Field, NumInput, Page, SectionTitle, Segmented, Sheet, Stat, TextInput, confirmAsk, cx, toast } from '../components/ui'
import { LineChart } from '../components/LineChart'
import { RunSheet } from '../components/Sheets'
import { IconTrash } from '../components/Icons'

type Tab = 'measure' | 'body' | 'strength' | 'run'

export default function MeasurePage() {
  const [tab, setTab] = useState<Tab>(() => (sessionStorage.getItem('measure-tab') as Tab) || 'measure')
  useEffect(() => {
    sessionStorage.setItem('measure-tab', tab)
  }, [tab])
  return (
    <Page
      title="측정 · 기록"
      sub={
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'measure', label: '측정' },
            { value: 'body', label: '체중' },
            { value: 'strength', label: '근력' },
            { value: 'run', label: '러닝' },
          ]}
        />
      }
    >
      {tab === 'measure' && <MeasureTab />}
      {tab === 'body' && <BodyTab />}
      {tab === 'strength' && <StrengthTab />}
      {tab === 'run' && <RunTab />}
    </Page>
  )
}

// ───────────────── 측정 항목 ─────────────────
function MeasureTab() {
  const doc = useDoc<MeasureDoc>('measure')
  const settings = useDoc<SettingsDoc>('settings')
  const entries = useAlive(() => db.measures.toArray(), []) ?? []
  const [open, setOpen] = useState<MeasureItem | null>(null)
  const [cat, setCat] = useState<string>(() => (weekInfo(todayISO(), settings.startDate, settings.deloadEvery).isMeasureWeek ? '오늘' : '전체'))
  const today = todayISO()
  const wi = weekInfo(today, settings.startDate, settings.deloadEvery)

  const latest = useMemo(() => {
    const m = new Map<string, MeasureEntry>()
    for (const e of entries) {
      const cur = m.get(e.itemId)
      if (!cur || cur.date < e.date || (cur.date === e.date && cur.updatedAt < e.updatedAt)) m.set(e.itemId, e)
    }
    return m
  }, [entries])

  const baselineDone = doc.items.filter((it) => entries.some((e) => e.itemId === it.id && e.date >= settings.startDate)).length
  const cats = [...(wi.isMeasureWeek ? ['오늘'] : []), '전체', ...MEASURE_CATS.filter((c) => doc.items.some((i) => i.cat === c)), ...[...new Set(doc.items.map((i) => i.cat))].filter((c) => !(MEASURE_CATS as readonly string[]).includes(c))]
  const todayKey = dayKeyOf(today)
  const shown = doc.items.filter((i) => cat === '전체' || (cat === '오늘' ? measureDayOf(i) === todayKey : i.cat === cat))

  return (
    <>
      <Card>
        <SectionTitle right={<Badge tone="violet">{baselineDone}/{doc.items.length}</Badge>}>📏 기준값 측정 진행</SectionTitle>
        <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div className="h-full rounded-full bg-violet-500" style={{ width: `${(baselineDone / doc.items.length) * 100}%` }} />
        </div>
        <p className="mt-2 text-xs text-slate-500">시작일({formatKDate(settings.startDate)}) 이후 한 번이라도 잰 항목 수예요. 근력(추정 1RM)은 '근력' 탭에서 기록해요.</p>
      </Card>

      <Collapse title={wi.isMeasureWeek ? '측정 주 일정 (이번 주!)' : '측정 주 일정'} defaultOpen={wi.isMeasureWeek}>
        <ul className="space-y-1.5">
          {doc.schedule.map((s) => (
            <li key={s.day} className={cx('flex gap-2 rounded-xl px-3 py-2 text-sm', s.day === todayKey && wi.isMeasureWeek ? 'bg-violet-50 font-semibold dark:bg-violet-950/40' : 'bg-slate-50 dark:bg-slate-950/50')}>
              <span className="w-5 shrink-0 font-bold text-violet-600">{DAY_LABEL[s.day]}</span>
              <span className="leading-relaxed">{s.text}</span>
            </li>
          ))}
        </ul>
      </Collapse>

      <Collapse title="다시 재는 주기">
        <ul className="space-y-1 text-sm">
          {doc.cycles.map((c, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span className="text-slate-600 dark:text-slate-300">{c.what}</span>
              <span className="shrink-0 text-slate-500">{c.when}</span>
            </li>
          ))}
        </ul>
      </Collapse>

      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
        {cats.map((c) => (
          <Chip key={c} active={cat === c} onClick={() => setCat(c)}>
            {c}
          </Chip>
        ))}
      </div>

      <Card className="p-0">
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {shown.map((it) => {
            const e = latest.get(it.id)
            const v = verdictFor(it, e)
            const valueText = e
              ? it.kind === 'bilateral'
                ? `왼 ${e.left ?? '—'} · 오 ${e.right ?? '—'}`
                : `${e.value ?? '—'}`
              : '—'
            return (
              <li key={it.id}>
                <button type="button" className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setOpen(it)}>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">{it.name}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      {e && <span>{formatKDate(e.date)}</span>}
                      {v.text && v.level !== 'none' && (
                        <Badge tone={v.level === 'alert' ? 'rose' : v.level === 'warn' ? 'amber' : 'green'}>{v.text}</Badge>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className={cx('text-sm font-bold tabular-nums', !e && 'text-slate-300 dark:text-slate-600')}>{valueText}</div>
                    <div className="text-[11px] text-slate-400">{it.unit}</div>
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
      </Card>

      <Collapse title="측정 항목 편집">
        <MeasureItemsEditor doc={doc} />
      </Collapse>

      {open && <MeasureSheet item={open} entries={entries.filter((e) => e.itemId === open.id)} onClose={() => setOpen(null)} />}
    </>
  )
}

export function MeasureSheet({ item, entries, onClose }: { item: MeasureItem; entries: MeasureEntry[]; onClose: () => void }) {
  const [date, setDate] = useState(todayISO())
  const [value, setValue] = useState<number | undefined>()
  const [left, setLeft] = useState<number | undefined>()
  const [right, setRight] = useState<number | undefined>()
  const [first, setFirst] = useState<'L' | 'R' | undefined>()
  const [note, setNote] = useState('')
  const bi = item.kind === 'bilateral'
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date))
  const preview = bi ? verdictFor(item, { id: '', updatedAt: 0, date, itemId: item.id, left, right }) : verdictFor(item, { id: '', updatedAt: 0, date, itemId: item.id, value })

  async function submit() {
    if (bi ? left == null || right == null : value == null) {
      toast(bi ? '왼쪽·오른쪽 값을 입력하세요' : '값을 입력하세요')
      return
    }
    const e: MeasureEntry = { id: newId(), updatedAt: 0, date, itemId: item.id, value: bi ? undefined : value, left: bi ? left : undefined, right: bi ? right : undefined, first, note: note.trim() || undefined }
    await save('measures', e)
    if (item.id === 'bw' && value != null) await saveBody(date, { weight: value })
    if (item.id === 'waist' && value != null) await saveBody(date, { waist: value })
    toast('측정 저장')
    setValue(undefined)
    setLeft(undefined)
    setRight(undefined)
    setNote('')
  }

  const points = bi
    ? sorted.filter((e) => e.left != null && e.right != null).map((e) => ({ date: e.date, value: (asymmetry(e.left, e.right) ?? 0) * 100 }))
    : sorted.filter((e) => e.value != null).map((e) => ({ date: e.date, value: e.value! }))

  return (
    <Sheet open onClose={onClose} title={item.name} footer={<Button className="w-full" onClick={submit}>저장</Button>}>
      {item.how && <p className="rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">{item.how}</p>}
      <Field label="날짜">
        <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      {bi ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`왼쪽 (${item.unit})`}>
              <NumInput value={left} onChange={setLeft} />
            </Field>
            <Field label={`오른쪽 (${item.unit})`}>
              <NumInput value={right} onChange={setRight} />
            </Field>
          </div>
          <Field label="먼저 한 쪽 (선택)">
            <div className="flex gap-2">
              <Chip active={first === 'L'} onClick={() => setFirst(first === 'L' ? undefined : 'L')}>왼쪽 먼저</Chip>
              <Chip active={first === 'R'} onClick={() => setFirst(first === 'R' ? undefined : 'R')}>오른쪽 먼저</Chip>
            </div>
          </Field>
        </>
      ) : (
        <Field label={`값 (${item.unit})`}>
          <NumInput value={value} onChange={setValue} />
        </Field>
      )}
      {preview.level !== 'none' && preview.text && (
        <p className={cx('rounded-xl px-3 py-2 text-sm font-medium', preview.level === 'alert' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300' : preview.level === 'warn' ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300')}>
          판정: {preview.text}
        </p>
      )}
      <Field label="메모">
        <TextInput value={note} onChange={(e) => setNote(e.target.value)} placeholder="방향, 조건 등" />
      </Field>

      <div className="pt-2">
        <div className="mb-1 text-xs font-semibold text-slate-500">{bi ? '좌우 차이 (%) 추이' : '추이'}</div>
        <LineChart points={points} unit={bi ? '%' : item.unit} target={bi ? 15 : undefined} />
      </div>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {sorted.map((e) => {
          const v = verdictFor(item, e)
          return (
            <li key={e.id} className="flex items-center gap-2 py-2 text-sm">
              <span className="w-24 shrink-0 text-xs text-slate-400">{formatKDate(e.date)}</span>
              <span className="flex-1 font-semibold">
                {bi ? `왼 ${e.left} · 오 ${e.right}` : e.value}
                {e.first && <span className="ml-1 text-xs font-normal text-slate-400">({e.first === 'L' ? '왼' : '오'} 먼저)</span>}
                {v.text && <div className="text-xs font-normal text-slate-500">{v.text}</div>}
                {e.note && <div className="text-xs font-normal text-slate-400">{e.note}</div>}
              </span>
              <button type="button" aria-label="삭제" className="p-1.5 text-slate-400" onClick={() => confirmAsk('이 측정을 삭제할까요?') && void remove('measures', e.id)}>
                <IconTrash size={16} />
              </button>
            </li>
          )
        })}
      </ul>
    </Sheet>
  )
}

function MeasureItemsEditor({ doc }: { doc: MeasureDoc }) {
  const [name, setName] = useState('')
  const [unit, setUnit] = useState('')
  const [cat, setCat] = useState('몸 상태')
  const [bi, setBi] = useState(false)
  return (
    <div className="space-y-3">
      <ul className="max-h-72 space-y-1 overflow-y-auto">
        {doc.items.map((it) => (
          <li key={it.id} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-sm dark:bg-slate-950/50">
            <span className="flex-1">
              <span className="text-xs text-slate-400">{it.cat} · </span>
              {it.name}
            </span>
            <button
              type="button"
              aria-label="항목 삭제"
              className="p-1 text-slate-400"
              onClick={() => confirmAsk(`'${it.name}' 항목을 목록에서 뺄까요? (기록은 남아요)`) && void saveDoc({ ...doc, items: doc.items.filter((x) => x.id !== it.id) })}
            >
              <IconTrash size={15} />
            </button>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-2 gap-2">
        <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="새 항목 이름" />
        <TextInput value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="단위 (cm, 초…)" />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {MEASURE_CATS.map((c) => (
          <Chip key={c} active={cat === c} onClick={() => setCat(c)}>
            {c}
          </Chip>
        ))}
      </div>
      <Chip active={bi} onClick={() => setBi(!bi)}>
        좌우 따로
      </Chip>
      <Button
        className="w-full"
        variant="soft"
        disabled={!name.trim()}
        onClick={() => {
          void saveDoc({ ...doc, items: [...doc.items, { id: newId(), cat, name: name.trim(), unit: unit.trim(), kind: bi ? 'bilateral' : 'single' }] })
          setName('')
          setUnit('')
          toast('항목 추가')
        }}
      >
        항목 추가
      </Button>
    </div>
  )
}

// ───────────────── 체중 ─────────────────
function BodyTab() {
  const settings = useDoc<SettingsDoc>('settings')
  const logs = useAlive(() => db.bodyLogs.orderBy('date').toArray(), []) ?? []
  const [date, setDate] = useState(todayISO())
  const cur = logs.find((l) => l.date === date)
  const weeks = weeklyWeights(logs)
  const advice = weightAdvice(weeks, settings.weightGainMin, settings.weightGainMax)
  const weightPts = logs.filter((l) => l.weight != null).map((l) => ({ date: l.date, value: l.weight! }))
  const waistPts = logs.filter((l) => l.waist != null).map((l) => ({ date: l.date, value: l.waist! }))

  return (
    <>
      <Card>
        <SectionTitle>기록하기</SectionTitle>
        <Field label="날짜">
          <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Field label="아침 공복 체중 (kg)">
            <NumInput value={cur?.weight} onChange={(v) => saveBody(date, { weight: v })} />
          </Field>
          <Field label="허리 둘레 (cm)">
            <NumInput value={cur?.waist} onChange={(v) => saveBody(date, { waist: v })} />
          </Field>
          <Field label="수면 (시간)">
            <NumInput value={cur?.sleep} onChange={(v) => saveBody(date, { sleep: v })} />
          </Field>
          <Field label="안정시 심박">
            <NumInput value={cur?.rhr} onChange={(v) => saveBody(date, { rhr: v })} />
          </Field>
        </div>
        <p className="mt-2 text-xs text-slate-400">입력하면 바로 저장돼요. 체중은 주 3회 이상 아침 공복으로.</p>
      </Card>

      {advice && (
        <Card className="border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40">
          <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">{advice}</p>
          <p className="mt-1 text-xs text-emerald-700/80 dark:text-emerald-300/70">목표: 주 +{settings.weightGainMin}~{settings.weightGainMax}kg (설정에서 변경)</p>
        </Card>
      )}

      <Card>
        <SectionTitle>체중 추이</SectionTitle>
        <LineChart points={weightPts} unit="kg" />
      </Card>

      <Card>
        <SectionTitle>주간 평균</SectionTitle>
        {weeks.length === 0 ? (
          <Empty>체중을 기록하면 주간 평균이 계산돼요</Empty>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-400">
                <th className="pb-1 font-semibold">주 (월요일)</th>
                <th className="pb-1 text-right font-semibold">평균</th>
                <th className="pb-1 text-right font-semibold">변화</th>
                <th className="pb-1 text-right font-semibold">횟수</th>
              </tr>
            </thead>
            <tbody>
              {[...weeks].reverse().map((w) => {
                const inRange = w.change != null && w.change >= settings.weightGainMin && w.change <= settings.weightGainMax
                return (
                  <tr key={w.monday} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-1.5">{formatKDate(w.monday)}</td>
                    <td className="py-1.5 text-right font-semibold tabular-nums">{w.avg.toFixed(1)}</td>
                    <td className={cx('py-1.5 text-right tabular-nums', w.change == null ? 'text-slate-300' : inRange ? 'text-emerald-600' : 'text-amber-600')}>
                      {w.change == null ? '—' : `${w.change >= 0 ? '+' : ''}${w.change.toFixed(2)}`}
                    </td>
                    <td className="py-1.5 text-right text-slate-400">{w.count}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Card>

      {waistPts.length > 0 && (
        <Card>
          <SectionTitle>허리 둘레</SectionTitle>
          <LineChart points={waistPts} unit="cm" color="#8b5cf6" />
        </Card>
      )}

      <Card>
        <SectionTitle>최근 기록</SectionTitle>
        <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
          {[...logs].reverse().slice(0, 21).map((l: BodyLog) => (
            <li key={l.id} className="flex items-center gap-2 py-1.5">
              <span className="w-24 shrink-0 text-xs text-slate-400">{formatKDate(l.date)}</span>
              <span className="flex-1 text-xs text-slate-600 dark:text-slate-300">
                {[l.weight != null && `${l.weight}kg`, l.waist != null && `허리 ${l.waist}`, l.sleep != null && `수면 ${l.sleep}h`, l.rhr != null && `심박 ${l.rhr}`, l.condition != null && `컨디션 ${l.condition}`].filter(Boolean).join(' · ')}
              </span>
              <button type="button" aria-label="삭제" className="p-1 text-slate-400" onClick={() => confirmAsk('이 날 기록을 삭제할까요?') && void remove('bodyLogs', l.id)}>
                <IconTrash size={15} />
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </>
  )
}

// ───────────────── 근력 ─────────────────
const LIFTS: { key: LiftKey; label: string; weighted?: boolean }[] = [
  { key: 'bench', label: '벤치' },
  { key: 'squat', label: '스쿼트' },
  { key: 'deadlift', label: '데드' },
  { key: 'ohp', label: 'OHP' },
  { key: 'wpu', label: '중량 풀업', weighted: true },
  { key: 'wdip', label: '중량 딥스', weighted: true },
]

function StrengthTab() {
  const settings = useDoc<SettingsDoc>('settings')
  const manual = useAlive(() => db.strength.toArray(), []) ?? []
  const sessions = useAlive(() => db.sessions.toArray(), []) ?? []
  const [lift, setLift] = useState<LiftKey>('bench')
  const [open, setOpen] = useState(false)
  const meta = LIFTS.find((l) => l.key === lift)!
  const hist = strengthHistory(lift, manual, sessions, settings.bodyweight)
  const pts = hist.map((h) => ({ date: h.date, value: meta.weighted ? h.added ?? 0 : h.value }))
  const best = pts.length ? Math.max(...pts.map((p) => p.value)) : null
  const latest = pts[pts.length - 1]

  return (
    <>
      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
        {LIFTS.map((l) => (
          <Chip key={l.key} active={lift === l.key} onClick={() => setLift(l.key)}>
            {l.label}
          </Chip>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Stat label={`최근 추정 1RM${meta.weighted ? ' (추가 무게)' : ''}`} value={latest ? `${meta.weighted ? '+' : ''}${round1(latest.value)}kg` : '—'} sub={latest ? formatKDate(latest.date) : undefined} />
        <Stat label="최고" value={best != null ? `${meta.weighted ? '+' : ''}${round1(best)}kg` : '—'} />
      </div>
      <Card>
        <SectionTitle right={<Button size="sm" onClick={() => setOpen(true)}>+ 3–5RM 기록</Button>}>추정 1RM 추이</SectionTitle>
        <LineChart points={pts} unit="kg" />
        <p className="mt-2 text-xs text-slate-400">
          운동 기록에서 무게·횟수·RPE를 입력한 세트도 자동으로 반영돼요. Epley 공식 + 남은 반복(10 − RPE). ±5kg 안의 변화는 측정 오차일 수 있어요 (Grgic 2020).
        </p>
      </Card>
      <Card>
        <SectionTitle>직접 기록한 3–5RM</SectionTitle>
        {manual.filter((m) => m.lift === lift).length === 0 ? (
          <Empty>측정 주에 3–5RM @RPE 8–9로 재서 기록하세요</Empty>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {manual
              .filter((m) => m.lift === lift)
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((m) => {
                const bw = meta.weighted ? m.bodyweight ?? settings.bodyweight : 0
                const v = e1rm(m.load + bw, m.reps, m.rpe) - bw
                return (
                  <li key={m.id} className="flex items-center gap-2 py-2">
                    <span className="w-24 shrink-0 text-xs text-slate-400">{formatKDate(m.date)}</span>
                    <span className="flex-1">
                      {meta.weighted ? `+${m.load}` : m.load}kg × {m.reps} @RPE {m.rpe}
                      <span className="ml-2 text-xs font-semibold text-emerald-600">→ {meta.weighted ? '+' : ''}{round1(v)}kg</span>
                    </span>
                    <button type="button" aria-label="삭제" className="p-1 text-slate-400" onClick={() => confirmAsk('삭제할까요?') && void remove('strength', m.id)}>
                      <IconTrash size={15} />
                    </button>
                  </li>
                )
              })}
          </ul>
        )}
      </Card>
      <StrengthSheet open={open} onClose={() => setOpen(false)} lift={lift} weighted={!!meta.weighted} bodyweight={settings.bodyweight} />
    </>
  )
}

function StrengthSheet({ open, onClose, lift, weighted, bodyweight }: { open: boolean; onClose: () => void; lift: LiftKey; weighted: boolean; bodyweight: number }) {
  const [date, setDate] = useState(todayISO())
  const [bw, setBw] = useState<number | undefined>(bodyweight)
  const [load, setLoad] = useState<number | undefined>()
  const [reps, setReps] = useState<number | undefined>()
  const [rpe, setRpe] = useState<number | undefined>(9)
  const b = weighted ? bw ?? bodyweight : 0
  const est = load != null && reps ? e1rm(load + b, reps, rpe) - b : null
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`${LIFTS.find((l) => l.key === lift)?.label} 3–5RM 기록`}
      footer={
        <Button
          className="w-full"
          onClick={async () => {
            if (load == null || !reps || !rpe) {
              toast('무게·횟수·RPE를 입력하세요')
              return
            }
            const s: StrengthEntry = { id: newId(), updatedAt: 0, date, lift, load, reps, rpe, bodyweight: weighted ? b : undefined }
            await save('strength', s)
            toast('근력 기록 저장')
            setLoad(undefined)
            setReps(undefined)
            onClose()
          }}
        >
          저장
        </Button>
      }
    >
      <Field label="날짜">
        <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      {weighted && (
        <Field label="체중 (kg)">
          <NumInput value={bw} onChange={setBw} />
        </Field>
      )}
      <div className="grid grid-cols-3 gap-2">
        <Field label={weighted ? '추가 무게' : '무게 (kg)'}>
          <NumInput value={load} onChange={setLoad} />
        </Field>
        <Field label="횟수">
          <NumInput value={reps} onChange={setReps} />
        </Field>
        <Field label="RPE">
          <NumInput value={rpe} onChange={setRpe} />
        </Field>
      </div>
      {est != null && (
        <p className="rounded-xl bg-emerald-50 px-3 py-2 text-center text-sm font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
          추정 1RM {weighted ? '+' : ''}
          {round1(est)}kg
        </p>
      )}
    </Sheet>
  )
}

// ───────────────── 러닝 ─────────────────
function RunTab() {
  const runs = useAlive(() => db.runs.orderBy('date').reverse().toArray(), []) ?? []
  const [open, setOpen] = useState(false)
  const [edit, setEdit] = useState<RunLog | undefined>()
  const today = todayISO()
  const cap = runCap(runs, today)
  const weekKm = runs.filter((r) => r.date > addDays(today, -7)).reduce((a, r) => a + r.distanceKm, 0)
  const fiveK = runs.filter((r) => r.type === '5km 기록').map((r) => ({ date: r.date, value: r.minutes }))

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <Stat label="오늘 러닝 상한" value={cap ? `${round1(cap)}km` : '—'} sub="지난 30일 최장 × 1.1" />
        <Stat label="최근 7일" value={`${round1(weekKm)}km`} />
      </div>
      <Button className="w-full" onClick={() => { setEdit(undefined); setOpen(true) }}>
        + 러닝 기록
      </Button>
      {fiveK.length > 0 && (
        <Card>
          <SectionTitle>5km 기록 (분)</SectionTitle>
          <LineChart points={fiveK} unit="분" color="#0ea5e9" />
        </Card>
      )}
      <Card className="p-0">
        {runs.length === 0 ? (
          <div className="p-4">
            <Empty>첫 러닝은 30분 이지런으로 기준을 잡아요</Empty>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {runs.map((r) => {
              const c = runCap(runs, r.date, r.id)
              const over = c != null && r.distanceKm > c
              return (
                <li key={r.id}>
                  <button type="button" className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => { setEdit(r); setOpen(true) }}>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs text-slate-400">
                        {formatKDate(r.date)} <Badge tone={r.type === '이지런' ? 'blue' : 'violet'}>{r.type}</Badge>
                        {over && <Badge tone="rose">상한 초과</Badge>}
                      </div>
                      <div className="mt-0.5 text-sm font-semibold">
                        {r.distanceKm}km · {r.minutes}분 · {paceText(r.distanceKm, r.minutes)}
                      </div>
                      {(r.hr || r.note) && <div className="text-xs text-slate-500">{[r.hr && `심박 ${r.hr}`, r.rpe && `RPE ${r.rpe}`, r.note].filter(Boolean).join(' · ')}</div>}
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
      {edit && (
        <Button variant="danger" className="w-full" onClick={() => confirmAsk('선택한 러닝 기록을 삭제할까요?') && void remove('runs', edit.id).then(() => setEdit(undefined))}>
          선택한 러닝 삭제 ({formatKDate(edit.date)})
        </Button>
      )}
      <RunSheet open={open} onClose={() => setOpen(false)} edit={edit} />
    </>
  )
}

