import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { db, remove, restore, saveDoc, useAlive, useDoc } from '../lib/db'
import { addDays, formatKDate, todayISO } from '../lib/dates'
import type { SkillDef, SkillKey, SkillLog, SkillStage, SkillsDoc } from '../lib/types'
import { Badge, Button, Card, Collapse, Empty, IconButton, Page, ProgressBar, ProgressRing, SectionTitle, cx, toast, undoToast } from '../components/ui'
import { LineChart } from '../components/LineChart'
import { SkillLogSheet } from '../components/Sheets'
import { IconChevron, IconCheck, IconEdit, IconPlus, IconTrash } from '../components/Icons'
import { StringListEditor } from '../components/Editors'
import { SkillEditSheet } from './SkillEdit'

function unitOf(stage?: SkillStage) {
  return stage?.unit === 'reps' ? '회' : '초'
}

/** 다음 단계 기준을 넘었는지 (최근 기록 기준) */
export function criteriaMet(stage: SkillStage | undefined, logs: SkillLog[]): boolean {
  if (!stage?.target) return false
  const rel = logs.filter((l) => l.stageId === stage.id).sort((a, b) => b.date.localeCompare(a.date))
  if (rel.length === 0) return false
  const needSets = stage.targetSets ?? 1
  const ok = (l: SkillLog) => l.value >= stage.target! && (l.sets ?? 1) >= needSets
  if (stage.perSide) {
    const l = rel.find((x) => x.side === 'L')
    const r = rel.find((x) => x.side === 'R')
    return !!l && !!r && ok(l) && ok(r)
  }
  return ok(rel[0])
}

function bestOf(logs: SkillLog[], stageId: string): number | null {
  const v = logs.filter((l) => l.stageId === stageId).map((l) => l.value)
  return v.length ? Math.max(...v) : null
}

