/**
 * 운동 동작 그림 엔진.
 * 관절 각도(또는 손·발이 닿을 위치)로 자세를 적고, 자세 사이를 부드럽게 이어서 움직이는 그림을 만든다.
 * 좌표: x는 오른쪽, y는 위쪽(바닥 y=0). 각도(도): 0=오른쪽, 90=위, 180=왼쪽, -90=아래.
 * 옆모습(side)은 오른쪽을 보고 서 있는 사람이 기준. 1=가까운 쪽, 2=먼 쪽 팔다리.
 * 앞모습(front)은 1=보는 사람 기준 왼쪽, 2=오른쪽. 위에서 본 모습(top)은 팔만 그린다.
 */
export type Vec = [number, number]
export type View = 'side' | 'front' | 'top'

export const LEN = { torso: 29, neck: 9, head: 6, ua: 16, fa: 16, hand: 0, th: 23, sh: 22, foot: 7 }
export type Lens = typeof LEN
const HALF_SHOULDER = 9.5
const HALF_HIP = 5.5
/** 옆모습에서 먼 쪽 팔다리를 살짝 비켜 그려 입체감 */
const FAR_SHIFT: Vec = [0.9, 0.7]

export type AnchorName =
  | 'hand1' | 'hand2' | 'handMid' | 'wrist1' | 'wrist2' | 'elbow1' | 'elbow2' | 'shoulder1' | 'shoulder2'
  | 'foot1' | 'foot2' | 'toe1' | 'toe2' | 'knee1' | 'knee2' | 'neck' | 'head' | 'pelvis' | 'mid' | 'back' | 'chest' | 'hip'
  | 'calf1' | 'calf2' | 'shinF1' | 'shinF2'
/** 고정 좌표, 몸의 한 점, 또는 몸의 한 점에서 조금 떨어진 곳 */
export type Anchor = Vec | AnchorName | [AnchorName, Vec]
/** [위 마디 각도, 아래 마디 각도] 또는 끝(손·발)이 닿을 곳. bend: 1이면 반시계 쪽으로 굽음 */
export type Limb = [number, number] | { to: Anchor; bend?: 1 | -1 }
export type ScaleKey = 'ua1' | 'fa1' | 'ua2' | 'fa2' | 'th1' | 'sh1' | 'th2' | 'sh2' | 'torso' | 'neck'

export interface Pose {
  /** 골반 위치 */
  p: Vec
  /** 몸통(아래쪽) 각도 */
  t: number
  /** 등 굽힘: 몸통 위쪽이 아래쪽보다 몇 도 더 도는지 (+면 반시계) */
  sb?: number
  /** 머리 각도 (없으면 몸통 위쪽과 같음) */
  h?: number
  a1: Limb
  a2?: Limb
  /** 다리 (위에서 본 모습은 안 그림) */
  l1?: Limb
  l2?: Limb
  /** 발 각도 */
  f1?: number
  f2?: number
  /** 손 각도 (손 마디가 있는 그림만) */
  w1?: number
  w2?: number
  /** 손에 든 물건 각도 */
  obj?: number
  /** 마디 길이 배율 (앞으로 향해 짧아 보이는 것 표현) */
  sc?: Partial<Record<ScaleKey, number>>
  label?: string
  /** 이 자세로 오는 데 걸리는 시간(초) */
  d?: number
  /** 이 자세에서 머무는 시간(초) */
  hold?: number
}

export type Seg = 'torso' | 'ua' | 'fa' | 'th' | 'sh'
/** 쓰는 근육 표시: 마디의 from~to 구간, side 1=앞(앞모습에선 바깥), -1=뒤(안쪽), 0=가운데 */
export interface Muscle {
  seg: Seg
  from: number
  to: number
  side?: -1 | 0 | 1
  w?: number
  /** 한쪽만 (없으면 양쪽) */
  limb?: 1 | 2
}

