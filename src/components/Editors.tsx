import { useState } from 'react'
import { Button, Sheet, TextArea } from './ui'
import { IconDown, IconEdit, IconPlus, IconTrash, IconUp } from './Icons'

export function move<T>(arr: T[], i: number, d: -1 | 1): T[] {
  const j = i + d
  if (j < 0 || j >= arr.length) return arr
  const next = arr.slice()
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

/** 문장 목록 편집 (규칙, 팁, 메모 등) */
export function StringListEditor({ items, onChange, numbered = false, addLabel = '항목 추가' }: { items: string[]; onChange: (v: string[]) => void; numbered?: boolean; addLabel?: string }) {
  const [editIdx, setEditIdx] = useState<number | null>(null)
  const [text, setText] = useState('')

  function open(i: number | null) {
    setEditIdx(i)
    setText(i == null || i < 0 ? '' : items[i])
  }

  return (
    <div>
      <ol className="space-y-1.5">
        {items.map((it, i) => (
          <li key={i} className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm dark:bg-slate-950/50">
            {numbered && <span className="w-5 shrink-0 text-xs font-bold text-emerald-600">{i + 1}</span>}
            <span className="min-w-0 flex-1 leading-relaxed">{it}</span>
            <div className="flex shrink-0 flex-col gap-0.5 text-slate-400">
              <button type="button" aria-label="수정" onClick={() => open(i)} className="p-0.5">
                <IconEdit size={15} />
              </button>
            </div>
          </li>
        ))}
      </ol>
      <Button size="sm" variant="ghost" className="mt-2" onClick={() => open(-1)}>
        <IconPlus size={16} /> {addLabel}
      </Button>
      <Sheet
        open={editIdx !== null}
        onClose={() => setEditIdx(null)}
        title={editIdx === -1 ? addLabel : '수정'}
        footer={
          <div className="flex gap-2">
            {editIdx != null && editIdx >= 0 && (
              <>
                <Button variant="danger" onClick={() => { onChange(items.filter((_, j) => j !== editIdx)); setEditIdx(null) }}>
                  <IconTrash size={18} />
                </Button>
                <Button variant="soft" onClick={() => { onChange(move(items, editIdx, -1)); setEditIdx(null) }}>
                  <IconUp size={18} />
                </Button>
                <Button variant="soft" onClick={() => { onChange(move(items, editIdx, 1)); setEditIdx(null) }}>
                  <IconDown size={18} />
                </Button>
              </>
            )}
            <Button
              className="flex-1"
              disabled={!text.trim()}
              onClick={() => {
                if (editIdx === -1) onChange([...items, text.trim()])
                else if (editIdx != null) onChange(items.map((x, j) => (j === editIdx ? text.trim() : x)))
                setEditIdx(null)
              }}
            >
              저장
            </Button>
          </div>
        }
      >
        <TextArea value={text} onChange={setText} rows={4} />
      </Sheet>
    </div>
  )
}