export default function SkillsPage() {
  const nav = useNavigate()
  const skills = useDoc<SkillsDoc>('skills')
  const logs = useAlive(() => db.skillLogs.toArray(), []) ?? []
  const [logFor, setLogFor] = useState<SkillKey | null>(null)
  const weekAgo = addDays(todayISO(), -6)

  return (
    <Page title="맨몸 기술" eyebrow="단계별 진행">
      {skills.skills.map((def) => {
        const curId = skills.current[def.key]
        const idx = Math.max(0, def.stages.findIndex((s) => s.id === curId))
        const stage = def.stages[idx]
        const mine = logs.filter((l) => l.skill === def.key)
        const best = stage ? bestOf(mine, stage.id) : null
        const met = criteriaMet(stage, mine)
        const pct = stage?.target && best ? Math.min(1, best / stage.target) : 0
        const last = [...mine].sort((a, b) => b.date.localeCompare(a.date))[0]
        const week = new Set(mine.filter((l) => l.date >= weekAgo).map((l) => l.date)).size
        return (
          <Card key={def.key}>
            <button type="button" className="flex w-full items-center gap-3 text-left" onClick={() => nav(`/skills/${def.key}`)}>
              <ProgressRing pct={(idx + (met ? 1 : pct * 0.9)) / def.stages.length} size={54} stroke={5} color="#8b5cf6">
                <div className="text-center leading-none">
                  <div className="text-[15px] font-black tabular-nums">{idx + 1}</div>
                  <div className="text-[9px] font-semibold text-slate-400">/{def.stages.length}</div>
                </div>
              </ProgressRing>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="text-[17px] font-bold">{def.name}</h3>
                  {met && <Badge tone="green">다음 단계 가능!</Badge>}
                </div>
                <div className="mt-0.5 truncate text-sm font-semibold text-violet-600 dark:text-violet-300">{stage?.name}</div>
                <div className="line-clamp-2 text-xs text-slate-500">기준: {stage?.criteria}</div>
              </div>
              <IconChevron className="shrink-0 text-slate-300 dark:text-slate-600" />
            </button>
            <div className="mt-3 flex items-center gap-1">
              {def.stages.map((s, i) => (
                <div key={s.id} className={cx('h-1.5 flex-1 rounded-full', i < idx ? 'bg-violet-500' : i === idx ? 'bg-violet-300 dark:bg-violet-700' : 'bg-slate-900/[0.07] dark:bg-white/[0.08]')} />
              ))}
            </div>
            {stage?.target ? (
              <div className="mt-3">
                <div className="mb-1 flex justify-between text-xs text-slate-500">
                  <span>
                    이 단계 최고 <b className="text-slate-800 tabular-nums dark:text-slate-100">{best != null ? `${best}${unitOf(stage)}` : '—'}</b>
                  </span>
                  <span>
                    목표 {stage.target}
                    {unitOf(stage)}
                    {stage.targetSets ? ` × ${stage.targetSets}세트` : ''}
                  </span>
                </div>
                <ProgressBar pct={pct} color={pct >= 1 ? 'bg-emerald-500' : 'bg-violet-500'} />
              </div>
            ) : null}
            <div className="mt-3 flex items-center gap-2">
              <span className="flex-1 text-xs text-slate-400">
                {last ? `마지막 ${formatKDate(last.date)}` : '아직 기록 없음'}
                {week > 0 ? ` · 최근 7일 ${week}일` : ''}
              </span>
              <Button size="sm" variant="soft" onClick={() => setLogFor(def.key)}>
                <IconPlus size={16} /> 기록
              </Button>
            </div>
          </Card>
        )
      })}
      <Collapse title="공통 원칙">
        <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {skills.principles.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      </Collapse>
      {logFor && <SkillLogSheet open onClose={() => setLogFor(null)} skill={logFor} />}
    </Page>
  )
}

export function SkillDetailPage() {
  const { key } = useParams()
  const skills = useDoc<SkillsDoc>('skills')
  const logs = useAlive(() => db.skillLogs.where('skill').equals(key ?? '').toArray(), [key]) ?? []
  const def = skills.skills.find((s) => s.key === key) as SkillDef | undefined
  const curId = def ? skills.current[def.key] : undefined
  const [viewStage, setViewStage] = useState<string | undefined>(curId)
  const [logOpen, setLogOpen] = useState(false)
  const [editLog, setEditLog] = useState<SkillLog | undefined>()
  const [editOpen, setEditOpen] = useState(false)

  const stageId = viewStage ?? curId ?? def?.stages[0]?.id
  const stage = def?.stages.find((s) => s.id === stageId)
  const stageLogs = useMemo(() => logs.filter((l) => l.stageId === stageId).sort((a, b) => b.date.localeCompare(a.date)), [logs, stageId])

  const chart = useMemo(() => {
    const series = (side?: 'L' | 'R') => {
      const m = new Map<string, number>()
      stageLogs.filter((l) => (side ? l.side === side : true)).forEach((l) => m.set(l.date, Math.max(m.get(l.date) ?? 0, l.value)))
      return [...m.entries()].map(([date, value]) => ({ date, value }))
    }
    return { all: series(), L: series('L'), R: series('R') }
  }, [stageLogs])

  if (!def) return <Page title="기술" back><Empty>기술을 찾을 수 없어요</Empty></Page>
  const curIdx = def.stages.findIndex((s) => s.id === curId)
  const met = criteriaMet(def.stages[curIdx], logs)

  async function setCurrent(id: string) {
    await saveDoc({ ...skills, current: { ...skills.current, [def!.key]: id } })
    setViewStage(id)
    toast('현재 단계 변경')
  }

  return (
    <Page
      title={def.name}
      back
      right={
        <IconButton label="기술 편집" onClick={() => setEditOpen(true)}>
          <IconEdit size={20} />
        </IconButton>
      }
    >
      <Card>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{def.schedule}</p>
        {def.cleanRule && <p className="mt-2 rounded-2xl bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">✅ {def.cleanRule}</p>}
      </Card>

      {met && curIdx < def.stages.length - 1 && (
        <Card tone="emerald">
          <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
            '{def.stages[curIdx].name}' 기준을 넘었어요. 다음 단계 '{def.stages[curIdx + 1].name}'로 넘어갈까요? 이전 단계는 워밍업용으로 1–2세트 남겨요.
          </p>
          <Button className="mt-3 w-full" onClick={() => setCurrent(def.stages[curIdx + 1].id)}>
            다음 단계로
          </Button>
        </Card>
      )}

      <SectionTitle>단계</SectionTitle>
      <div className="space-y-2">
        {def.stages.map((s, i) => {
          const isCur = s.id === curId
          const passed = curIdx > i
          const best = bestOf(logs, s.id)
          return (
            <div
              key={s.id}
              onClick={() => setViewStage(s.id)}
              className={cx(
                'flex cursor-pointer gap-3 rounded-[18px] bg-surface p-3 transition active:scale-[0.99]',
                s.id === stageId ? 'ring-2 ring-violet-500 shadow-[0_8px_24px_-14px_rgb(139_92_246/0.6)]' : 'ring-1 ring-black/[0.04] dark:ring-white/[0.06]',
              )}
            >
              <div className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold', passed ? 'bg-violet-500 text-white' : isCur ? 'bg-violet-500/12 text-violet-700 ring-2 ring-violet-500 dark:text-violet-300' : 'bg-surface-2 text-slate-400')}>
                {passed ? <IconCheck size={16} /> : i + 1}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold">{s.name}</span>
                  {isCur && <Badge tone="green">지금</Badge>}
                  {best != null && <span className="text-xs text-slate-400">최고 {best}{unitOf(s)}</span>}
                </div>
                <div className="text-xs text-slate-500">{s.how}</div>
                <div className="mt-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">→ {s.criteria}</div>
              </div>
            </div>
          )
        })}
      </div>

      {stage && (
        <Card>
          <SectionTitle right={stage.id !== curId ? <Button size="sm" variant="soft" onClick={() => setCurrent(stage.id)}>이 단계를 지금 단계로</Button> : undefined}>
            {stage.name} 기록
          </SectionTitle>
          {!stage.perSide ? (
            <LineChart points={chart.all} unit={unitOf(stage)} target={stage.target} decimals={0} />
          ) : (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-500">왼쪽</div>
              <LineChart points={chart.L} unit={unitOf(stage)} target={stage.target} decimals={0} color="#8b5cf6" />
              <div className="text-xs font-semibold text-slate-500">오른쪽</div>
              <LineChart points={chart.R} unit={unitOf(stage)} target={stage.target} decimals={0} />
            </div>
          )}
          <Button
            className="mt-3 w-full"
            onClick={() => {
              setEditLog(undefined)
              setLogOpen(true)
            }}
          >
            <IconPlus size={18} /> 기록 추가
          </Button>
          {stageLogs.length === 0 && <p className="mt-3 text-center text-xs text-slate-400">이 단계 기록이 아직 없어요. 기록 시트의 ⏱ 버튼으로 바로 잴 수 있어요.</p>}
          <ul className="mt-3 divide-y divide-line">
            {stageLogs.map((l) => (
              <li key={l.id} className="flex items-center gap-2 py-2 text-sm">
                <button type="button" className="flex-1 text-left" onClick={() => { setEditLog(l); setLogOpen(true) }}>
                  <span className="text-xs text-slate-400">{formatKDate(l.date)}</span>
                  <span className="ml-2 font-semibold">
                    {l.side === 'L' ? '왼 ' : l.side === 'R' ? '오 ' : ''}
                    {l.value}
                    {unitOf(stage)}
                  </span>
                  {l.sets != null && <span className="ml-1 text-xs text-slate-500">· {l.sets}세트</span>}
                  {l.pain != null && l.pain > 0 && <span className={cx('ml-1 text-xs', l.pain > 3 ? 'text-rose-500' : 'text-slate-500')}>· 통증 {l.pain}</span>}
                  {l.note && <div className="text-xs text-slate-400">{l.note}</div>}
                </button>
                <button
                  type="button"
                  aria-label="삭제"
                  className="p-1.5 text-slate-400"
                  onClick={async () => {
                    await remove('skillLogs', l.id)
                    undoToast('기술 기록을 지웠어요', () => restore('skillLogs', l.id))
                  }}
                >
                  <IconTrash size={16} />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Collapse title="팁" defaultOpen>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
          {def.tips.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
        {def.estimate && <p className="mt-2 text-xs text-slate-500">{def.estimate}</p>}
      </Collapse>

      <Collapse title="공통 원칙 편집">
        <StringListEditor items={skills.principles} onChange={(principles) => saveDoc({ ...skills, principles })} />
      </Collapse>

      <SkillLogSheet open={logOpen} onClose={() => setLogOpen(false)} skill={def.key} edit={editLog} />
      <SkillEditSheet open={editOpen} onClose={() => setEditOpen(false)} def={def} onSave={(nd) => saveDoc({ ...skills, skills: skills.skills.map((s) => (s.key === nd.key ? nd : s)) })} />
    </Page>
  )
}