export type Prop =
  | { k: 'plate'; at: Anchor; r?: number; z?: Z }
  | { k: 'bar'; at: Anchor; len?: number; z?: Z }
  | { k: 'hbar'; at: Anchor; len?: number; plates?: boolean; z?: Z }
  | { k: 'db'; at: Anchor; r?: number; angle?: number | 'obj'; end?: boolean; z?: Z }
  | { k: 'pad'; a: Anchor; b: Anchor; w?: number; z?: Z }
  | { k: 'line'; a: Anchor; b: Anchor; s?: 'cable' | 'band' | 'post' | 'strap'; z?: Z }
  | { k: 'ring'; at: Anchor; r: number; w?: number; z?: Z }
  | { k: 'disc'; at: Anchor; r: number; z?: Z }
  | { k: 'wall'; x: number; top?: number; z?: Z }
type Z = 'back' | 'front'

export interface FigureSpec {
  view?: View
  poses: Pose[]
  props?: Prop[]
  muscles?: Muscle[]
  /** 바닥 높이 (false면 바닥 없음) */
  floor?: number | false
  /** 마디 길이 바꾸기 */
  lens?: Partial<Lens>
  /** 정지 그림에 쓸 자세 번호 */
  key?: number
}

export interface Skeleton {
  view: View
  pelvis: Vec
  mid: Vec
  neck: Vec
  head: Vec
  h: number
  t: number
  tu: number
  sh: [Vec, Vec]
  el: [Vec, Vec]
  wr: [Vec, Vec]
  ha: [Vec, Vec]
  hip: [Vec, Vec]
  kn: [Vec, Vec]
  an: [Vec, Vec]
  toe: [Vec, Vec]
  obj: number
}

// ───────── 벡터 ─────────
const R = Math.PI / 180
export const dir = (deg: number): Vec => [Math.cos(deg * R), Math.sin(deg * R)]
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1]]
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1]]
export const mul = (a: Vec, s: number): Vec => [a[0] * s, a[1] * s]
export const dist = (a: Vec, b: Vec): number => Math.hypot(a[0] - b[0], a[1] - b[1])
export const angleOf = (v: Vec): number => Math.atan2(v[1], v[0]) / R
const lerp = (a: number, b: number, k: number) => a + (b - a) * k
const DOWN: Limb = [-90, -90]
const lerpV = (a: Vec, b: Vec, k: number): Vec => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]

/** 두 마디 팔다리: s에서 t로 뻗을 때 가운데 관절 위치. 안 닿으면 끝까지 뻗음 */
export function ik(s: Vec, t: Vec, a: number, b: number, bend: 1 | -1): { mid: Vec; end: Vec } {
  const d = dist(s, t)
  const base = Math.atan2(t[1] - s[1], t[0] - s[0])
  const dc = Math.min(a + b - 1e-6, Math.max(Math.abs(a - b) + 1e-6, d))
  const cos = (a * a + dc * dc - b * b) / (2 * a * dc)
  const off = Math.acos(Math.max(-1, Math.min(1, cos)))
  const ang = base + bend * off
  const mid: Vec = [s[0] + a * Math.cos(ang), s[1] + a * Math.sin(ang)]
  const end: Vec = [s[0] + dc * Math.cos(base), s[1] + dc * Math.sin(base)]
  return { mid, end }
}

// ───────── 자세 → 뼈대 ─────────
function lensOf(spec: FigureSpec): Lens {
  return { ...LEN, ...spec.lens }
}

/** 몸통만 먼저 (손발 목표가 몸의 점을 가리킬 수 있어서) */
function torsoOf(pose: Pose, L: Lens) {
  const sb = pose.sb ?? 0
  const torso = L.torso * (pose.sc?.torso ?? 1)
  const mid = add(pose.p, mul(dir(pose.t), torso / 2))
  const tu = pose.t + sb
  const neck = add(mid, mul(dir(tu), torso / 2))
  const h = pose.h ?? tu
  const head = add(neck, mul(dir(h), L.neck * (pose.sc?.neck ?? 1)))
  return { mid, neck, tu, h, head }
}

type Partial0 = Omit<Skeleton, 'el' | 'wr' | 'ha' | 'kn' | 'an' | 'toe'> & Partial<Pick<Skeleton, 'el' | 'wr' | 'ha' | 'kn' | 'an' | 'toe'>>

export function resolve(a: Anchor, sk: Partial0): Vec {
  if (typeof a === 'string') return named(a, sk)
  if (typeof a[0] === 'string') return add(named(a[0], sk), a[1] as Vec)
  return a as Vec
}

