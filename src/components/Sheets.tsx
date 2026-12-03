import { useEffect, useMemo, useState } from 'react'
import { db, newId, remove, restore, save, useAlive, useDoc } from '../lib/db'
import { formatKDate, todayISO } from '../lib/dates'
import { paceText, runCap, round1 } from '../lib/calc'
import type { RunLog, RunType, SkillKey, SkillLog, SkillsDoc } from '../lib/types'
import { Button, Chip, Field, NumInput, Sheet, TextInput, cx, toast, undoToast } from './ui'
import { HoldTimer } from './Timers'
import { IconStopwatch, IconTrash } from './Icons'

// ───────── 기술 기록 ─────────
export function SkillLogSheet({ open, onClose, skill, date, edit }: { open: boolean; onClose: () => void; skill: SkillKey; date?: string; edit?: SkillLog }) {
  const skills = useDoc<SkillsDoc>('skills')
  const def = skills.skills.find((s) => s.key === skill)
  const [d, setD] = useState(date ?? todayISO())
  const [stageId, setStageId] = useState<string>('')
  const [side, setSide] = useState<'L' | 'R' | 'B'>('B')
  const [value, setValue] = useState<number | undefined>()
  const [sets, setSets] = useState<number | undefined>()
  const [pain, setPain] = useState<number | undefined>()
  const [note, setNote] = useState('')
  const [timer, setTimer] = useState(false)
  const logs = useAlive(() => db.skillLogs.where('skill').equals(skill).toArray(), [skill]) ?? []

  useEffect(() => {
    if (!open) return
    if (edit) {
      setD(edit.date)
      setStageId(edit.stageId)
      setSide(edit.side ?? 'B')
      setValue(edit.value)
      setSets(edit.sets)
      setPain(edit.pain)
      setNote(edit.note ?? '')
    } else {
      setD(date ?? todayISO())
      setStageId(skills.current[skill] ?? def?.stages[0]?.id ?? '')
      setValue(undefined)
      setSets(undefined)
      setPain(undefined)
      setNote('')
      setSide('B')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, edit?.id])

  const stage = def?.stages.find((s) => s.id === stageId)
  useEffect(() => {
    if (stage?.perSide && side === 'B') setSide('L')
    if (stage && !stage.perSide) setSide('B')
  }, [stage, side])

  // 같은 단계·같은 쪽의 지난 최고 기록 (이번 기록 제외)
  const best = useMemo(() => {
    let b: SkillLog | undefined
    for (const l of logs) {
      if (l.id === edit?.id || l.stageId !== stageId) continue
      if (stage?.perSide && l.side !== side) continue
      if (!b || l.value > b.value) b = l
    }
    return b
  }, [logs, stageId, side, stage?.perSide, edit?.id])

  if (!def) return null
  const unit = stage?.unit === 'reps' ? '회' : '초'

  async function submit() {
    if (!value || !stageId) {
      toast('기록(초 또는 회)을 입력하세요')
      return
    }
    const log: SkillLog = {
      id: edit?.id ?? newId(),
      updatedAt: 0,
      date: d,
      skill,
      stageId,
      side,
      value,
      sets,
      pain,
      note: note.trim() || undefined,
    }
    await save('skillLogs', log)
    toast(best && value > best.value ? `🎉 이 단계 최고 기록 경신 (${best.value} → ${value}${unit})` : '기술 기록 저장')
    onClose()
  }

  async function del() {
    if (!edit) return
    const id = edit.id
    await remove('skillLogs', id)
    onClose()
    undoToast('기술 기록을 지웠어요', () => restore('skillLogs', id))
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`${def.name} 기록`}
      footer={
        <div className="flex gap-2">
          {edit && (
            <Button variant="soft" aria-label="이 기록 지우기" className="text-rose-500" onClick={del}>
              <IconTrash size={18} />
            </Button>
          )}
          <Button className="flex-1" onClick={submit}>
            저장
          </Button>
        </div>
      }
    >
      <Field label="날짜">
        <TextInput type="date" value={d} onChange={(e) => setD(e.target.value)} />
      </Field>
      <Field label="단계">
        <div className="flex flex-wrap gap-1.5">
          {def.stages.map((s, i) => (
            <Chip key={s.id} active={s.id === stageId} onClick={() => setStageId(s.id)}>
              {i + 1}. {s.name}
            </Chip>
          ))}
        </div>
      </Field>
      {stage && (
        <div className="rounded-2xl bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <div>
            <b className="text-slate-800 dark:text-slate-100">다음 단계 기준</b> · {stage.criteria}
          </div>
          {stage.how && <div className="mt-0.5 text-slate-500">{stage.how}</div>}
          {best && (
            <div className="mt-1 font-semibold text-violet-600 dark:text-violet-300">
              지난 최고 {best.value}
              {unit} ({formatKDate(best.date)})
            </div>
          )}
        </div>
      )}
      {stage?.perSide && (
        <Field label="쪽">
          <div className="flex gap-2">
            <Chip active={side === 'L'} onClick={() => setSide('L')}>왼쪽</Chip>
            <Chip active={side === 'R'} onClick={() => setSide('R')}>오른쪽</Chip>
          </div>
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label={`최고 기록 (${unit})`}>
          <div className="flex gap-1.5">
            <NumInput value={value} onChange={setValue} placeholder={unit} className="min-w-0 flex-1" />
            {unit === '초' && (
              <button
                type="button"
                aria-label="타이머로 재기"
                onClick={() => setTimer(true)}
                className="flex w-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/12 text-violet-600 active:scale-95 dark:text-violet-300"
              >
                <IconStopwatch size={20} />
              </button>
            )}
          </div>
        </Field>
        <Field label={stage?.target ? `기준(${stage.target}${unit}) 넘긴 세트` : '세트 수'}>
          <NumInput value={sets} onChange={setSets} placeholder="세트" />
        </Field>
      </div>
      <Field label="통증 (0–10, 선택)">
        <div className="flex flex-wrap gap-1.5">
          {[0, 1, 2, 3, 4, 5, 6].map((n) => (
            <Chip key={n} active={pain === n} onClick={() => setPain(pain === n ? undefined : n)} className={n > 3 ? 'text-rose-500' : ''}>
              {n}
            </Chip>
          ))}
        </div>
      </Field>
      <Field label="메모">
        <TextInput value={note} onChange={(e) => setNote(e.target.value)} placeholder="자세, 밴드 보조 등" />
      </Field>
      <HoldTimer
        open={timer}
        onClose={() => setTimer(false)}
        title={def.name}
        subtitle={stage ? `${stage.name}${stage.perSide ? (side === 'L' ? ' · 왼쪽' : ' · 오른쪽') : ''}` : undefined}
        target={stage?.unit === 'sec' ? stage.target : undefined}
        onDone={(sec) => {
          if (sec > 0) setValue((v) => Math.max(v ?? 0, sec))
        }}
      />
    </Sheet>
  )
}

// ───────── 러닝 기록 ─────────
const RUN_TYPES: RunType[] = ['이지런', '역치', '인터벌', '5km 기록', '기타']

export function RunSheet({ open, onClose, date, edit, defaultType }: { open: boolean; onClose: () => void; date?: string; edit?: RunLog; defaultType?: RunType }) {
  const runs = useAlive(() => db.runs.toArray(), []) ?? []
  const [d, setD] = useState(date ?? todayISO())
  const [type, setType] = useState<RunType>(defaultType ?? '이지런')
  const [km, setKm] = useState<number | undefined>()
  const [mm, setMm] = useState<number | undefined>()
  const [ss, setSs] = useState<number | undefined>()
  const [hr, setHr] = useState<number | undefined>()
  const [rpe, setRpe] = useState<number | undefined>()
  const [note, setNote] = useState('')

  useEffect(() => {
    if (!open) return
    if (edit) {
      setD(edit.date)
      setType(edit.type)
      setKm(edit.distanceKm)
      setMm(Math.floor(edit.minutes))
      setSs(Math.round((edit.minutes % 1) * 60) || undefined)
      setHr(edit.hr)
      setRpe(edit.rpe)
      setNote(edit.note ?? '')
    } else {
      setD(date ?? todayISO())
      setType(defaultType ?? '이지런')
      setKm(undefined)
      setMm(undefined)
      setSs(undefined)
      setHr(undefined)
      setRpe(undefined)
      setNote('')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, edit?.id])

  const cap = useMemo(() => runCap(runs, d, edit?.id), [runs, d, edit?.id])
  const over = cap != null && km != null && km > cap
  const min = mm != null || ss != null ? (mm ?? 0) + (ss ?? 0) / 60 : undefined

  async function submit() {
    if (!km || !min) {
      toast('거리와 시간을 입력하세요')
      return
    }
    const r: RunLog = { id: edit?.id ?? newId(), updatedAt: 0, date: d, type, distanceKm: km, minutes: min, hr, rpe, note: note.trim() || undefined }
    await save('runs', r)
    toast(over ? '저장했어요 · 상한을 넘었어요' : '러닝 기록 저장')
    onClose()
  }

  async function del() {
    if (!edit) return
    const id = edit.id
    await remove('runs', id)
    onClose()
    undoToast('러닝 기록을 지웠어요', () => restore('runs', id))
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={edit ? '러닝 기록 고치기' : '러닝 기록'}
      footer={
        <div className="flex gap-2">
          {edit && (
            <Button variant="soft" aria-label="이 기록 지우기" className="text-rose-500" onClick={del}>
              <IconTrash size={18} />
            </Button>
          )}
          <Button className="flex-1" onClick={submit}>
            저장
          </Button>
        </div>
      }
    >
      <Field label="날짜">
        <TextInput type="date" value={d} onChange={(e) => setD(e.target.value)} />
      </Field>
      <Field label="종류">
        <div className="flex flex-wrap gap-1.5">
          {RUN_TYPES.map((t) => (
            <Chip key={t} active={type === t} onClick={() => setType(t)}>
              {t}
            </Chip>
          ))}
        </div>
      </Field>
      <div className={cx('rounded-2xl px-3 py-2.5 text-sm', over ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300')}>
        {cap == null ? '지난 30일 기록이 없어요. 첫 러닝은 편한 거리(30분 이지런)로.' : <>{d === todayISO() ? '오늘' : '이날'} 상한 <b>{round1(cap)}km</b> (그 전 30일 최장 × 1.1){over ? ' · 넘었어요!' : ''}</>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="거리 (km)">
          <NumInput value={km} onChange={setKm} placeholder="km" />
        </Field>
        <Field label="시간">
          <div className="flex items-center gap-1">
            <NumInput value={mm} onChange={setMm} placeholder="분" integer className="min-w-0 flex-1" />
            <span className="text-slate-400">:</span>
            <NumInput value={ss} onChange={(v) => setSs(v != null ? Math.min(59, v) : v)} placeholder="초" integer className="min-w-0 flex-1" />
          </div>
        </Field>
        <Field label="평균 심박">
          <NumInput value={hr} onChange={setHr} placeholder="bpm" />
        </Field>
        <Field label="RPE (1–10)">
          <NumInput value={rpe} onChange={setRpe} placeholder="RPE" />
        </Field>
      </div>
      {km && min ? (
        <p className="text-center text-sm text-slate-500">
          페이스 <b className="text-slate-800 tabular-nums dark:text-slate-100">{paceText(km, min)}</b> · {round1((km / min) * 60)}km/h
        </p>
      ) : null}
      <Field label="메모">
        <TextInput value={note} onChange={(e) => setNote(e.target.value)} placeholder="역치 5분×4 등" />
      </Field>
    </Sheet>
  )
}
