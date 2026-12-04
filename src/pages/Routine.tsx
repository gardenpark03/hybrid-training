import { useEffect, useState } from 'react'
import { newId, resetDoc, saveDoc, useDoc } from '../lib/db'
import { dayKeyOf, todayISO } from '../lib/dates'
import type { BlockKind, DayKey, LiftKey, PlanBlock, PlanDay, PlanExercise, RoutineDoc, SkillKey, TrackType } from '../lib/types'
import { DAY_KEYS, DAY_LABEL } from '../lib/types'
import { Button, Card, Chip, Collapse, Field, NumInput, Page, SectionTitle, Sheet, TextArea, TextInput, confirmAsk, cx, toast } from '../components/ui'
import { StringListEditor, move } from '../components/Editors'
import { IconChevron, IconDown, IconEdit, IconInfo, IconPlus, IconTrash, IconUp } from '../components/Icons'
import { GuideSheet, type GuideTarget } from '../components/Guide'
import { hasGuide } from '../lib/guide'
import { KIND, KindTile } from '../components/kind'

const KIND_LABEL: Record<BlockKind, string> = { run: '러닝', skill: '기술 (공원·집)', gym: '헬스장', home: '저녁 집', rest: '휴식' }
const TRACK_LABEL: Record<TrackType, string> = { weight: '무게×횟수', weighted: '추가무게×횟수', bodyweight: '횟수', time: '시간(초)', check: '체크만' }
const LIFT_LABEL: Record<LiftKey, string> = { bench: '벤치', squat: '스쿼트', deadlift: '데드', ohp: 'OHP', wpu: '중량 풀업', wdip: '중량 딥스' }
const SKILL_LABEL: Record<SkillKey, string> = { frontlever: '프론트레버', handstand: '핸드스탠드', oap: '한 팔 풀업', planche: '플란체', lsit: 'L-sit' }