function named(n: AnchorName, sk: Partial0): Vec {
  const z: Vec = [0, 0]
  switch (n) {
    case 'hand1': return sk.ha?.[0] ?? z
    case 'hand2': return sk.ha?.[1] ?? z
    case 'handMid': return sk.ha ? lerpV(sk.ha[0], sk.ha[1], 0.5) : z
    case 'wrist1': return sk.wr?.[0] ?? z
    case 'wrist2': return sk.wr?.[1] ?? z
    case 'elbow1': return sk.el?.[0] ?? z
    case 'elbow2': return sk.el?.[1] ?? z
    case 'shoulder1': return sk.sh[0]
    case 'shoulder2': return sk.sh[1]
    case 'foot1': return sk.an?.[0] ?? z
    case 'foot2': return sk.an?.[1] ?? z
    case 'toe1': return sk.toe?.[0] ?? z
    case 'toe2': return sk.toe?.[1] ?? z
    case 'knee1': return sk.kn?.[0] ?? z
    case 'knee2': return sk.kn?.[1] ?? z
    case 'neck': return sk.neck
    case 'head': return sk.head
    case 'pelvis': return sk.pelvis
    case 'mid': return sk.mid
    // 등 위 (백스쿼트 바 자리), 가슴 앞 (프론트스쿼트), 골반 앞 (힙 쓰러스트)
    case 'back': return add(add(sk.neck, mul(dir(sk.tu + 90), 3.5)), mul(dir(sk.tu), -2))
    case 'chest': return add(add(sk.neck, mul(dir(sk.tu - 90), 4)), mul(dir(sk.tu), -2.5))
    case 'hip': return add(sk.pelvis, mul(dir(sk.t - 90), 4.5))
    // 종아리 뒤 / 정강이 앞, 발목 조금 위 (레그 컬·익스텐션 패드, 노르딕 발목 고정)
    case 'calf1': return shinPoint(sk, 0, -1)
    case 'calf2': return shinPoint(sk, 1, -1)
    case 'shinF1': return shinPoint(sk, 0, 1)
    case 'shinF2': return shinPoint(sk, 1, 1)
  }
}

function shinPoint(sk: Partial0, i: 0 | 1, side: 1 | -1): Vec {
  if (!sk.kn || !sk.an) return [0, 0]
  const k = sk.kn[i]
  const a = sk.an[i]
  const d = sub(a, k)
  return add(add(k, mul(d, 0.84)), mul(dir(angleOf(d) + side * 90), 4.6))
}

function limbPoints(root: Vec, spec: Limb, a: number, b: number, sk: Partial0, tip = 0, tipAngle = 0): [Vec, Vec] {
  if (Array.isArray(spec)) {
    const m = add(root, mul(dir(spec[0]), a))
    return [m, add(m, mul(dir(spec[1]), b))]
  }
  let target = resolve(spec.to, sk)
  if (tip) target = sub(target, mul(dir(tipAngle), tip))
  const r = ik(root, target, a, b, spec.bend ?? 1)
  return [r.mid, r.end]
}

