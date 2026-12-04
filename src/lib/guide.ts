import { GUIDES, type Guide } from '../data/guides'

/** 비교용: 괄호 속 설명, 띄어쓰기, 기호를 빼고 소문자로 */
export function normalizeName(s: string): string {
  return s
    .replace(/\([^)]*\)/g, '')
    .toLowerCase()
    .replace(/[\s·・\-–—_/→,.:]/g, '')
}

const INDEX = GUIDES.flatMap((g) => g.aliases.map((a) => ({ a: normalizeName(a), g })))
  .filter((x) => x.a.length > 0)
  .sort((x, y) => y.a.length - x.a.length)

const BY_KEY = new Map(GUIDES.map((g) => [g.key, g]))

export function guideByKey(key: string): Guide | undefined {
  return BY_KEY.get(key)
}

/** 이름 속에서 찾은 가이드 (앞에서부터 순서대로, 겹치면 긴 이름이 이김). "A 또는 B"면 둘 다 */
export function findGuides(name: string): Guide[] {
  const n = normalizeName(name)
  if (!n) return []
  const taken = new Array<boolean>(n.length).fill(false)
  const hits: { at: number; g: Guide }[] = []
  for (const { a, g } of INDEX) {
    let from = 0
    for (;;) {
      const i = n.indexOf(a, from)
      if (i < 0) break
      let free = true
      for (let k = i; k < i + a.length; k++) if (taken[k]) free = false
      if (free) {
        for (let k = i; k < i + a.length; k++) taken[k] = true
        if (!hits.some((h) => h.g.key === g.key)) hits.push({ at: i, g })
      }
      from = i + 1
    }
  }
  return hits.sort((x, y) => x.at - y.at).map((h) => h.g)
}

export interface GuideStep {
  text: string
  guide?: Guide
}

export interface GuideMatch {
  guides: Guide[]
  /** 워밍업처럼 여러 동작을 '→'로 이어 적은 경우 단계별 */
  steps: GuideStep[]
}

/** 설명을 찾을 운동 (루틴 종목·기록 항목 모두 이 모양) */
export interface GuideTarget {
  name: string
  prescription?: string
  rest?: string
  note?: string
  isWarmup?: boolean
}

/** 운동 하나에 맞는 설명들 */
export function guidesFor(ex: GuideTarget): GuideMatch {
  if (ex.isWarmup) {
    const steps = (ex.prescription ?? '')
      .split('→')
      .map((t) => t.trim())
      .filter(Boolean)
      .map((text) => ({ text, guide: findGuides(text)[0] }))
    return { guides: findGuides(ex.name), steps }
  }
  return { guides: findGuides(ex.name), steps: [] }
}

/** 설명을 보여줄 게 있는지 (목록에 아이콘을 띄울지) */
export function hasGuide(ex: GuideTarget): boolean {
  const m = guidesFor(ex)
  return m.guides.length > 0 || m.steps.some((s) => s.guide)
}
