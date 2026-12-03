import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { db, useAlive } from '../lib/db'
import { formatDuration, formatKDate, mondayOf, todayISO } from '../lib/dates'
import { setSummary } from '../lib/actions'
import { Badge, Card, Chip, Empty, Page, Stat } from '../components/ui'

export default function HistoryPage() {
  const nav = useNavigate()
  const sessions = useAlive(() => db.sessions.orderBy('date').reverse().toArray(), []) ?? []
  const [q, setQ] = useState<string>('')

  const names = useMemo(() => {
    const set = new Set<string>()
    sessions.forEach((s) => s.entries.forEach((e) => !e.isWarmup && e.track !== 'check' && set.add(e.name)))
    return [...set].sort()
  }, [sessions])

  const exerciseHistory = useMemo(() => {
    if (!q) return []
    const rows: { date: string; id: string; text: string }[] = []
    for (const s of sessions) {
      for (const e of s.entries) {
        if (e.name === q) {
          const t = setSummary(e)
          if (t) rows.push({ date: s.date, id: s.id, text: t })
        }
      }
    }
    return rows
  }, [q, sessions])

  const weekStart = mondayOf(todayISO())
  const thisWeek = sessions.filter((s) => s.date >= weekStart && s.finishedAt)
  const weekSets = thisWeek.reduce((a, s) => a + s.entries.filter((e) => !e.isWarmup && e.track !== 'check').reduce((b, e) => b + e.sets.filter((x) => x.done).length, 0), 0)
  const weekMin = thisWeek.reduce((a, s) => a + ((s.finishedAt ?? s.startedAt) - s.startedAt) / 60000, 0)

  return (
    <Page title="운동 기록" back>
      <div className="grid grid-cols-3 gap-2">
        <Stat label="이번 주 운동" value={`${thisWeek.length}회`} />
        <Stat label="이번 주 세트" value={weekSets} />
        <Stat label="이번 주 시간" value={`${Math.round(weekMin)}분`} />
      </div>
      {names.length > 0 && (
        <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
          <Chip active={!q} onClick={() => setQ('')}>
            전체
          </Chip>
          {names.map((n) => (
            <Chip key={n} active={q === n} onClick={() => setQ(n)}>
              {n}
            </Chip>
          ))}
        </div>
      )}

      {q ? (
        exerciseHistory.length === 0 ? (
          <Empty>아직 기록이 없어요</Empty>
        ) : (
          exerciseHistory.map((r, i) => (
            <Card key={`${r.id}-${i}`} onClick={() => nav(`/session/${r.id}`)}>
              <div className="text-xs font-semibold text-slate-400">{formatKDate(r.date, true)}</div>
              <div className="mt-1 text-sm">{r.text}</div>
            </Card>
          ))
        )
      ) : sessions.length === 0 ? (
        <Empty>오늘 화면에서 '기록 시작'을 누르면 여기에 쌓여요</Empty>
      ) : (
        sessions.map((s) => {
          const work = s.entries.filter((e) => !e.isWarmup && e.track !== 'check')
          const done = work.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0)
          return (
            <Card key={s.id} onClick={() => nav(`/session/${s.id}`)}>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-400">{formatKDate(s.date, true)}</span>
                <span className="ml-auto">{s.finishedAt ? <Badge tone="green">완료 · {formatDuration((s.finishedAt - s.startedAt) / 1000)}</Badge> : <Badge tone="amber">진행 중</Badge>}</span>
              </div>
              <div className="mt-1 font-semibold">{s.title}</div>
              <div className="mt-1 text-xs text-slate-500">
                {work.length}종목 · {done}세트
              </div>
            </Card>
          )
        })
      )}
    </Page>
  )
}