export function solve(pose: Pose, spec: FigureSpec): Skeleton {
  const view = spec.view ?? 'side'
  const L = lensOf(spec)
  const sc = pose.sc ?? {}
  const tor = torsoOf(pose, L)
  const p = pose.p
  // 위에서 본 모습: 몸통은 가슴 한가운데 한 점, 머리는 살짝 앞
  const { mid, neck, tu, h, head } = view === 'top' ? { mid: p, neck: p, tu: pose.t, h: pose.t, head: add(p, mul(dir(pose.t), 1.5)) } : tor
  let sh: [Vec, Vec]
  let hip: [Vec, Vec]
  if (view === 'front') {
    const side = dir(tu + 90)
    const sideLow = dir(pose.t + 90)
    sh = [add(neck, mul(side, HALF_SHOULDER)), add(neck, mul(side, -HALF_SHOULDER))]
    hip = [add(p, mul(sideLow, HALF_HIP)), add(p, mul(sideLow, -HALF_HIP))]
  } else if (view === 'top') {
    const side = dir(pose.t + 90)
    sh = [add(p, mul(side, HALF_SHOULDER + 1)), add(p, mul(side, -HALF_SHOULDER - 1))]
    hip = [p, p]
  } else {
    sh = [neck, add(neck, FAR_SHIFT)]
    hip = [p, add(p, FAR_SHIFT)]
  }
  const base: Partial0 = { view, pelvis: p, mid, neck, head, h, t: pose.t, tu, sh, hip, obj: pose.obj ?? 0 }

  const arm = (i: 0 | 1) => {
    const spec2 = (i === 0 ? pose.a1 : pose.a2 ?? pose.a1) as Limb
    const ua = L.ua * (sc[i === 0 ? 'ua1' : 'ua2'] ?? 1)
    const fa = L.fa * (sc[i === 0 ? 'fa1' : 'fa2'] ?? 1)
    const w = (i === 0 ? pose.w1 : pose.w2 ?? pose.w1) ?? 0
    const [e, wr] = limbPoints(sh[i], spec2, ua, fa, base, L.hand, w)
    const handTip = L.hand ? add(wr, mul(dir(w), L.hand)) : wr
    return { e, wr, handTip }
  }
  const A1 = arm(0)
  base.el = [A1.e, A1.e]
  base.wr = [A1.wr, A1.wr]
  base.ha = [A1.handTip, A1.handTip]
  const A2 = arm(1)
  base.el = [A1.e, A2.e]
  base.wr = [A1.wr, A2.wr]
  base.ha = [A1.handTip, A2.handTip]

  const leg = (i: 0 | 1) => {
    const spec2 = (i === 0 ? pose.l1 : pose.l2 ?? pose.l1) ?? DOWN
    const th = L.th * (sc[i === 0 ? 'th1' : 'th2'] ?? 1)
    const shn = L.sh * (sc[i === 0 ? 'sh1' : 'sh2'] ?? 1)
    const [k, an] = limbPoints(hip[i], spec2, th, shn, base)
    const fDefault = view === 'front' ? (i === 0 ? 200 : -20) : angleOf(sub(an, k)) + 75
    const f = (i === 0 ? pose.f1 : pose.f2 ?? pose.f1) ?? fDefault
    const footLen = view === 'front' ? L.foot * 0.55 : L.foot
    return { k, an, toe: add(an, mul(dir(f), footLen)) }
  }
  const G1 = leg(0)
  const G2 = leg(1)
  return { ...base, el: base.el, wr: base.wr, ha: base.ha, kn: [G1.k, G2.k], an: [G1.an, G2.an], toe: [G1.toe, G2.toe] } as Skeleton
}

// ───────── 자세 사이 잇기 ─────────
const ease = (k: number) => 0.5 - 0.5 * Math.cos(Math.PI * k)

function limbEnd(sk: Skeleton, which: 'a1' | 'a2' | 'l1' | 'l2'): { end: Vec; mid: Vec; root: Vec } {
  const i = which.endsWith('1') ? 0 : 1
  return which[0] === 'a' ? { end: sk.ha[i], mid: sk.el[i], root: sk.sh[i] } : { end: sk.an[i], mid: sk.kn[i], root: sk.hip[i] }
}

function bendOf(root: Vec, mid: Vec, end: Vec): 1 | -1 {
  const c = (end[0] - root[0]) * (mid[1] - root[1]) - (end[1] - root[1]) * (mid[0] - root[0])
  return c > 0 ? 1 : -1
}

function sameAnchor(a: Anchor, b: Anchor): boolean {
  if (typeof a === 'string' || typeof b === 'string') return a === b
  if (typeof a[0] === 'string' || typeof b[0] === 'string') {
    return typeof a[0] === 'string' && typeof b[0] === 'string' && a[0] === b[0]
  }
  return false
}

function lerpAnchor(a: Anchor, b: Anchor, k: number): Anchor {
  if (typeof a === 'string') return a
  if (typeof a[0] === 'string') {
    const [, oa] = a as [AnchorName, Vec]
    const [, ob] = b as [AnchorName, Vec]
    return [a[0] as AnchorName, lerpV(oa, ob, k)]
  }
  return lerpV(a as Vec, b as Vec, k)
}

