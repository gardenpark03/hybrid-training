import { describe, expect, it } from 'vitest'
import { GUIDES } from '../data/guides'
import { FIGURES } from '../data/figures'
import { SEED_ROUTINE } from '../data/routine'
import { compile } from './figure'
import { findGuides, guidesFor, hasGuide, normalizeName } from './guide'

const keys = (name: string) => findGuides(name).map((g) => g.key)
const allExercises = SEED_ROUTINE.days.flatMap((d) => d.blocks.flatMap((b) => b.exercises))

describe('이름 맞추기', () => {
  it('괄호·띄어쓰기·기호는 무시', () => {
    expect(normalizeName('L-sit (바닥 또는 패럴렛)')).toBe('lsit')
    expect(normalizeName('무릎–벽 발목 1×10/쪽')).toBe('무릎벽발목1×10쪽')
  })
  it('긴 이름이 먼저', () => {
    expect(keys('중량 풀업')).toEqual(['wpullup'])
    expect(keys('맨몸 풀업 (최대 개수 향상)')).toEqual(['pullup'])
    expect(keys('견갑 풀업 1×8')).toEqual(['scappull'])
    expect(keys('아처 풀업 (약한 쪽 먼저)')).toEqual(['archer'])
    expect(keys('리버스 리스트 컬')).toEqual(['revwristcurl'])
    expect(keys('리스트 컬')).toEqual(['wristcurl'])
    expect(keys('푸시업 플러스')).toEqual(['pushupplus'])
    expect(keys('푸시업 (디펙트 또는 링)')).toEqual(['pushup'])
    expect(keys('옆으로 누워 외회전 (약한 쪽 먼저)')).toEqual(['sideer'])
    expect(keys('밴드 외회전 1×12/팔 (가볍게)')).toEqual(['bandER'])
    expect(keys('사이드 런지 1×6–8/쪽')).toEqual(['sidelunge'])
    expect(keys('워킹 런지 (약한 쪽 먼저)')).toEqual(['lunge'])
    expect(keys('풀 프론트레버 노출')).toEqual(['flfull'])
    expect(keys('(네거티브 블록) 풀 레이 네거티브')).toEqual(['flneg'])
    expect(keys('RDL')).toEqual(['rdl'])
    expect(keys('스탠딩 OHP')).toEqual(['ohp'])
  })
  it('"A 또는 B"는 둘 다, 적힌 순서대로', () => {
    expect(keys('프론트스쿼트 또는 레그프레스')).toEqual(['frontsquat', 'legpress'])
    expect(keys('체스트 서포티드 T바 로우 또는 실 로우')).toEqual(['tbar', 'seatedrow'])
    expect(keys('덤벨 또는 바벨 슈러그 (상부 승모)')).toEqual(['shrug'])
  })
  it('모르는 이름은 빈 목록', () => {
    expect(keys('아무 운동')).toEqual([])
    expect(keys('')).toEqual([])
  })
})

describe('루틴과 설명', () => {
  it('워밍업이 아닌 모든 종목에 설명이 있음', () => {
    const missing = allExercises.filter((e) => !e.isWarmup && findGuides(e.name).length === 0).map((e) => e.name)
    expect(missing).toEqual([])
  })
  it('워밍업 단계마다 설명이 있음', () => {
    const missing = allExercises
      .filter((e) => e.isWarmup)
      .flatMap((e) => guidesFor(e).steps)
      .filter((s) => !s.guide)
      .map((s) => s.text)
    expect(missing).toEqual([])
  })
  it('워밍업은 단계별로 나눔', () => {
    const w = allExercises.find((e) => e.id === 'mon-skill-w')!
    expect(guidesFor(w).steps.map((s) => s.guide?.key)).toEqual(['armcircle', 'scappull', 'deadhang', 'frontlever'])
    expect(hasGuide(w)).toBe(true)
  })
})

describe('설명 데이터', () => {
  it('key가 겹치지 않음', () => {
    const ks = GUIDES.map((g) => g.key)
    expect(new Set(ks).size).toBe(ks.length)
  })
  it('그림 이름이 실제로 있음', () => {
    const bad = GUIDES.filter((g) => g.fig && !FIGURES[g.fig]).map((g) => g.key)
    expect(bad).toEqual([])
  })
  it('꿀팁은 2개 이상, 문장은 비어 있지 않음', () => {
    for (const g of GUIDES) {
      expect(g.cues.length, g.key).toBeGreaterThanOrEqual(2)
      expect(g.what.length, g.key).toBeGreaterThan(10)
    }
  })
})

describe('그림', () => {
  it('모든 그림이 숫자 오류 없이 그려짐', () => {
    for (const [k, spec] of Object.entries(FIGURES)) {
      const c = compile(spec)
      expect(c.box.every(Number.isFinite), k).toBe(true)
      expect(c.duration, k).toBeGreaterThanOrEqual(0)
      for (let i = 0; i <= 12; i++) {
        const { sk } = c.frame((c.duration * i) / 12)
        const pts = [sk.pelvis, sk.neck, sk.head, ...sk.sh, ...sk.el, ...sk.ha, ...sk.kn, ...sk.an, ...sk.toe]
        expect(pts.flat().every(Number.isFinite), k).toBe(true)
      }
    }
  })
  it('손이 닿아야 하는 곳에 닿음 (철봉·바닥)', () => {
    const near = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1])
    const pull = compile(FIGURES.pullup)
    for (let i = 0; i <= 10; i++) {
      const { sk } = pull.frame((pull.duration * i) / 10)
      expect(Math.abs(sk.ha[0][1] - 128)).toBeLessThan(1)
      expect(Math.abs(sk.ha[1][1] - 128)).toBeLessThan(1)
    }
    const push = compile(FIGURES.pushup)
    const { sk } = push.frame(push.duration / 3)
    expect(near(sk.ha[0], [10, 6.5])).toBeLessThan(1)
    // 수도 플란체 푸시업: 내려가도 손은 바닥 그 자리, 어깨는 손보다 앞
    const ppp = compile(FIGURES.ppp)
    for (let i = 0; i <= 10; i++) {
      const f = ppp.frame((ppp.duration * i) / 10).sk
      expect(near(f.ha[0], [10, 1.5])).toBeLessThan(1.5)
      expect(f.sh[0][0]).toBeGreaterThan(10)
    }
  })
})