export default function RoutinePage() {
  const routine = useDoc<RoutineDoc>('routine')
  const [day, setDay] = useState<DayKey>(dayKeyOf(todayISO()))
  const [editing, setEditing] = useState(false)
  const [exEdit, setExEdit] = useState<{ blockId: string; ex: PlanExercise; isNew: boolean } | null>(null)
  const [blockEdit, setBlockEdit] = useState<{ block: PlanBlock; isNew: boolean } | null>(null)
  const [dayEdit, setDayEdit] = useState(false)
  const [guide, setGuide] = useState<GuideTarget | null>(null)
  const d = routine.days.find((x) => x.key === day)!

  function saveDay(nd: PlanDay) {
    void saveDoc({ ...routine, days: routine.days.map((x) => (x.key === nd.key ? nd : x)) })
  }
  function saveBlock(b: PlanBlock) {
    const exists = d.blocks.some((x) => x.id === b.id)
    saveDay({ ...d, blocks: exists ? d.blocks.map((x) => (x.id === b.id ? b : x)) : [...d.blocks, b] })
  }

  return (
    <Page
      title="루틴"
      right={
        <Button size="sm" variant={editing ? 'primary' : 'soft'} onClick={() => setEditing((e) => !e)}>
          {editing ? '완료' : <><IconEdit size={16} /> 편집</>}
        </Button>
      }
      sub={
        <div className="flex gap-1.5">
          {DAY_KEYS.map((k) => {
            const kinds = [...new Set((routine.days.find((x) => x.key === k)?.blocks ?? []).map((b) => b.kind))]
            const isToday = k === dayKeyOf(todayISO())
            return (
              <button
                key={k}
                type="button"
                aria-pressed={day === k}
                onClick={() => setDay(k)}
                className={cx(
                  'flex flex-1 flex-col items-center gap-1 rounded-2xl py-1.5 text-sm font-bold transition active:scale-95',
                  day === k ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-900/[0.05] text-slate-600 dark:bg-white/[0.07] dark:text-slate-300',
                )}
              >
                <span className="relative">
                  {DAY_LABEL[k]}
                  {isToday && <span className="absolute -top-0.5 -right-2 h-1.5 w-1.5 rounded-full bg-emerald-500" />}
                </span>
                <span className="flex h-1.5 gap-0.5">
                  {kinds.length ? kinds.map((kind) => <span key={kind} className={cx('h-1.5 w-1.5 rounded-full', KIND[kind].dot)} />) : <span className="h-1.5 w-1.5 rounded-full bg-slate-400/40" />}
                </span>
              </button>
            )
          })}
        </div>
      }
    >
      <Card>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold">{DAY_LABEL[day]} · {d.title}</h2>
            <p className="text-sm text-slate-500">{d.summary}</p>
            {!editing && d.blocks.some((b) => b.exercises.some(hasGuide)) && (
              <p className="mt-2 flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <IconInfo size={14} /> 종목을 누르면 움직이는 그림과 자세 꿀팁이 나와요
              </p>
            )}
          </div>
          {editing && (
            <Button size="sm" variant="soft" onClick={() => setDayEdit(true)}>
              <IconEdit size={15} />
            </Button>
          )}
        </div>
      </Card>

      {d.blocks.map((b, bi) => (
        <Card key={b.id}>
          <div className="flex items-start gap-3">
            <KindTile kind={b.kind} size={40} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={cx('text-xs font-bold', KIND[b.kind].text)}>{KIND_LABEL[b.kind]}</span>
                {b.time && <span className="text-xs text-slate-400">· {b.time}</span>}
                {b.where && <span className="text-xs text-slate-400">· {b.where}</span>}
              </div>
              <h3 className="mt-0.5 font-bold">{b.title}</h3>
              {b.note && <p className="mt-1 text-xs leading-relaxed text-slate-500">{b.note}</p>}
            </div>
            {editing && (
              <div className="flex shrink-0 gap-0.5 text-slate-400">
                <button type="button" aria-label="블록 위로" className="p-1" onClick={() => saveDay({ ...d, blocks: move(d.blocks, bi, -1) })}>
                  <IconUp size={17} />
                </button>
                <button type="button" aria-label="블록 아래로" className="p-1" onClick={() => saveDay({ ...d, blocks: move(d.blocks, bi, 1) })}>
                  <IconDown size={17} />
                </button>
                <button type="button" aria-label="블록 편집" className="p-1" onClick={() => setBlockEdit({ block: b, isNew: false })}>
                  <IconEdit size={17} />
                </button>
              </div>
            )}
          </div>

          {b.exercises.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {b.exercises.map((ex, ei) => {
                const row = (
                  <>
                    <span className={cx('mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-md text-[10px] font-black', ex.group ? 'bg-emerald-500 text-white' : '')}>{ex.group ?? ''}</span>
                    <span className="min-w-0 flex-1">
                      <span className={cx('block text-sm font-medium', ex.isWarmup && 'text-slate-500')}>{ex.name}</span>
                      <span className="block text-xs leading-relaxed text-slate-500">
                        {ex.prescription}
                        {ex.rest ? ` · 휴식 ${ex.rest}` : ''}
                      </span>
                      {ex.note && <span className="block text-xs text-amber-600 dark:text-amber-400">{ex.note}</span>}
                    </span>
                  </>
                )
                const bg = ex.isWarmup ? 'bg-surface-2/60' : 'bg-surface-2'
                if (!editing && hasGuide(ex))
                  return (
                    <li key={ex.id}>
                      <button
                        type="button"
                        onClick={() => setGuide(ex)}
                        className={cx('flex w-full items-start gap-2 rounded-2xl px-3 py-2 text-left transition active:scale-[0.99] active:brightness-95', bg)}
                      >
                        {row}
                        <IconChevron size={16} className="shrink-0 self-center text-slate-400/70" />
                      </button>
                    </li>
                  )
                return (
                <li key={ex.id} className={cx('flex items-start gap-2 rounded-2xl px-3 py-2', bg)}>
                  {row}
                  {editing && (
                    <div className="flex shrink-0 flex-col text-slate-400">
                      <button type="button" aria-label="위로" className="p-0.5" onClick={() => saveBlock({ ...b, exercises: move(b.exercises, ei, -1) })}>
                        <IconUp size={15} />
                      </button>
                      <button type="button" aria-label="수정" className="p-0.5" onClick={() => setExEdit({ blockId: b.id, ex, isNew: false })}>
                        <IconEdit size={15} />
                      </button>
                      <button type="button" aria-label="아래로" className="p-0.5" onClick={() => saveBlock({ ...b, exercises: move(b.exercises, ei, 1) })}>
                        <IconDown size={15} />
                      </button>
                    </div>
                  )}
                </li>
                )
              })}
            </ul>
          )}
          {editing && (
            <Button
              size="sm"
              variant="ghost"
              className="mt-2"
              onClick={() => setExEdit({ blockId: b.id, ex: { id: newId(), name: '', prescription: '', track: 'weight', sets: 3 }, isNew: true })}
            >
              <IconPlus size={16} /> 운동 추가
            </Button>
          )}
        </Card>
      ))}

      {editing && (
        <Button
          variant="soft"
          className="w-full"
          onClick={() => setBlockEdit({ block: { id: newId(), kind: 'gym', title: '', exercises: [] }, isNew: true })}
        >
          <IconPlus size={18} /> 블록 추가 (헬스장·공원·집·러닝)
        </Button>
      )}

      <Collapse title="운영 규칙" defaultOpen={false}>
        <StringListEditor items={routine.rules} numbered onChange={(rules) => saveDoc({ ...routine, rules })} addLabel="규칙 추가" />
      </Collapse>
      <Collapse title="기본 원칙">
        <StringListEditor items={routine.notes} onChange={(notes) => saveDoc({ ...routine, notes })} />
      </Collapse>
      <Collapse title="주간 볼륨 (부위별 세트)">
        <StringListEditor
          items={routine.volume.map((v) => `${v.part}: ${v.sets}`)}
          onChange={(arr) => saveDoc({ ...routine, volume: arr.map((s) => { const [p, ...r] = s.split(':'); return { part: p.trim(), sets: r.join(':').trim() } }) })}
        />
      </Collapse>

      {editing && (
        <Button
          variant="danger"
          className="w-full"
          onClick={async () => {
            if (!confirmAsk('루틴 전체를 처음 기본값으로 되돌릴까요? (운동 기록은 그대로)')) return
            await resetDoc('routine')
            toast('기본 루틴으로 복원')
          }}
        >
          루틴을 기본값으로 복원
        </Button>
      )}

      {exEdit && (
        <ExerciseSheet
          ex={exEdit.ex}
          isNew={exEdit.isNew}
          onClose={() => setExEdit(null)}
          onSave={(nex) => {
            const b = d.blocks.find((x) => x.id === exEdit.blockId)!
            saveBlock({ ...b, exercises: exEdit.isNew ? [...b.exercises, nex] : b.exercises.map((x) => (x.id === nex.id ? nex : x)) })
            setExEdit(null)
          }}
          onDelete={() => {
            const b = d.blocks.find((x) => x.id === exEdit.blockId)!
            saveBlock({ ...b, exercises: b.exercises.filter((x) => x.id !== exEdit.ex.id) })
            setExEdit(null)
          }}
        />
      )}
      {blockEdit && (
        <BlockSheet
          block={blockEdit.block}
          isNew={blockEdit.isNew}
          onClose={() => setBlockEdit(null)}
          onSave={(nb) => {
            saveBlock(nb)
            setBlockEdit(null)
          }}
          onDelete={() => {
            saveDay({ ...d, blocks: d.blocks.filter((x) => x.id !== blockEdit.block.id) })
            setBlockEdit(null)
          }}
        />
      )}
      {dayEdit && <DaySheet day={d} onClose={() => setDayEdit(false)} onSave={(nd) => { saveDay(nd); setDayEdit(false) }} />}
      {guide && <GuideSheet ex={guide} onClose={() => setGuide(null)} />}
    </Page>
  )
}