function lerpLimb(A: Limb, B: Limb, k: number, skA: Skeleton, skB: Skeleton, which: 'a1' | 'a2' | 'l1' | 'l2'): Limb {
  if (Array.isArray(A) && Array.isArray(B)) return [lerp(A[0], B[0], k), lerp(A[1], B[1], k)]
  if (!Array.isArray(A) && !Array.isArray(B) && (sameAnchor(A.to, B.to) || (isVec(A.to) && isVec(B.to)))) {
    return { to: lerpAnchor(A.to, B.to, k), bend: A.bend ?? 1 }
  }
  const ea = limbEnd(skA, which)
  const eb = limbEnd(skB, which)
  const bend = !Array.isArray(A) ? (A.bend ?? 1) : !Array.isArray(B) ? (B.bend ?? 1) : bendOf(ea.root, ea.mid, ea.end)
  return { to: lerpV(ea.end, eb.end, k), bend }
}
const isVec = (a: Anchor): a is Vec => typeof a !== 'string' && typeof a[0] === 'number'

function lerpPose(A: Pose, B: Pose, k: number, skA: Skeleton, skB: Skeleton): Pose {
  const sbA = A.sb ?? 0
  const sbB = B.sb ?? 0
  const footA = (i: 0 | 1) => (i === 0 ? A.f1 : A.f2 ?? A.f1) ?? angleOf(sub(skA.toe[i], skA.an[i]))
  const footB = (i: 0 | 1) => (i === 0 ? B.f1 : B.f2 ?? B.f1) ?? angleOf(sub(skB.toe[i], skB.an[i]))
  const scKeys = new Set([...Object.keys(A.sc ?? {}), ...Object.keys(B.sc ?? {})]) as Set<ScaleKey>
  const sc: Partial<Record<ScaleKey, number>> = {}
  for (const key of scKeys) sc[key] = lerp(A.sc?.[key] ?? 1, B.sc?.[key] ?? 1, k)
  const fa1 = footA(0)
  const fb1 = footB(0)
  return {
    p: lerpV(A.p, B.p, k),
    t: lerp(A.t, B.t, k),
    sb: lerp(sbA, sbB, k),
    h: lerp(A.h ?? A.t + sbA, B.h ?? B.t + sbB, k),
    a1: lerpLimb(A.a1, B.a1, k, skA, skB, 'a1'),
    a2: lerpLimb(A.a2 ?? A.a1, B.a2 ?? B.a1, k, skA, skB, 'a2'),
    l1: lerpLimb(A.l1 ?? DOWN, B.l1 ?? DOWN, k, skA, skB, 'l1'),
    l2: lerpLimb(A.l2 ?? A.l1 ?? DOWN, B.l2 ?? B.l1 ?? DOWN, k, skA, skB, 'l2'),
    f1: lerpAngle(fa1, fb1, k),
    f2: lerpAngle(footA(1), footB(1), k),
    w1: lerp(A.w1 ?? 0, B.w1 ?? 0, k),
    w2: lerp(A.w2 ?? A.w1 ?? 0, B.w2 ?? B.w1 ?? 0, k),
    obj: lerp(A.obj ?? 0, B.obj ?? 0, k),
    sc,
  }
}
/** 발 각도는 가까운 쪽으로 돌기 (자동 계산 각도가 ±180을 넘나들 수 있어서) */
function lerpAngle(a: number, b: number, k: number): number {
  let d = b - a
  while (d > 180) d -= 360
  while (d < -180) d += 360
  return a + d * k
}

export interface Frame {
  sk: Skeleton
  label?: string
}

export interface Compiled {
  spec: FigureSpec
  duration: number
  frame: (time: number) => Frame
  still: Frame
  box: [number, number, number, number]
}

const DEFAULT_MOVE = 1.1
const DEFAULT_HOLD = 0.3

