import { db } from './db'
import { shareFile } from './backup'
import { todayISO } from './dates'
import type { SkillsDoc, MeasureDoc } from './types'

type Cell = string | number | undefined | null

/** 엑셀·넘버스에서 바로 열리는 CSV (따옴표·쉼표·줄바꿈 처리) */
export function toCsv(rows: Cell[][]): string {
  return rows
    .map((r) =>
      r
        .map((c) => {
          if (c == null) return ''
          const s = String(c)
          return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
        })
        .join(','),
    )
    .join('\r\n')
}

export type CsvKind = 'sets' | 'body' | 'runs' | 'skills' | 'measure'

export const CSV_LABEL: Record<CsvKind, string> = {
  sets: '운동 세트',
  body: '몸 기록',
  runs: '러닝',
  skills: '기술',
  measure: '측정',
}

const alive = <T extends { deleted?: boolean }>(rows: T[]) => rows.filter((r) => !r.deleted)

export async function buildCsv(kind: CsvKind): Promise<{ rows: Cell[][]; count: number }> {
  if (kind === 'sets') {
    const sessions = alive(await db.sessions.orderBy('date').toArray())
    const rows: Cell[][] = [['날짜', '운동', '종목', '세트', '무게(kg)', '횟수', '초', 'RPE', '쪽', '메모']]
    for (const s of sessions) {
      for (const e of s.entries) {
        if (e.track === 'check') continue
        e.sets.forEach((x, i) => {
          if (!x.done) return
          rows.push([s.date, s.title, e.name, i + 1, x.weight, x.reps, x.seconds, x.rpe, x.side, i === 0 ? e.memo : undefined])
        })
      }
    }
    return { rows, count: rows.length - 1 }
  }
  if (kind === 'body') {
    const logs = alive(await db.bodyLogs.orderBy('date').toArray())
    const rows: Cell[][] = [['날짜', '체중(kg)', '허리(cm)', '수면(시간)', '안정시 심박', '컨디션(1-5)', '물(ml)', '메모']]
    for (const b of logs) rows.push([b.date, b.weight, b.waist, b.sleep, b.rhr, b.condition, b.water, b.note])
    return { rows, count: logs.length }
  }
  if (kind === 'runs') {
    const runs = alive(await db.runs.orderBy('date').toArray())
    const rows: Cell[][] = [['날짜', '종류', '거리(km)', '시간(분)', '페이스(분/km)', '평균 심박', 'RPE', '메모']]
    for (const r of runs) {
      const pace = r.distanceKm > 0 ? r.minutes / r.distanceKm : undefined
      const paceText = pace != null ? `${Math.floor(pace)}:${String(Math.round((pace % 1) * 60)).padStart(2, '0')}` : undefined
      rows.push([r.date, r.type, r.distanceKm, r.minutes, paceText, r.hr, r.rpe, r.note])
    }
    return { rows, count: runs.length }
  }
  if (kind === 'skills') {
    const logs = alive(await db.skillLogs.orderBy('date').toArray())
    const doc = (await db.docs.get('skills')) as SkillsDoc | undefined
    const rows: Cell[][] = [['날짜', '기술', '단계', '쪽', '기록', '단위', '세트', '통증(0-10)', '메모']]
    for (const l of logs) {
      const sk = doc?.skills.find((s) => s.key === l.skill)
      const st = sk?.stages.find((x) => x.id === l.stageId)
      rows.push([l.date, sk?.name ?? l.skill, st?.name ?? l.stageId, l.side, l.value, st?.unit === 'reps' ? '회' : '초', l.sets, l.pain, l.note])
    }
    return { rows, count: logs.length }
  }
  const entries = alive(await db.measures.orderBy('date').toArray())
  const doc = (await db.docs.get('measure')) as MeasureDoc | undefined
  const rows: Cell[][] = [['날짜', '분류', '항목', '단위', '값', '왼쪽', '오른쪽', '먼저 한 쪽', '메모']]
  for (const m of entries) {
    const it = doc?.items.find((x) => x.id === m.itemId)
    rows.push([m.date, it?.cat, it?.name ?? m.itemId, it?.unit, m.value, m.left, m.right, m.first, m.note])
  }
  return { rows, count: entries.length }
}

export async function exportCsv(kind: CsvKind): Promise<number> {
  const { rows, count } = await buildCsv(kind)
  if (count === 0) return 0
  // BOM: 엑셀에서 한글이 안 깨지게
  const blob = new Blob(['﻿' + toCsv(rows)], { type: 'text/csv;charset=utf-8' })
  await shareFile(blob, `루틴-${CSV_LABEL[kind]}-${todayISO()}.csv`)
  return count
}
