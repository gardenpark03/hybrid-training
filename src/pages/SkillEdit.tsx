import { useEffect, useState } from 'react'
import type { SkillDef, SkillStage } from '../lib/types'
import { Button, Card, Chip, Field, NumInput, Sheet, TextArea, TextInput } from '../components/ui'
import { StringListEditor, move } from '../components/Editors'
import { IconDown, IconTrash, IconUp } from '../components/Icons'
import { newId } from '../lib/db'

export function SkillEditSheet({ open, onClose, def, onSave }: { open: boolean; onClose: () => void; def: SkillDef; onSave: (d: SkillDef) => void }) {
  const [d, setD] = useState<SkillDef>(def)
  useEffect(() => {
    if (open) setD(structuredClone(def))
  }, [open, def])

  function patchStage(i: number, p: Partial<SkillStage>) {
    setD({ ...d, stages: d.stages.map((s, j) => (j === i ? { ...s, ...p } : s)) })
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`${def.name} 편집`}
      footer={
        <Button className="w-full" onClick={() => { onSave(d); onClose() }}>
          저장
        </Button>
      }
    >
      <Field label="이름">
        <TextInput value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
      </Field>
      <Field label="일정">
        <TextArea value={d.schedule} onChange={(v) => setD({ ...d, schedule: v })} rows={2} />
      </Field>
      <Field label="깨끗한 자세 기준">
        <TextArea value={d.cleanRule ?? ''} onChange={(v) => setD({ ...d, cleanRule: v })} rows={2} />
      </Field>
      <Field label="팁">
        <StringListEditor items={d.tips} onChange={(tips) => setD({ ...d, tips })} addLabel="팁 추가" />
      </Field>
      <div className="pt-2 text-sm font-bold">단계</div>
      {d.stages.map((s, i) => (
        <Card key={s.id} className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-emerald-600">{i + 1}단계</span>
            <div className="ml-auto flex gap-1 text-slate-400">
              <button type="button" aria-label="위로" className="p-1" onClick={() => setD({ ...d, stages: move(d.stages, i, -1) })}>
                <IconUp size={16} />
              </button>
              <button type="button" aria-label="아래로" className="p-1" onClick={() => setD({ ...d, stages: move(d.stages, i, 1) })}>
                <IconDown size={16} />
              </button>
              <button type="button" aria-label="삭제" className="p-1 text-rose-400" onClick={() => setD({ ...d, stages: d.stages.filter((_, j) => j !== i) })}>
                <IconTrash size={16} />
              </button>
            </div>
          </div>
          <TextInput value={s.name} onChange={(e) => patchStage(i, { name: e.target.value })} placeholder="단계 이름" />
          <TextInput value={s.how} onChange={(e) => patchStage(i, { how: e.target.value })} placeholder="방법" />
          <TextInput value={s.criteria} onChange={(e) => patchStage(i, { criteria: e.target.value })} placeholder="다음 단계 기준" />
          <div className="grid grid-cols-3 gap-2">
            <Field label="단위">
              <div className="flex gap-1">
                <Chip active={s.unit === 'sec'} onClick={() => patchStage(i, { unit: 'sec' })}>초</Chip>
                <Chip active={s.unit === 'reps'} onClick={() => patchStage(i, { unit: 'reps' })}>회</Chip>
              </div>
            </Field>
            <Field label="목표 숫자">
              <NumInput value={s.target} onChange={(v) => patchStage(i, { target: v })} />
            </Field>
            <Field label="목표 세트">
              <NumInput value={s.targetSets} onChange={(v) => patchStage(i, { targetSets: v })} />
            </Field>
          </div>
          <Chip active={!!s.perSide} onClick={() => patchStage(i, { perSide: !s.perSide })}>
            좌우 따로 기록
          </Chip>
        </Card>
      ))}
      <Button
        variant="soft"
        className="w-full"
        onClick={() => setD({ ...d, stages: [...d.stages, { id: newId(), name: '새 단계', how: '', criteria: '', unit: 'sec' }] })}
      >
        + 단계 추가
      </Button>
    </Sheet>
  )
}
