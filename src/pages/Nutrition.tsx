import { useEffect, useState } from 'react'
import { newId, saveDoc, useDoc } from '../lib/db'
import { dayKeyOf, todayISO } from '../lib/dates'
import type { DayKey, DayType, NutritionDoc, Supplement, Targets, TimelineItem } from '../lib/types'
import { DAY_KEYS, DAY_LABEL, DAY_TYPE_LABEL } from '../lib/types'
import { Badge, Button, Card, Chip, Collapse, Field, NumInput, Page, SectionTitle, Segmented, Sheet, TextArea, TextInput, cx, toast, undoToast } from '../components/ui'
import { StringListEditor } from '../components/Editors'
import { IconBolt, IconDrop, IconEdit, IconFood, IconPill, IconPlus, IconTrash } from '../components/Icons'
import { itemsForDay } from './Today'

type Tab = 'day' | 'edit' | 'sup' | 'rule'

export default function NutritionPage() {
  const n = useDoc<NutritionDoc>('nutrition')
  const [tab, setTab] = useState<Tab>(() => (sessionStorage.getItem('nut-tab') as Tab) || 'day')
  useEffect(() => {
    sessionStorage.setItem('nut-tab', tab)
  }, [tab])
  const save = (patch: Partial<NutritionDoc>) => saveDoc({ ...n, ...patch })

  return (
    <Page
      title="식단 · 영양제"
      sub={
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'day', label: '요일별' },
            { value: 'edit', label: '식단 편집' },
            { value: 'sup', label: '영양제' },
            { value: 'rule', label: '규칙' },
          ]}
        />
      }
    >
      {tab === 'day' && <DayView n={n} />}
      {tab === 'edit' && <EditView n={n} save={save} />}
      {tab === 'sup' && <SupView n={n} save={save} />}
      {tab === 'rule' && <RuleView n={n} save={save} />}
    </Page>
  )
}

const KIND_STYLE: Record<TimelineItem['kind'], { Icon: typeof IconFood; cls: string }> = {
  meal: { Icon: IconFood, cls: 'bg-emerald-500 text-white' },
  supplement: { Icon: IconPill, cls: 'bg-violet-500 text-white' },
  activity: { Icon: IconBolt, cls: 'bg-amber-500 text-white' },
  water: { Icon: IconDrop, cls: 'bg-sky-500 text-white' },
}