function ExerciseSheet({ ex, isNew, onClose, onSave, onDelete }: { ex: PlanExercise; isNew: boolean; onClose: () => void; onSave: (e: PlanExercise) => void; onDelete: () => void }) {
  const [e, setE] = useState<PlanExercise>(ex)
  useEffect(() => setE(ex), [ex])
  return (
    <Sheet
      open
      onClose={onClose}
      title={isNew ? '운동 추가' : '운동 수정'}
      footer={
        <div className="flex gap-2">
          {!isNew && (
            <Button variant="danger" onClick={() => confirmAsk(`${e.name}을(를) 루틴에서 뺄까요?`) && onDelete()}>
              <IconTrash size={18} />
            </Button>
          )}
          <Button className="flex-1" disabled={!e.name.trim()} onClick={() => onSave({ ...e, name: e.name.trim(), group: e.group?.trim() || undefined, rest: e.rest?.trim() || undefined, note: e.note?.trim() || undefined })}>
            저장
          </Button>
        </div>
      }
    >
      <Field label="운동 이름">
        <TextInput value={e.name} onChange={(v) => setE({ ...e, name: v.target.value })} placeholder="예: 바벨 벤치프레스" />
      </Field>
      <Field label="처방 (세트×횟수, 강도)">
        <TextInput value={e.prescription} onChange={(v) => setE({ ...e, prescription: v.target.value })} placeholder="3×5–6, RIR 1–2" />
      </Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="기본 세트 수">
          <NumInput value={e.sets} onChange={(v) => setE({ ...e, sets: v })} />
        </Field>
        <Field label="휴식">
          <TextInput value={e.rest ?? ''} onChange={(v) => setE({ ...e, rest: v.target.value })} placeholder="2–3분" />
        </Field>
        <Field label="슈퍼세트">
          <TextInput value={e.group ?? ''} onChange={(v) => setE({ ...e, group: v.target.value.toUpperCase().slice(0, 2) })} placeholder="A" />
        </Field>
      </div>
      <Field label="기록 방식">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(TRACK_LABEL) as TrackType[]).map((t) => (
            <Chip key={t} active={e.track === t} onClick={() => setE({ ...e, track: t })}>
              {TRACK_LABEL[t]}
            </Chip>
          ))}
        </div>
      </Field>
      <div className="flex flex-wrap gap-1.5">
        <Chip active={!!e.perSide} onClick={() => setE({ ...e, perSide: !e.perSide })}>좌우 따로</Chip>
        <Chip active={!!e.isWarmup} onClick={() => setE({ ...e, isWarmup: !e.isWarmup })}>워밍업·스트레칭</Chip>
        <Chip active={!!e.optional} onClick={() => setE({ ...e, optional: !e.optional })}>선택 운동</Chip>
      </div>
      <Field label="근력 그래프에 연결 (선택)">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(LIFT_LABEL) as LiftKey[]).map((l) => (
            <Chip key={l} active={e.lift === l} onClick={() => setE({ ...e, lift: e.lift === l ? undefined : l })} className="text-xs">
              {LIFT_LABEL[l]}
            </Chip>
          ))}
        </div>
      </Field>
      <Field label="기술 기록에 연결 (선택)">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(SKILL_LABEL) as SkillKey[]).map((s) => (
            <Chip key={s} active={e.skill === s} onClick={() => setE({ ...e, skill: e.skill === s ? undefined : s })} className="text-xs">
              {SKILL_LABEL[s]}
            </Chip>
          ))}
        </div>
      </Field>
      <Field label="메모">
        <TextArea value={e.note ?? ''} onChange={(v) => setE({ ...e, note: v })} rows={2} />
      </Field>
    </Sheet>
  )
}