export function compile(spec: FigureSpec): Compiled {
  const poses = spec.poses
  const sks = poses.map((p) => solve(p, spec))
  const n = poses.length
  // 각 구간: [머무르기, 다음 자세로 이동]
  const segs: { i: number; j: number; hold: number; move: number }[] = []
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    segs.push({ i, j, hold: poses[i].hold ?? DEFAULT_HOLD, move: n > 1 ? (poses[j].d ?? DEFAULT_MOVE) : 0 })
  }
  const duration = segs.reduce((s, x) => s + x.hold + x.move, 0)

  const frame = (time: number): Frame => {
    if (n === 1) return { sk: sks[0], label: poses[0].label }
    let tt = ((time % duration) + duration) % duration
    for (const s of segs) {
      if (tt < s.hold) return { sk: sks[s.i], label: poses[s.i].label }
      tt -= s.hold
      if (tt < s.move) {
        const k = ease(tt / s.move)
        const pose = lerpPose(poses[s.i], poses[s.j], k, sks[s.i], sks[s.j])
        return { sk: solve(pose, spec), label: k < 0.5 ? poses[s.i].label : poses[s.j].label }
      }
      tt -= s.move
    }
    return { sk: sks[0], label: poses[0].label }
  }

  const keyIdx = Math.min(n - 1, spec.key ?? (n > 1 ? 1 : 0))
  const still: Frame = { sk: sks[keyIdx], label: poses[keyIdx].label }

  // 그림 범위: 움직이는 동안 지나가는 모든 점 + 기구
  const xs: number[] = []
  const ys: number[] = []
  const put = (v: Vec, r = 0) => {
    xs.push(v[0] - r, v[0] + r)
    ys.push(v[1] - r, v[1] + r)
  }
  const samples = n > 1 ? 60 : 1
  for (let s = 0; s < samples; s++) {
    const { sk } = frame((duration * s) / samples)
    put(sk.head, LEN.head + 1.5)
    // 위에서 본 모습은 다리를 안 그리니 범위에서도 뺌 (몸통 타원만)
    const legs = spec.view === 'top' ? [] : [...sk.hip, ...sk.kn, ...sk.an, ...sk.toe]
    if (spec.view === 'top') put(sk.pelvis, 12)
    for (const v of [sk.pelvis, sk.neck, sk.mid, ...sk.sh, ...sk.el, ...sk.ha, ...legs]) put(v, 4.5)
    for (const pr of spec.props ?? []) propPoints(pr, sk).forEach(([v, r]) => put(v, r))
  }
  if (spec.floor !== false) ys.push(spec.floor ?? 0)
  let minX = Math.min(...xs)
  let maxX = Math.max(...xs)
  let minY = Math.min(...ys)
  let maxY = Math.max(...ys)
  const pad = 5
  minX -= pad
  maxX += pad
  minY -= spec.floor !== false ? 2 : pad
  maxY += pad
  // 너무 작게 확대되지 않게 최소 크기, 화면 비율 16:10에 맞춤
  let w = Math.max(maxX - minX, 84)
  let hgt = Math.max(maxY - minY, 52)
  const aspect = 1.6
  if (w / hgt < aspect) w = hgt * aspect
  else hgt = w / aspect
  const cx = (minX + maxX) / 2
  const floorY = spec.floor !== false ? (spec.floor ?? 0) - 2 : null
  // 바닥이 있으면 바닥을 아래쪽에 붙이고 위로 늘림
  const bottom = floorY != null ? Math.min(floorY, minY) : (minY + maxY) / 2 - hgt / 2
  const box: [number, number, number, number] = [cx - w / 2, -(bottom + hgt), w, hgt]
  return { spec, duration, frame, still, box }
}

/** 기구가 차지하는 점들 (범위 계산용) */
export function propPoints(pr: Prop, sk: Skeleton): [Vec, number][] {
  switch (pr.k) {
    case 'plate': return [[resolve(pr.at, sk), pr.r ?? 12]]
    case 'bar': return [[resolve(pr.at, sk), 3]]
    case 'hbar': {
      const c = resolve(pr.at, sk)
      const l = (pr.len ?? 60) / 2
      return [[add(c, [-l, 0]), 4], [add(c, [l, 0]), 4]]
    }
    case 'db': return [[resolve(pr.at, sk), (pr.r ?? 4.5) + 3]]
    case 'pad': return [[resolve(pr.a, sk), (pr.w ?? 5) / 2], [resolve(pr.b, sk), (pr.w ?? 5) / 2]]
    case 'line': return [[resolve(pr.a, sk), 1.5], [resolve(pr.b, sk), 1.5]]
    case 'ring': return [[resolve(pr.at, sk), pr.r + 1.5]]
    case 'disc': return [[resolve(pr.at, sk), pr.r]]
    case 'wall': return [[[pr.x, 0], 2], [[pr.x, pr.top ?? 110], 2]]
  }
}