function DayView({ n }: { n: NutritionDoc }) {
  const todayKey = dayKeyOf(todayISO())
  const [day, setDay] = useState<DayKey>(todayKey)
  const dt = n.dayTypeOf[day]
  const items = itemsForDay(n, day)
  const t = n.targets[dt]
  const kcal = items.reduce((a, i) => a + (i.kcal ?? 0), 0)
  const supName = (id: string) => n.supplements.find((s) => s.id === id)?.name ?? id
  const tiles: { label: string; value: string }[] = [
    { label: '열량', value: t.kcal },
    { label: '단백질', value: t.protein },
    { label: '물', value: t.water },
    { label: '식이섬유', value: t.fiber },
    { label: '나트륨', value: t.sodium },
    { label: '시간표 합계', value: `약 ${kcal.toLocaleString()}kcal` },
  ]
  return (
    <>
      <div className="flex gap-1.5">
        {DAY_KEYS.map((k) => (
          <Chip key={k} active={day === k} onClick={() => setDay(k)} className="relative flex-1 px-0">
            {DAY_LABEL[k]}
            {k === todayKey && <span className={cx('absolute top-1 right-1.5 h-1.5 w-1.5 rounded-full', day === k ? 'bg-white' : 'bg-emerald-500')} />}
          </Chip>
        ))}
      </div>
      <Card>
        <SectionTitle right={<Badge tone="green">{DAY_TYPE_LABEL[dt]}</Badge>}>
          {DAY_LABEL[day]}요일 목표{day === todayKey ? ' · 오늘' : ''}
        </SectionTitle>
        <div className="grid grid-cols-3 gap-1.5">
          {tiles.map((x) => (
            <div key={x.label} className="rounded-2xl bg-surface-2 px-2.5 py-2">
              <div className="text-[10px] font-semibold text-slate-400">{x.label}</div>
              <div className="text-[13px] leading-snug font-bold">{x.value}</div>
            </div>
          ))}
        </div>
        {n.dayNotes[day] && <p className="mt-3 rounded-2xl bg-emerald-500/10 px-3 py-2.5 text-xs leading-relaxed text-emerald-900 dark:text-emerald-200">💡 {n.dayNotes[day]}</p>}
      </Card>
      <Card>
        <SectionTitle>하루 흐름</SectionTitle>
        <ol className="relative">
          {items.map((i, idx) => {
            const k = KIND_STYLE[i.kind] ?? KIND_STYLE.meal
            return (
              <li key={i.id} className="relative flex gap-3 pb-4 last:pb-0">
                {idx < items.length - 1 && <span className="absolute top-8 bottom-0 left-[15px] w-px bg-slate-900/10 dark:bg-white/10" />}
                <span className={cx('relative z-[1] flex h-8 w-8 shrink-0 items-center justify-center rounded-full', k.cls)}>
                  <k.Icon size={16} />
                </span>
                <div className="min-w-0 flex-1 pt-0.5">
                  <div className="flex items-baseline gap-2">
                    <span className="text-xs font-bold tabular-nums text-slate-400">{i.time}</span>
                    <span className="text-sm font-semibold">{i.title}</span>
                    {i.kcal ? <span className="ml-auto shrink-0 text-[11px] font-semibold text-slate-400">{i.kcal}kcal</span> : null}
                  </div>
                  {i.detail && <div className="mt-0.5 text-xs leading-relaxed text-slate-500">{i.detail}</div>}
                  {i.supplements?.length ? (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {i.supplements.map((s) => (
                        <span key={s} className="rounded-full bg-violet-500/10 px-2 py-0.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                          💊 {supName(s)}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ol>
      </Card>
      <p className="px-1 text-xs text-slate-400">오늘 먹은 건 '오늘' 화면에서 체크해요.</p>
    </>
  )
}

function EditView({ n, save }: { n: NutritionDoc; save: (p: Partial<NutritionDoc>) => void }) {
  const [edit, setEdit] = useState<TimelineItem | null>(null)
  const [targetType, setTargetType] = useState<DayType | null>(null)
  const sorted = n.timeline
  return (
    <>
      <Card padded={false} className="overflow-hidden">
        <div className="flex items-center justify-between px-4 pt-3">
          <h2 className="text-[15px] font-semibold">하루 시간표</h2>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setEdit({ id: newId(), time: '', title: '', kind: 'meal' })}
          >
            <IconPlus size={16} /> 추가
          </Button>
        </div>
        <ul className="mt-2 divide-y divide-line">
          {sorted.map((i) => (
            <li key={i.id}>
              <button type="button" className="flex w-full gap-3 px-4 py-2.5 text-left transition active:bg-black/[0.03] dark:active:bg-white/[0.04]" onClick={() => setEdit(i)}>
                <div className="w-14 shrink-0 text-xs font-semibold text-slate-400">{i.time}</div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{i.title}</div>
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {i.dayTypes?.map((d) => <Badge key={d}>{DAY_TYPE_LABEL[d]}</Badge>)}
                    {i.days?.length ? <Badge tone="blue">{i.days.map((d) => DAY_LABEL[d]).join('·')}</Badge> : null}
                    {i.kcal ? <Badge tone="amber">{i.kcal}kcal</Badge> : null}
                  </div>
                </div>
                <IconEdit size={16} className="text-slate-300" />
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <SectionTitle>요일 → 날 종류</SectionTitle>
        <div className="space-y-2">
          {DAY_KEYS.map((k) => (
            <div key={k} className="flex items-center gap-2">
              <span className="w-6 text-sm font-bold">{DAY_LABEL[k]}</span>
              {(Object.keys(DAY_TYPE_LABEL) as DayType[]).map((t) => (
                <Chip key={t} active={n.dayTypeOf[k] === t} onClick={() => save({ dayTypeOf: { ...n.dayTypeOf, [k]: t } })} className="px-2.5 text-xs">
                  {DAY_TYPE_LABEL[t]}
                </Chip>
              ))}
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <SectionTitle>하루 목표</SectionTitle>
        <div className="space-y-2">
          {(Object.keys(DAY_TYPE_LABEL) as DayType[]).map((t) => (
            <button key={t} type="button" onClick={() => setTargetType(t)} className="flex w-full items-center gap-2 rounded-2xl bg-surface-2 px-3 py-2.5 text-left text-sm active:scale-[0.99]">
              <span className="flex-1 font-semibold">{DAY_TYPE_LABEL[t]}</span>
              <span className="text-xs text-slate-500">{n.targets[t].kcal} · {n.targets[t].protein}</span>
              <IconEdit size={15} className="text-slate-300" />
            </button>
          ))}
        </div>
      </Card>

      <Collapse title="요일별 메모">
        <div className="space-y-2">
          {DAY_KEYS.map((k) => (
            <Field key={k} label={`${DAY_LABEL[k]}요일`}>
              <TextArea value={n.dayNotes[k]} rows={2} onChange={(v) => save({ dayNotes: { ...n.dayNotes, [k]: v } })} />
            </Field>
          ))}
        </div>
      </Collapse>
      <Collapse title="고기 고르기">
        <StringListEditor items={n.meats} onChange={(meats) => save({ meats })} />
      </Collapse>
      <Collapse title="준비 루틴">
        <StringListEditor items={n.prep.map((p) => `${p.when}: ${p.what}`)} onChange={(arr) => save({ prep: arr.map((s) => { const [w, ...r] = s.split(':'); return r.length ? { when: w.trim(), what: r.join(':').trim() } : { when: '', what: s } }) })} />
      </Collapse>

      {edit && <TimelineSheet item={edit} n={n} onClose={() => setEdit(null)} save={save} />}
      {targetType && <TargetSheet type={targetType} n={n} onClose={() => setTargetType(null)} save={save} />}
    </>
  )
}

function TimelineSheet({ item, n, onClose, save }: { item: TimelineItem; n: NutritionDoc; onClose: () => void; save: (p: Partial<NutritionDoc>) => void }) {
  const [it, setIt] = useState<TimelineItem>(item)
  const exists = n.timeline.some((t) => t.id === item.id)
  const toggle = <T,>(arr: T[] | undefined, v: T): T[] => {
    const a = arr ?? []
    return a.includes(v) ? a.filter((x) => x !== v) : [...a, v]
  }
  function commit() {
    if (!it.title.trim()) {
      toast('제목을 입력하세요')
      return
    }
    const clean = { ...it, dayTypes: it.dayTypes?.length ? it.dayTypes : undefined, days: it.days?.length ? it.days : undefined, supplements: it.supplements?.length ? it.supplements : undefined }
    const timeline = exists ? n.timeline.map((t) => (t.id === it.id ? clean : t)) : [...n.timeline, clean]
    save({ timeline: sortTimeline(timeline) })
    onClose()
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title={exists ? '시간표 수정' : '시간표 추가'}
      footer={
        <div className="flex gap-2">
          {exists && (
            <Button
              variant="danger"
              aria-label="이 항목 지우기"
              onClick={() => {
                const prev = n.timeline
                save({ timeline: n.timeline.filter((t) => t.id !== it.id) })
                onClose()
                undoToast(`'${it.title || '항목'}'을(를) 지웠어요`, () => save({ timeline: prev }))
              }}
            >
              <IconTrash size={18} />
            </Button>
          )}
          <Button className="flex-1" onClick={commit}>
            저장
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-3 gap-2">
        <Field label="시간">
          <TextInput value={it.time} onChange={(e) => setIt({ ...it, time: e.target.value })} placeholder="12:30" />
        </Field>
        <div className="col-span-2">
          <Field label="제목">
            <TextInput value={it.title} onChange={(e) => setIt({ ...it, title: e.target.value })} placeholder="점심" />
          </Field>
        </div>
      </div>
      <Field label="내용">
        <TextArea value={it.detail ?? ''} onChange={(v) => setIt({ ...it, detail: v })} rows={2} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="열량 (kcal)">
          <NumInput value={it.kcal} onChange={(v) => setIt({ ...it, kcal: v })} />
        </Field>
        <Field label="종류">
          <div className="flex flex-wrap gap-1">
            {(['meal', 'supplement', 'activity', 'water'] as const).map((k) => (
              <Chip key={k} active={it.kind === k} onClick={() => setIt({ ...it, kind: k })} className="px-2 text-xs">
                {{ meal: '식사', supplement: '영양제', activity: '활동', water: '물' }[k]}
              </Chip>
            ))}
          </div>
        </Field>
      </div>
      <Field label="영양제 (함께 먹는 것)">
        <div className="flex flex-wrap gap-1.5">
          {n.supplements.map((s) => (
            <Chip key={s.id} active={!!it.supplements?.includes(s.id)} onClick={() => setIt({ ...it, supplements: toggle(it.supplements, s.id) })} className="text-xs">
              {s.name}
            </Chip>
          ))}
        </div>
      </Field>
      <Field label="날 종류 (비우면 모든 날)">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(DAY_TYPE_LABEL) as DayType[]).map((t) => (
            <Chip key={t} active={!!it.dayTypes?.includes(t)} onClick={() => setIt({ ...it, dayTypes: toggle(it.dayTypes, t) })}>
              {DAY_TYPE_LABEL[t]}
            </Chip>
          ))}
        </div>
      </Field>
      <Field label="요일 (비우면 모든 요일)">
        <div className="flex gap-1">
          {DAY_KEYS.map((k) => (
            <Chip key={k} active={!!it.days?.includes(k)} onClick={() => setIt({ ...it, days: toggle(it.days, k) })} className="flex-1 px-0">
              {DAY_LABEL[k]}
            </Chip>
          ))}
        </div>
      </Field>
    </Sheet>
  )
}

/** 시간 문자열 기준으로 정렬 (숫자 시간 먼저, '헬스 직후' 같은 건 근처 유지) */
function sortTimeline(items: TimelineItem[]): TimelineItem[] {
  const key = (t: TimelineItem, idx: number) => {
    const m = t.time.match(/^(\d{1,2}):(\d{2})/)
    return m ? Number(m[1]) * 60 + Number(m[2]) : idx === 0 ? 0 : -1
  }
  const withKey = items.map((t, i) => ({ t, k: key(t, i), i }))
  // 숫자가 없는 항목은 바로 앞 항목의 시간을 이어받아 순서 유지
  let prev = 0
  for (const w of withKey) {
    if (w.k < 0) w.k = prev + 0.5
    else prev = w.k
  }
  return withKey.sort((a, b) => a.k - b.k || a.i - b.i).map((w) => w.t)
}

function TargetSheet({ type, n, onClose, save }: { type: DayType; n: NutritionDoc; onClose: () => void; save: (p: Partial<NutritionDoc>) => void }) {
  const [t, setT] = useState<Targets>(n.targets[type])
  const fields: { k: keyof Targets; label: string }[] = [
    { k: 'kcal', label: '열량' },
    { k: 'protein', label: '단백질' },
    { k: 'water', label: '물' },
    { k: 'fiber', label: '식이섬유' },
    { k: 'sodium', label: '나트륨' },
  ]
  return (
    <Sheet open onClose={onClose} title={`${DAY_TYPE_LABEL[type]} 목표`} footer={<Button className="w-full" onClick={() => { save({ targets: { ...n.targets, [type]: t } }); onClose() }}>저장</Button>}>
      {fields.map((f) => (
        <Field key={f.k} label={f.label}>
          <TextInput value={t[f.k]} onChange={(e) => setT({ ...t, [f.k]: e.target.value })} />
        </Field>
      ))}
    </Sheet>
  )
}

function SupView({ n, save }: { n: NutritionDoc; save: (p: Partial<NutritionDoc>) => void }) {
  const [edit, setEdit] = useState<Supplement | null>(null)
  const total = n.supplements.reduce((a, s) => a + (s.monthlyCost ?? 0), 0)
  return (
    <>
      <Card>
        <div className="flex items-center justify-between">
          <span className="text-sm text-slate-500">월 비용 합계</span>
          <span className="text-lg font-bold">약 {total.toLocaleString()}원</span>
        </div>
      </Card>
      {n.supplements.map((s) => (
        <Card key={s.id} onClick={() => setEdit(s)}>
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-300">
              <IconPill size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{s.name}</div>
              <div className="text-sm text-emerald-700 dark:text-emerald-400">{s.dose}</div>
              <div className="mt-1 text-xs text-slate-500">{s.reason}</div>
              <div className="mt-0.5 text-xs text-slate-500">{s.evidence}</div>
            </div>
            <div className="shrink-0 text-right text-xs text-slate-400">
              {s.monthlyCost ? `${s.monthlyCost.toLocaleString()}원/월` : ''}
              {s.shop && <div>{s.shop}</div>}
            </div>
          </div>
        </Card>
      ))}
      <Button variant="soft" className="w-full" onClick={() => setEdit({ id: newId(), name: '', dose: '', reason: '', evidence: '' })}>
        <IconPlus size={18} /> 영양제 추가
      </Button>
      <Collapse title="주의할 것" defaultOpen>
        <StringListEditor items={n.supplementNotes} onChange={(supplementNotes) => save({ supplementNotes })} />
      </Collapse>
      {edit && <SupSheet sup={edit} n={n} onClose={() => setEdit(null)} save={save} />}
    </>
  )
}

function SupSheet({ sup, n, onClose, save }: { sup: Supplement; n: NutritionDoc; onClose: () => void; save: (p: Partial<NutritionDoc>) => void }) {
  const [s, setS] = useState<Supplement>(sup)
  const exists = n.supplements.some((x) => x.id === sup.id)
  return (
    <Sheet
      open
      onClose={onClose}
      title={exists ? '영양제 수정' : '영양제 추가'}
      footer={
        <div className="flex gap-2">
          {exists && (
            <Button
              variant="danger"
              aria-label="이 영양제 지우기"
              onClick={() => {
                const prev = { supplements: n.supplements, timeline: n.timeline }
                save({ supplements: n.supplements.filter((x) => x.id !== s.id), timeline: n.timeline.map((t) => ({ ...t, supplements: t.supplements?.filter((id) => id !== s.id) })) })
                onClose()
                undoToast(`${s.name}을(를) 지웠어요 (시간표에서도 빠짐)`, () => save(prev))
              }}
            >
              <IconTrash size={18} />
            </Button>
          )}
          <Button
            className="flex-1"
            disabled={!s.name.trim()}
            onClick={() => {
              save({ supplements: exists ? n.supplements.map((x) => (x.id === s.id ? s : x)) : [...n.supplements, s] })
              onClose()
            }}
          >
            저장
          </Button>
        </div>
      }
    >
      <Field label="이름">
        <TextInput value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} />
      </Field>
      <Field label="먹는 양·시간">
        <TextInput value={s.dose} onChange={(e) => setS({ ...s, dose: e.target.value })} />
      </Field>
      <Field label="이유">
        <TextInput value={s.reason} onChange={(e) => setS({ ...s, reason: e.target.value })} />
      </Field>
      <Field label="근거">
        <TextInput value={s.evidence} onChange={(e) => setS({ ...s, evidence: e.target.value })} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="월 비용 (원)">
          <NumInput value={s.monthlyCost} onChange={(v) => setS({ ...s, monthlyCost: v })} />
        </Field>
        <Field label="구매처">
          <TextInput value={s.shop ?? ''} onChange={(e) => setS({ ...s, shop: e.target.value })} />
        </Field>
      </div>
      <Field label="한 통">
        <TextInput value={s.pack ?? ''} onChange={(e) => setS({ ...s, pack: e.target.value })} />
      </Field>
      <p className="text-xs text-slate-400">시간표에 넣으려면 '식단 편집'에서 해당 시간 항목의 영양제를 선택하세요.</p>
    </Sheet>
  )
}

function RuleView({ n, save }: { n: NutritionDoc; save: (p: Partial<NutritionDoc>) => void }) {
  return (
    <Card>
      <SectionTitle>조정 규칙</SectionTitle>
      <StringListEditor items={n.rules} onChange={(rules) => save({ rules })} />
    </Card>
  )
}