function BlockSheet({ block, isNew, onClose, onSave, onDelete }: { block: PlanBlock; isNew: boolean; onClose: () => void; onSave: (b: PlanBlock) => void; onDelete: () => void }) {
  const [b, setB] = useState<PlanBlock>(block)
  return (
    <Sheet
      open
      onClose={onClose}
      title={isNew ? '블록 추가' : '블록 수정'}
      footer={
        <div className="flex gap-2">
          {!isNew && (
            <Button variant="danger" onClick={() => confirmAsk('이 블록과 안의 운동을 모두 뺄까요?') && onDelete()}>
              <IconTrash size={18} />
            </Button>
          )}
          <Button className="flex-1" disabled={!b.title.trim()} onClick={() => onSave(b)}>
            저장
          </Button>
        </div>
      }
    >
      <Field label="종류">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(KIND_LABEL) as BlockKind[]).map((k) => (
            <Chip key={k} active={b.kind === k} onClick={() => setB({ ...b, kind: k })}>
              {KIND_LABEL[k]}
            </Chip>
          ))}
        </div>
      </Field>
      <Field label="제목">
        <TextInput value={b.title} onChange={(e) => setB({ ...b, title: e.target.value })} placeholder="헬스장 – 상체" />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="시간">
          <TextInput value={b.time ?? ''} onChange={(e) => setB({ ...b, time: e.target.value })} placeholder="19:00" />
        </Field>
        <Field label="장소">
          <TextInput value={b.where ?? ''} onChange={(e) => setB({ ...b, where: e.target.value })} placeholder="헬스장" />
        </Field>
      </div>
      <Field label="메모">
        <TextArea value={b.note ?? ''} onChange={(v) => setB({ ...b, note: v })} rows={3} />
      </Field>
    </Sheet>
  )
}

function DaySheet({ day, onClose, onSave }: { day: PlanDay; onClose: () => void; onSave: (d: PlanDay) => void }) {
  const [d, setD] = useState(day)
  return (
    <Sheet open onClose={onClose} title={`${DAY_LABEL[day.key]}요일 수정`} footer={<Button className="w-full" onClick={() => onSave(d)}>저장</Button>}>
      <SectionTitle>요약</SectionTitle>
      <Field label="제목">
        <TextInput value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
      </Field>
      <Field label="한 줄 요약">
        <TextArea value={d.summary} onChange={(v) => setD({ ...d, summary: v })} rows={2} />
      </Field>
    </Sheet>
  )
}
