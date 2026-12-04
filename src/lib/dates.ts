import type { DayKey } from './types'

const KEYS: DayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const KO_DAY = ['일', '월', '화', '수', '목', '금', '토']

/** 로컬 시간 기준 YYYY-MM-DD (UTC로 바꾸지 않음) */
export function toISO(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function todayISO(): string {
  return toISO(new Date())
}

/** YYYY-MM-DD → 로컬 자정 Date */
export function fromISO(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function addDays(iso: string, n: number): string {
  const d = fromISO(iso)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

export function diffDays(a: string, b: string): number {
  const ms = fromISO(a).getTime() - fromISO(b).getTime()
  return Math.round(ms / 86_400_000)
}

export function dayKeyOf(iso: string): DayKey {
  return KEYS[fromISO(iso).getDay()]
}

/** 그 주의 월요일 */
export function mondayOf(iso: string): string {
  const d = fromISO(iso)
  const dow = (d.getDay() + 6) % 7 // 월=0
  d.setDate(d.getDate() - dow)
  return toISO(d)
}

export function formatKDate(iso: string, withYear = false): string {
  const d = fromISO(iso)
  const base = `${d.getMonth() + 1}월 ${d.getDate()}일 (${KO_DAY[d.getDay()]})`
  return withYear ? `${d.getFullYear()}년 ${base}` : base
}

/** 그날이 월요일이면 그날, 아니면 다음 월요일 */
export function nextMondayFrom(iso: string): string {
  const mon = mondayOf(iso)
  return mon === iso ? iso : addDays(mon, 7)
}

/** 시작일 빠른 선택지 (모두 월요일). 마지막은 2주 뒤보다 늦은 가장 가까운 '○월 첫 주' */
export function startDateOptions(today: string): { label: string; value: string }[] {
  const thisMon = mondayOf(today)
  const twoWeeks = addDays(thisMon, 14)
  const d = fromISO(today)
  let first = new Date(d.getFullYear(), d.getMonth() + 1, 1)
  let month = nextMondayFrom(toISO(first))
  while (month <= twoWeeks) {
    first = new Date(first.getFullYear(), first.getMonth() + 1, 1)
    month = nextMondayFrom(toISO(first))
  }
  const year = first.getFullYear() > d.getFullYear() ? '내년 ' : ''
  return [
    { label: thisMon === today ? '오늘부터' : '이번 주부터', value: thisMon },
    { label: '다음 주부터', value: addDays(thisMon, 7) },
    { label: '2주 뒤부터', value: twoWeeks },
    { label: `${year}${first.getMonth() + 1}월 첫 주`, value: month },
  ]
}

export function formatShort(iso: string): string {
  const d = fromISO(iso)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

export function formatTime(ms: number): string {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${String(r).padStart(2, '0')}`
}
