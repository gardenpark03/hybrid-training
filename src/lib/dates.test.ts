import { describe, expect, it } from 'vitest'
import { dayKeyOf, nextMondayFrom, startDateOptions } from './dates'

describe('시작일 빠른 선택지', () => {
  it('금요일: 이번 주·다음 주·2주 뒤·내년 1월 첫 주', () => {
    const o = startDateOptions('2026-12-04')
    expect(o.map((x) => x.label)).toEqual(['이번 주부터', '다음 주부터', '2주 뒤부터', '내년 1월 첫 주'])
    expect(o.map((x) => x.value)).toEqual(['2026-11-30', '2026-12-07', '2026-12-14', '2027-01-04'])
  })
  it('다음 달 첫 주가 2주 안이면 그다음 달로', () => {
    const o = startDateOptions('2026-12-28')
    expect(o[0].label).toBe('오늘부터')
    expect(o.map((x) => x.value)).toEqual(['2026-12-28', '2027-01-04', '2027-01-11', '2027-02-01'])
    expect(o[3].label).toBe('내년 2월 첫 주')
  })
  it('같은 해면 "내년" 없이', () => {
    const o = startDateOptions('2027-03-10')
    expect(o[3]).toEqual({ label: '4월 첫 주', value: '2027-04-05' })
  })
  it('모두 서로 다른 월요일', () => {
    for (const day of ['2026-12-04', '2026-12-28', '2027-01-31', '2027-02-20', '2028-02-29']) {
      const vals = startDateOptions(day).map((x) => x.value)
      expect(new Set(vals).size).toBe(4)
      for (const v of vals) expect(dayKeyOf(v)).toBe('mon')
    }
  })
  it('월요일이면 그날, 아니면 다음 월요일', () => {
    expect(nextMondayFrom('2027-01-01')).toBe('2027-01-04')
    expect(nextMondayFrom('2027-02-01')).toBe('2027-02-01')
  })
})
