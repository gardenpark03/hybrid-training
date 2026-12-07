import type { Anchor, AnchorName, FigureSpec, Limb, Muscle, Pose, Prop, Vec } from '../lib/figure'

/**
 * 종목별 동작 그림 데이터.
 * 좌표: 사람 키 ≈ 93 (1 ≈ 1.9cm), 바닥 y=0, 서 있을 때 골반 높이 48, 어깨 77.
 * 옆모습은 오른쪽을 보는 사람 기준. 팔 a1 / 다리 l1 = 가까운 쪽, a2 / l2 = 먼 쪽.
 */

const T = (x: number, y: number, bend: 1 | -1 = 1): Limb => ({ to: [x, y], bend })
const TA = (a: AnchorName, off: Vec = [0, 0], bend: 1 | -1 = 1): Limb => ({ to: [a, off], bend })

// ───────── 근육 표시 ─────────
const M = {
  chest: { seg: 'torso', from: 0.64, to: 0.95, side: 1, w: 5.5 },
  upperChest: { seg: 'torso', from: 0.76, to: 0.98, side: 1, w: 5.5 },
  abs: { seg: 'torso', from: 0.1, to: 0.6, side: 1, w: 4.6 },
  lats: { seg: 'torso', from: 0.42, to: 0.88, side: -1, w: 5.5 },
  upperBack: { seg: 'torso', from: 0.72, to: 1, side: -1, w: 5.5 },
  lowBack: { seg: 'torso', from: 0.04, to: 0.42, side: -1, w: 4.6 },
  core: { seg: 'torso', from: 0.1, to: 0.9, side: 0, w: 3.6 },
  edges: { seg: 'torso', from: 0.15, to: 0.62, side: 1, w: 3.4 },
  edgesHigh: { seg: 'torso', from: 0.55, to: 0.92, side: 1, w: 3.4 },
  traps: { seg: 'torso', from: 0.9, to: 1, side: 1, w: 4 },
  glutes: { seg: 'th', from: 0, to: 0.34, side: -1, w: 5.6 },
  quads: { seg: 'th', from: 0.22, to: 0.88, side: 1, w: 4.4 },
  hams: { seg: 'th', from: 0.2, to: 0.86, side: -1, w: 4.4 },
  hipFlex: { seg: 'th', from: 0, to: 0.36, side: 1, w: 4.4 },
  calves: { seg: 'sh', from: 0.06, to: 0.5, side: -1, w: 4.4 },
  delts: { seg: 'ua', from: 0, to: 0.36, side: 0, w: 5.2 },
  sideDelt: { seg: 'ua', from: 0, to: 0.4, side: 1, w: 4.6 },
  frontDelt: { seg: 'ua', from: 0, to: 0.32, side: 1, w: 4.4 },
  rearDelt: { seg: 'ua', from: 0, to: 0.34, side: -1, w: 4.4 },
  biceps: { seg: 'ua', from: 0.34, to: 0.86, side: 1, w: 4 },
  triceps: { seg: 'ua', from: 0.26, to: 0.86, side: -1, w: 4 },
  forearm: { seg: 'fa', from: 0.06, to: 0.68, side: 0, w: 4.2 },
} as const satisfies Record<string, Muscle>
const only = (m: Muscle, limb: 1 | 2): Muscle => ({ ...m, limb })

// ───────── 기구 ─────────
const pad = (a: Vec, b: Vec, w = 5): Prop => ({ k: 'pad', a, b, w })
const post = (a: Vec, b: Vec): Prop => ({ k: 'line', a, b, s: 'post' })
/** 평벤치: 윗면 높이 top, x1~x2 */
const bench = (x1: number, x2: number, top = 24): Prop[] => [pad([x1, top - 2.5], [x2, top - 2.5]), post([x1 + 6, top - 5], [x1 + 6, 0]), post([x2 - 6, top - 5], [x2 - 6, 0])]
const plate = (at: Anchor, r = 12): Prop => ({ k: 'plate', at, r })
const db = (at: AnchorName, angle?: number | 'obj'): Prop => ({ k: 'db', at, angle })

// 자주 쓰는 다리
const STAND_LEGS = { l1: [-90, -90] as Limb }
const FRONT_LEGS = { l1: [-94, -91] as Limb, l2: [-86, -89] as Limb }

// ───────── 당기기 ─────────
// 매달리는 동작은 앞모습: 철봉 높이 128, 손 간격 어깨보다 조금 넓게
const BAR_Y = 128
const GRIP = 17
const HANG_ARMS = { a1: T(-GRIP, BAR_Y, 1), a2: T(GRIP, BAR_Y, -1) }
const HANG_LEGS = { l1: [-92, -91] as Limb, l2: [-88, -89] as Limb }
const HANG_BAR: Prop = { k: 'hbar', at: [0, BAR_Y], len: 64 }

const pullup: FigureSpec = {
  view: 'front',
  floor: false,
  props: [HANG_BAR],
  muscles: [M.lats, M.biceps],
  poses: [
    { p: [0, 68.3], t: 90, ...HANG_ARMS, ...HANG_LEGS, sc: { neck: 0.85 }, d: 1.4, hold: 0.35 },
    { p: [0, 97.5], t: 90, ...HANG_ARMS, ...HANG_LEGS, d: 0.9, hold: 0.35 },
  ],
}

const wpullup: FigureSpec = {
  ...pullup,
  props: [HANG_BAR, { k: 'line', a: 'pelvis', b: ['pelvis', [0, -13]], s: 'strap' }, plate(['pelvis', [0, -19]], 6.5)],
}

const archer: FigureSpec = {
  view: 'front',
  floor: false,
  props: [{ k: 'hbar', at: [0, 128], len: 78 }],
  muscles: [M.edgesHigh, only(M.biceps, 2)],
  poses: [
    { p: [0, 72], t: 90, a1: T(-26, 128, 1), a2: T(26, 128, -1), l1: [-93, -91], l2: [-87, -89], d: 1.4, hold: 0.3 },
    { p: [11, 92], t: 86, a1: T(-26, 128, 1), a2: T(26, 128, -1), l1: [-96, -93], l2: [-90, -91], d: 1.0, hold: 0.45 },
  ],
}

const deadhang: FigureSpec = {
  view: 'front',
  floor: false,
  props: [HANG_BAR],
  muscles: [M.forearm, M.lats],
  poses: [{ p: [0, 68.3], t: 90, ...HANG_ARMS, ...HANG_LEGS, sc: { neck: 0.75 } }],
}

// 팔은 편 채 어깨만 내렸다 올림: 어깨 높이는 그대로, 몸통 길이·목 길이로 표현
const scappull: FigureSpec = {
  view: 'front',
  floor: false,
  props: [HANG_BAR],
  muscles: [M.upperBack, M.lats],
  poses: [
    { p: [0, 66.6], t: 90, ...HANG_ARMS, ...HANG_LEGS, sc: { torso: 1.06, neck: 0.55 }, label: '어깨 올라감', d: 0.9, hold: 0.3 },
    { p: [0, 71.2], t: 90, ...HANG_ARMS, ...HANG_LEGS, sc: { torso: 0.9, neck: 1.05 }, label: '어깨 내림', d: 0.7, hold: 0.6 },
  ],
}

/** 경사 패드에 엎드려 당기기 (체스트 서포티드 로우) */
const chestRowBase = (props: Prop[], hand: 'db' | 'bar'): FigureSpec => ({
  props: [
    pad([-7.3, 22.2], [21.8, 46.5], 5),
    post([-3, 21], [-3, 0]),
    post([13, 34], [13, 0]),
    ...props,
    ...(hand === 'db' ? [db('hand1'), db('hand2')] : []),
  ],
  muscles: [M.upperBack, M.lats, M.rearDelt, M.biceps],
  poses: [
    { p: [-6, 33], t: 40, h: 30, a1: [-90, -90], l1: T(-38, 5, 1), f1: -70, d: 1.3, hold: 0.25 },
    { p: [-6, 33], t: 40, h: 30, a1: [-145, -90], l1: T(-38, 5, 1), f1: -70, d: 0.9, hold: 0.45 },
  ],
})
const chestrow = chestRowBase([], 'db')
const tbar = chestRowBase([{ k: 'line', a: [58, 2], b: 'hand1', s: 'post', z: 'front' }, plate(['hand1', [8, -4]], 9), { k: 'disc', at: 'hand1', r: 2.2 }], 'bar')

/** 시티드 케이블 로우 (실 로우): 의자에 앉아 앞 도르래 손잡이를 배 쪽으로 */
const seatedrow: FigureSpec = {
  props: [
    pad([-14, 21.5], [10, 21.5], 4),
    post([-2, 19], [-2, 0]),
    pad([40, 4], [44, 20], 3),
    post([63, 0], [63, 58]),
    { k: 'disc', at: [62, 44], r: 2.6 },
    { k: 'line', a: [62, 44], b: 'hand1', s: 'cable' },
    { k: 'disc', at: 'hand1', r: 2 },
  ],
  muscles: [M.lats, M.upperBack, M.rearDelt, M.biceps],
  poses: [
    { p: [0, 25], t: 80, h: 76, a1: T(34, 44, -1), l1: T(38.5, 11, 1), f1: 80, d: 1.2, hold: 0.25 },
    { p: [0, 25], t: 92, h: 90, a1: T(9, 40, -1), l1: T(38.5, 11, 1), f1: 80, d: 0.9, hold: 0.45 },
  ],
}

const onearmrow: FigureSpec = {
  props: [...bench(-42, 26, 24), db('hand1')],
  muscles: [only(M.lats, 1), only(M.rearDelt, 1), only(M.biceps, 1)],
  poses: [
    { p: [-12, 48.5], t: 14, a1: [-90, -90], a2: T(19, 26, -1), l1: T(-8, 4, 1), l2: [-93, 178], f2: 188, d: 1.2, hold: 0.25 },
    { p: [-12, 48.5], t: 14, a1: [-170, -90], a2: T(19, 26, -1), l1: T(-8, 4, 1), l2: [-93, 178], f2: 188, d: 0.9, hold: 0.45 },
  ],
}

const facepull: FigureSpec = {
  view: 'top',
  floor: false,
  props: [{ k: 'line', a: [0, 52], b: 'hand1', s: 'band' }, { k: 'line', a: [0, 52], b: 'hand2', s: 'band' }, { k: 'disc', at: [0, 52], r: 2.4 }],
  muscles: [M.delts],
  poses: [
    { p: [0, 0], t: 90, a1: [98, 86], a2: [82, 94], d: 1.2, hold: 0.25 },
    { p: [0, 0], t: 90, a1: [182, 60], a2: [-2, 120], sc: { fa1: 0.4, fa2: 0.4 }, d: 0.9, hold: 0.5 },
  ],
}

const pullapart: FigureSpec = {
  view: 'top',
  floor: false,
  props: [{ k: 'line', a: 'hand1', b: 'hand2', s: 'band' }],
  muscles: [M.delts],
  poses: [
    { p: [0, 0], t: 90, a1: [95, 88], a2: [85, 92], d: 1.1, hold: 0.25 },
    { p: [0, 0], t: 90, a1: [178, 180], a2: [2, 0], d: 0.9, hold: 0.45 },
  ],
}

const reardelt: FigureSpec = {
  view: 'top',
  floor: false,
  props: [{ k: 'disc', at: 'hand1', r: 2.4 }, { k: 'disc', at: 'hand2', r: 2.4 }],
  muscles: [M.delts],
  poses: [
    { p: [0, 0], t: 90, a1: [96, 55], a2: [84, 125], d: 1.3, hold: 0.25 },
    { p: [0, 0], t: 90, a1: [182, 155], a2: [-2, 25], d: 0.9, hold: 0.45 },
  ],
}

// ───────── 밀기 ─────────
const benchpress: FigureSpec = {
  props: [...bench(-47, 14, 24), plate('hand1')],
  muscles: [M.chest, M.triceps, M.frontDelt],
  poses: [
    { p: [0, 29], t: 180, h: 178, a1: T(-27, 61, -1), l1: T(19, 3, 1), d: 1.0, hold: 0.3 },
    { p: [0, 29], t: 180, h: 178, a1: T(-20, 36.5, -1), l1: T(19, 3, 1), d: 1.6, hold: 0.25 },
  ],
}

const inclinedb: FigureSpec = {
  props: [pad([-5, 20], [-40, 37.6]), pad([-8, 19.5], [12, 19.5]), post([-20, 27], [-20, 0]), post([6, 17], [6, 0]), db('hand1'), db('hand2')],
  muscles: [M.upperChest, M.frontDelt, M.triceps],
  poses: [
    { p: [0, 27], t: 155, a1: T(-15.5, 68.9, -1), l1: T(22, 3, 1), d: 1.0, hold: 0.3 },
    { p: [0, 27], t: 155, a1: T(-17.5, 41.8, -1), l1: T(22, 3, 1), d: 1.5, hold: 0.25 },
  ],
}

const inclinemachine: FigureSpec = {
  props: [
    post([-42, 94], [-42, 0]),
    pad([-6.1, 21.7], [-29.6, 55.3]),
    pad([-8, 19.5], [12, 19.5]),
    post([2, 17], [2, 0]),
    { k: 'line', a: [-41, 92], b: 'hand1', s: 'post', z: 'front' },
    { k: 'disc', at: 'hand1', r: 2.4 },
  ],
  muscles: [M.upperChest, M.frontDelt, M.triceps],
  poses: [
    { p: [0, 26], t: 125, a1: T(-5, 50.6, -1), l1: T(22, 3, 1), d: 1.4, hold: 0.25 },
    { p: [0, 26], t: 125, a1: T(7.8, 68.9, -1), l1: T(22, 3, 1), d: 1.0, hold: 0.3 },
  ],
}

const pushupPose = (th: number, extra: Partial<Pose> = {}): Pose => ({
  p: [-59 + 45 * Math.cos((th * Math.PI) / 180), 7 + 45 * Math.sin((th * Math.PI) / 180)],
  t: th,
  h: th - 6,
  a1: T(10, 6.5, -1),
  l1: [th + 180, th + 180],
  f1: -75,
  ...extra,
})
const pushup: FigureSpec = {
  props: [pad([6, 2.5], [14, 2.5], 5)],
  muscles: [M.chest, M.triceps, M.frontDelt],
  poses: [pushupPose(25.2, { d: 0.9, hold: 0.3 }), pushupPose(5.8, { d: 1.4, hold: 0.2 })],
}

const pushupplus: FigureSpec = {
  props: [pad([6, 2.5], [14, 2.5], 5)],
  muscles: [{ seg: 'torso', from: 0.58, to: 0.86, side: 0, w: 4.6 }],
  poses: [pushupPose(24.2, { sc: { ua1: 0.95, ua2: 0.95 }, label: '가슴 내림', d: 0.8, hold: 0.25 }), pushupPose(26.4, { sc: { ua1: 1.05, ua2: 1.05 }, label: '등 밀어 올림', d: 0.8, hold: 0.45 })],
}

const dipProps: Prop[] = [{ k: 'hbar', at: [-1, 85], len: 46 }]
const dip: FigureSpec = {
  floor: false,
  props: dipProps,
  muscles: [{ ...M.chest, from: 0.55, to: 0.86 }, M.triceps, M.frontDelt],
  poses: [
    { p: [-3, 88.3], t: 82, h: 80, a1: T(0, 85, -1), l1: [-100, -160], l2: [-95, -150], d: 1.0, hold: 0.3 },
    { p: [1.1, 73.1], t: 68, h: 66, a1: T(0, 85, -1), l1: [-104, -162], l2: [-99, -152], d: 1.5, hold: 0.25 },
  ],
}
const wdip: FigureSpec = {
  ...dip,
  props: [...dipProps, { k: 'line', a: 'pelvis', b: ['pelvis', [4, -11]], s: 'strap' }, plate(['pelvis', [4, -16]], 6.5)],
}

const OHP_GRIP = 16
const ohp: FigureSpec = {
  view: 'front',
  props: [{ k: 'hbar', at: 'handMid', len: 74, plates: true }],
  muscles: [M.delts, M.triceps],
  poses: [
    { p: [0, 48], t: 90, a1: T(-OHP_GRIP, 79, 1), a2: T(OHP_GRIP, 79, -1), ...FRONT_LEGS, d: 1.3, hold: 0.25 },
    { p: [0, 48], t: 90, a1: T(-OHP_GRIP, 108.3, 1), a2: T(OHP_GRIP, 108.3, -1), ...FRONT_LEGS, d: 1.0, hold: 0.35 },
  ],
}

const cablefly: FigureSpec = {
  props: [{ k: 'line', a: [-30, 10], b: 'hand1', s: 'cable' }, { k: 'disc', at: [-30, 10], r: 2.6 }, { k: 'disc', at: 'hand1', r: 2 }],
  muscles: [M.upperChest, M.frontDelt],
  poses: [
    { p: [0, 48], t: 88, a1: [-100, -92], l1: T(6, 3, 1), l2: T(-8, 3, 1), d: 1.3, hold: 0.25 },
    { p: [0, 48], t: 88, a1: [28, 42], l1: T(6, 3, 1), l2: T(-8, 3, 1), d: 1.0, hold: 0.45 },
  ],
}

const lateral: FigureSpec = {
  view: 'front',
  props: [db('hand1'), db('hand2')],
  muscles: [M.sideDelt],
  poses: [
    { p: [0, 48], t: 90, a1: [258, 263], a2: [-78, -83], ...FRONT_LEGS, d: 1.4, hold: 0.2 },
    { p: [0, 48], t: 90, a1: [182, 190], a2: [-2, -10], ...FRONT_LEGS, d: 1.0, hold: 0.4 },
  ],
}

const shrug: FigureSpec = {
  view: 'front',
  props: [db('hand1'), db('hand2')],
  muscles: [M.traps],
  poses: [
    { p: [0, 48], t: 90, a1: [-97, -93], a2: [-83, -87], ...FRONT_LEGS, label: '힘 빼고 내림', d: 1.1, hold: 0.25 },
    { p: [0, 48], t: 90, a1: [-97, -93], a2: [-83, -87], ...FRONT_LEGS, sc: { torso: 1.09, neck: 0.72 }, label: '귀 쪽으로 으쓱', d: 0.8, hold: 0.55 },
  ],
}

// ───────── 팔 ─────────
const bbcurl: FigureSpec = {
  props: [plate('hand1', 8.5)],
  muscles: [M.biceps, M.forearm],
  poses: [
    { p: [0, 48], t: 90, a1: [-92, -88], ...STAND_LEGS, d: 1.4, hold: 0.2 },
    { p: [0, 48], t: 91, a1: [-95, 75], ...STAND_LEGS, d: 1.0, hold: 0.35 },
  ],
}

const hammer: FigureSpec = {
  props: [db('hand1', 'obj')],
  muscles: [{ ...M.biceps, from: 0.5, to: 0.9 }, M.forearm],
  poses: [
    { p: [0, 48], t: 90, a1: [-92, -88], ...STAND_LEGS, obj: 2, d: 1.4, hold: 0.2 },
    { p: [0, 48], t: 91, a1: [-95, 72], ...STAND_LEGS, obj: 162, d: 1.0, hold: 0.35 },
  ],
}

const inclinecurl: FigureSpec = {
  props: [pad([-6.1, 22.7], [-29.6, 56.3]), pad([-8, 20.5], [12, 20.5]), post([-18, 36], [-18, 0]), post([6, 18], [6, 0]), db('hand1'), db('hand2')],
  muscles: [M.biceps],
  poses: [
    { p: [0, 27], t: 125, h: 110, a1: [-90, -90], l1: T(22, 3, 1), d: 1.5, hold: 0.2 },
    { p: [0, 27], t: 125, h: 110, a1: [-90, 68], l1: T(22, 3, 1), d: 1.0, hold: 0.35 },
  ],
}

const pushdown: FigureSpec = {
  props: [{ k: 'line', a: [16, 120], b: 'hand1', s: 'cable' }, { k: 'disc', at: [16, 120], r: 2.6 }, { k: 'disc', at: 'hand1', r: 2 }],
  muscles: [M.triceps],
  poses: [
    { p: [0, 48], t: 84, a1: [-95, 45], l1: T(3, 3, 1), l2: T(-5, 3, 1), d: 1.2, hold: 0.2 },
    { p: [0, 48], t: 84, a1: [-95, -80], l1: T(3, 3, 1), l2: T(-5, 3, 1), d: 0.9, hold: 0.4 },
  ],
}

const ohext: FigureSpec = {
  props: [{ k: 'line', a: [-30, 52], b: 'hand1', s: 'cable' }, { k: 'disc', at: [-30, 52], r: 2.6 }, { k: 'disc', at: 'hand1', r: 2 }],
  muscles: [M.triceps],
  poses: [
    { p: [0, 46], t: 66, a1: [82, 240], l1: T(13, 3, 1), l2: T(-16, 3, 1), f2: -40, d: 1.4, hold: 0.2 },
    { p: [0, 46], t: 66, a1: [82, 58], l1: T(13, 3, 1), l2: T(-16, 3, 1), f2: -40, d: 1.0, hold: 0.4 },
  ],
}

const wristcurl: FigureSpec = {
  lens: { hand: 5 },
  props: [pad([-12, 20], [6, 20]), post([-3, 17], [-3, 0]), db('hand1')],
  muscles: [M.forearm],
  poses: [
    { p: [0, 26], t: 55, a1: [-100, -5], l1: T(27, 3, 1), w1: -55, d: 1.2, hold: 0.2 },
    { p: [0, 26], t: 55, a1: [-100, -5], l1: T(27, 3, 1), w1: 45, d: 0.9, hold: 0.35 },
  ],
}
const revwristcurl: FigureSpec = {
  ...wristcurl,
  poses: [
    { ...wristcurl.poses[0], w1: -50, d: 1.2 },
    { ...wristcurl.poses[1], w1: 30, d: 0.9 },
  ],
}

const prosup: FigureSpec = {
  view: 'front',
  props: [{ k: 'db', at: 'hand2', angle: 'obj', end: true, r: 4 }],
  muscles: [],
  poses: [
    { p: [0, 48], t: 90, a1: [-97, -93], a2: [-90, -90], ...FRONT_LEGS, sc: { fa2: 0.2 }, obj: 90, d: 0.8, hold: 0.2, label: '가운데' },
    { p: [0, 48], t: 90, a1: [-97, -93], a2: [-90, -90], ...FRONT_LEGS, sc: { fa2: 0.2 }, obj: 160, d: 0.9, hold: 0.3, label: '안쪽으로' },
    { p: [0, 48], t: 90, a1: [-97, -93], a2: [-90, -90], ...FRONT_LEGS, sc: { fa2: 0.2 }, obj: 90, d: 0.8, hold: 0.2, label: '가운데' },
    { p: [0, 48], t: 90, a1: [-97, -93], a2: [-90, -90], ...FRONT_LEGS, sc: { fa2: 0.2 }, obj: 20, d: 0.9, hold: 0.3, label: '바깥쪽으로' },
  ],
}

// ───────── 하체 ─────────
const backsquat: FigureSpec = {
  props: [plate('back')],
  muscles: [M.quads, M.glutes],
  poses: [
    { p: [2.5, 47.5], t: 87, a1: TA('back', [0, -3], 1), l1: T(0, 3, 1), sc: { fa1: 0.75, fa2: 0.75 }, d: 1.1, hold: 0.3 },
    { p: [-14, 25], t: 47, a1: TA('back', [0, -3], 1), l1: T(0, 3, 1), sc: { fa1: 0.75, fa2: 0.75 }, d: 1.6, hold: 0.2 },
  ],
}

const frontsquat: FigureSpec = {
  props: [plate('chest')],
  muscles: [M.quads, M.glutes, M.upperBack],
  poses: [
    { p: [0, 47.6], t: 88, a1: TA('chest', [0, 0], 1), l1: T(0, 3, 1), sc: { fa1: 0.8, fa2: 0.8 }, d: 1.1, hold: 0.3 },
    { p: [-11.8, 19], t: 66, a1: TA('chest', [0, 0], 1), l1: T(0, 3, 1), sc: { fa1: 0.8, fa2: 0.8 }, d: 1.6, hold: 0.2 },
  ],
}

const legpress: FigureSpec = {
  props: [
    pad([-34, 2], [52, 2], 3),
    post([12, 34], [42, 64]),
    pad([-4.8, 12.3], [-34.7, 37.3]),
    pad([-5, 11.5], [9, 9]),
    post([-8, 9], [-8, 0]),
    post([7, 7], [7, 0]),
    { k: 'pad', a: ['foot1', [-7.8, 12]], b: ['foot1', [7.8, -3.5]], w: 4, z: 'front' },
  ],
  muscles: [M.quads, M.glutes],
  poses: [
    { p: [0, 18], t: 140, a1: T(2, 17, -1), l1: T(30, 50.2, 1), f1: 120, d: 1.0, hold: 0.3 },
    { p: [0, 18], t: 140, a1: T(2, 17, -1), l1: T(15, 38, 1), f1: 120, d: 1.4, hold: 0.2 },
  ],
}

const rdl: FigureSpec = {
  props: [plate('hand1')],
  muscles: [M.hams, M.glutes, M.lowBack],
  poses: [
    { p: [0.5, 47.3], t: 89, a1: [-90, -90], l1: T(0, 3, 1), d: 1.1, hold: 0.3 },
    { p: [-23, 38], t: 28, a1: [-90, -90], l1: T(0, 3, 1), d: 1.6, hold: 0.25 },
  ],
}

const deadlift: FigureSpec = {
  props: [plate('hand1')],
  muscles: [M.glutes, M.hams, M.lowBack],
  poses: [
    { p: [-21.5, 32.2], t: 24, a1: [-93.6, -93.6], l1: T(0, 3, 1), d: 0.7, hold: 0.45 },
    { p: [-17, 40.5], t: 42, a1: [-91, -91], l1: T(0, 3, 1), d: 0.65, hold: 0 },
    { p: [1, 47.5], t: 90, a1: [-90, -90], l1: T(0, 3, 1), d: 0.65, hold: 0.6 },
    { p: [-17, 40.5], t: 42, a1: [-91, -91], l1: T(0, 3, 1), d: 0.75, hold: 0 },
  ],
}

const bss: FigureSpec = {
  props: [pad([-44, 19.5], [-24, 19.5]), post([-34, 17], [-34, 0]), db('hand1')],
  muscles: [only(M.quads, 1), only(M.glutes, 1)],
  poses: [
    { p: [0, 44], t: 88, a1: [-90, -90], l1: T(18, 3, 1), l2: T(-29, 26, 1), f2: 190, d: 1.1, hold: 0.3 },
    { p: [-2, 25], t: 80, a1: [-92, -92], l1: T(18, 3, 1), l2: T(-29, 26, 1), f2: 190, d: 1.5, hold: 0.2 },
  ],
}

const lunge: FigureSpec = {
  props: [db('hand1')],
  muscles: [only(M.quads, 1), only(M.glutes, 1)],
  poses: [
    { p: [-13, 47.5], t: 90, a1: [-90, -90], l1: T(-12, 3, 1), l2: T(-14, 3, 1), d: 1.1, hold: 0.3 },
    { p: [8, 25], t: 88, a1: [-91, -91], l1: T(26, 3, 1), l2: T(-14, 5.5, 1), f2: -55, d: 1.2, hold: 0.25 },
  ],
}

const legcurl: FigureSpec = {
  props: [...bench(-24, 42, 24), { k: 'disc', at: 'calf1', r: 3.6 }],
  muscles: [M.hams],
  poses: [
    { p: [0, 29.5], t: 2, h: 10, a1: T(40, 19, -1), l1: [180, 180], f1: 185, d: 1.4, hold: 0.2 },
    { p: [0, 29.5], t: 2, h: 10, a1: T(40, 19, -1), l1: [180, 80], f1: 165, d: 0.9, hold: 0.4 },
  ],
}

const legext: FigureSpec = {
  props: [pad([-6, 24.5], [22, 24.5]), pad([-7.4, 28.7], [-13.1, 61.2]), post([4, 22], [4, 0]), { k: 'disc', at: 'shinF1', r: 3.6 }],
  muscles: [M.quads],
  poses: [
    { p: [0, 30], t: 100, a1: T(6, 25.5, -1), l1: [0, -90], d: 1.3, hold: 0.2 },
    { p: [0, 30], t: 100, a1: T(6, 25.5, -1), l1: [0, 5], d: 0.9, hold: 0.45 },
  ],
}

const calf: FigureSpec = {
  props: [pad([6, 4], [24, 4], 8), db('hand1')],
  muscles: [M.calves],
  poses: [
    { p: [0.4, 50.6], t: 90, a1: [-90, -90], ...STAND_LEGS, f1: 20, d: 1.2, hold: 0.35 },
    { p: [2.05, 57.95], t: 90, a1: [-90, -90], ...STAND_LEGS, f1: -45, d: 0.9, hold: 0.5 },
  ],
}

const hipthrust: FigureSpec = {
  props: [pad([-42, 19.5], [-22, 19.5]), post([-32, 17], [-32, 0]), plate('hip')],
  muscles: [M.glutes, M.hams],
  poses: [
    { p: [0, 10], t: 146.3, h: 150, a1: TA('hip', [0, 0], -1), l1: T(26, 3, 1), d: 1.3, hold: 0.25 },
    { p: [5, 26], t: 180, h: 160, a1: TA('hip', [0, 0], -1), l1: T(26, 3, 1), d: 0.9, hold: 0.6 },
  ],
}

const nordicPose = (deg: number, extra: Partial<Pose> = {}): Pose => {
  const r = (deg * Math.PI) / 180
  const hip: Vec = [23 * Math.cos(r), 4.5 + 23 * Math.sin(r)]
  return { p: hip, t: deg, a1: [-55, 15], l1: [deg + 180, 180], f1: 185, ...extra }
}
const nordic: FigureSpec = {
  props: [{ k: 'disc', at: 'calf1', r: 3.4 }, post([-20, 9], [-20, 0])],
  muscles: [M.hams],
  poses: [
    nordicPose(90, { d: 1.2, hold: 0.4 }),
    nordicPose(62, { d: 1.1, hold: 0 }),
    nordicPose(35, { d: 1.1, hold: 0 }),
    nordicPose(15, { a1: T(48, 1.5, -1), d: 0.6, hold: 0.3 }),
    nordicPose(35, { d: 0.6, hold: 0 }),
    nordicPose(62, { d: 0.6, hold: 0 }),
  ],
}

// ───────── 코어 ─────────
const hlr: FigureSpec = {
  floor: false,
  props: [{ k: 'bar', at: [2, 128] }],
  muscles: [M.abs, M.hipFlex],
  poses: [
    { p: [0, 65], t: 90, a1: T(2, 128, -1), l1: [-88, -92], l2: [-90, -94], d: 1.4, hold: 0.25 },
    { p: [3, 67], t: 104, sb: -15, h: 80, a1: T(2, 128, -1), l1: [16, 16], l2: [14, 14], d: 1.0, hold: 0.45 },
  ],
}

const abwheelPose = (deg: number, t: number, sb: number, hand: Vec, extra: Partial<Pose> = {}): Pose => {
  const r = (deg * Math.PI) / 180
  return { p: [23 * Math.cos(r), 4.5 + 23 * Math.sin(r)], t, sb, a1: T(hand[0], hand[1], -1), l1: [deg + 180, 180], f1: 185, ...extra }
}
const abwheel: FigureSpec = {
  props: [{ k: 'ring', at: 'hand1', r: 9, w: 2.6 }, { k: 'disc', at: 'hand1', r: 1.6 }],
  muscles: [M.abs, M.lats],
  poses: [
    abwheelPose(112, 30, -10, [20, 9.5], { d: 1.0, hold: 0.3 }),
    abwheelPose(70, 26, -8, [50, 9.5], { d: 0.9, hold: 0 }),
    abwheelPose(28, 20, -6, [75, 9.5], { d: 0.9, hold: 0.35 }),
    abwheelPose(70, 26, -8, [50, 9.5], { d: 0.8, hold: 0 }),
  ],
}

const ccrunch: FigureSpec = {
  props: [{ k: 'line', a: [26, 112], b: 'hand1', s: 'cable' }, { k: 'disc', at: [26, 112], r: 2.6 }],
  muscles: [M.abs],
  poses: [
    { p: [-2.8, 27.3], t: 78, a1: TA('head', [4, -3], -1), l1: [-83, 180], f1: 185, d: 1.1, hold: 0.25 },
    { p: [-2.8, 27.3], t: 64, sb: -56, h: -20, a1: TA('head', [4, -3], -1), l1: [-83, 180], f1: 185, d: 0.9, hold: 0.45 },
  ],
}

const deadbugBase: Pose = { p: [0, 6], t: 180, a1: [90, 90], l1: [90, 0] }
const deadbug: FigureSpec = {
  muscles: [M.abs],
  poses: [
    { ...deadbugBase, d: 0.9, hold: 0.3 },
    { ...deadbugBase, a1: [175, 175], a2: [90, 90], l1: [90, 0], l2: [10, 8], d: 1.3, hold: 0.4 },
    { ...deadbugBase, d: 0.9, hold: 0.3 },
    { ...deadbugBase, a1: [90, 90], a2: [175, 175], l1: [10, 8], l2: [90, 0], d: 1.3, hold: 0.4 },
  ],
}

const hollow: FigureSpec = {
  muscles: [M.abs],
  poses: [
    { p: [0, 6], t: 180, sb: -14, a1: [10, 8], l1: [55, -5], label: '쉬운 버전', d: 0.8, hold: 1.6 },
    { p: [0, 6], t: 180, sb: -18, a1: [166, 166], l1: [15, 15], label: '완성 자세', d: 0.8, hold: 1.8 },
  ],
}

const sideplank: FigureSpec = {
  view: 'front',
  muscles: [M.core],
  poses: [{ p: [0, 20], t: 165, a1: [-92, 0], a2: [80, 80], l1: [-15, -15], l2: [-15, -15], f1: -60, f2: -60, sc: { fa1: 0.3 } }],
}

const copenhagen: FigureSpec = {
  view: 'front',
  props: [pad([32, 31], [56, 31]), post([50, 28], [50, 0])],
  muscles: [only({ seg: 'th', from: 0.12, to: 0.86, side: -1, w: 4.4 }, 2), M.core],
  poses: [{ p: [0, 29.5], t: 182, a1: [-90, 0], a2: [80, 80], l1: [2, 2], l2: [2, 2], f1: -40, f2: 40, sc: { fa1: 0.3 } }],
}

const suitcaseBase: Pose = { p: [0, 48], t: 90, a1: [-100, -96], a2: [-86, -88], ...FRONT_LEGS }
const suitcase: FigureSpec = {
  view: 'front',
  props: [db('hand2')],
  muscles: [M.edges],
  poses: [
    { ...suitcaseBase, d: 0.35, hold: 0.05 },
    { ...suitcaseBase, p: [0, 48.6], l1: [-97, -90], sc: { th1: 0.8 }, d: 0.35, hold: 0.05 },
    { ...suitcaseBase, d: 0.35, hold: 0.05 },
    { ...suitcaseBase, p: [0, 48.6], l2: [-83, -90], sc: { th2: 0.8 }, d: 0.35, hold: 0.05 },
  ],
}

const pallof: FigureSpec = {
  view: 'top',
  floor: false,
  props: [{ k: 'line', a: [50, 18], b: 'handMid', s: 'band' }, { k: 'disc', at: [50, 18], r: 2.4 }],
  muscles: [],
  poses: [
    { p: [0, 0], t: 90, a1: T(-1.5, 9, 1), a2: T(1.5, 9, -1), d: 1.0, hold: 0.3 },
    { p: [0, 0], t: 90, a1: T(-1.5, 29.5, 1), a2: T(1.5, 29.5, -1), d: 0.9, hold: 1.0 },
  ],
}

const lsit: FigureSpec = {
  props: [pad([-6, 12], [6, 12], 3), post([-4, 11], [-6, 0]), post([4, 11], [6, 0])],
  muscles: [M.abs, M.hipFlex, M.triceps],
  poses: [
    { p: [0.5, 15.5], t: 91, a1: T(0, 12, -1), l1: [40, -50], label: '턱 L-sit', d: 0.8, hold: 1.5 },
    { p: [0.5, 15.5], t: 92, a1: T(0, 12, -1), l1: [2, 0], label: 'L-sit', d: 0.8, hold: 1.8 },
  ],
}

const birddogBase: Pose = { p: [-14, 27.5], t: 12, h: 8, a1: T(14.5, 1.5, -1), l1: [-90, 180], f1: 185 }
const birddog: FigureSpec = {
  muscles: [M.lowBack, M.glutes],
  poses: [
    { ...birddogBase, d: 0.9, hold: 0.3 },
    { ...birddogBase, a1: [8, 8], a2: T(14.5, 1.5, -1), l1: [-90, 180], l2: [184, 184], f2: 180, d: 1.2, hold: 0.6 },
    { ...birddogBase, d: 0.9, hold: 0.3 },
    { ...birddogBase, a1: T(14.5, 1.5, -1), a2: [8, 8], l1: [184, 184], l2: [-90, 180], f1: 180, f2: 185, d: 1.2, hold: 0.6 },
  ],
}

// ───────── 맨몸 기술 ─────────
const handstand: FigureSpec = {
  props: [{ k: 'wall', x: -8.5, top: 118 }],
  muscles: [M.delts, M.core],
  poses: [{ p: [-1.5, 62.4], t: -88, h: -84, a1: T(1.5, 1.5, -1), l1: [92, 92], f1: 130 }],
}

const plancheLean = (ankleX: number, th: number, extra: Partial<Pose> = {}): Pose => {
  const r = (th * Math.PI) / 180
  return { p: [ankleX + 45 * Math.cos(r), 7 + 45 * Math.sin(r)], t: th, h: th - 8, a1: T(10, 1.5, -1), l1: [th + 180, th + 180], ...extra }
}
// 수도 플란체 푸시업: 린 자세 그대로 팔을 굽혀 내려감
const ppp: FigureSpec = {
  muscles: [M.frontDelt, M.chest, M.triceps],
  poses: [
    plancheLean(-51.4, 20.2, { f1: -126, d: 0.9, hold: 0.3, label: '어깨를 손보다 앞으로' }),
    plancheLean(-48, 6.5, { f1: -126, d: 1.3, hold: 0.25, label: '기울기 유지하며 내려가기' }),
  ],
}
const planche: FigureSpec = {
  muscles: [M.frontDelt, M.abs],
  poses: [plancheLean(-59.1, 21, { f1: -75, d: 0.9, hold: 0.3, label: '시작' }), plancheLean(-51.4, 20.2, { f1: -126, d: 1.1, hold: 1.4, label: '앞으로 기울이기' })],
}

const FL = { bar: [0, 100] as Vec, p: [43, 72] as Vec }
const flPose = (l1: Limb, l2: Limb | undefined, label: string, extra: Partial<Pose> = {}): Pose => ({ p: FL.p, t: 180, h: 182, a1: T(FL.bar[0], FL.bar[1], -1), l1, l2, label, d: 0.6, hold: 1.3, ...extra })
const frontlever: FigureSpec = {
  floor: false,
  props: [{ k: 'bar', at: FL.bar }],
  muscles: [M.lats, M.abs],
  poses: [flPose([140, 0], undefined, '턱'), flPose([90, 0], undefined, '어드밴스드 턱'), flPose([0, 0], [90, 0], '한 다리'), flPose([0, 0], undefined, '풀')],
}
const flfull: FigureSpec = { ...frontlever, poses: [flPose([0, 0], undefined, '풀 프론트레버', { hold: 1 })] }

const flneg: FigureSpec = {
  floor: false,
  props: [{ k: 'bar', at: FL.bar }],
  muscles: [M.lats, M.abs],
  poses: [
    { p: [4, 99], t: 270, a1: T(0, 100, -1), l1: [90, 90], f1: 92, label: '거꾸로 매달리기', d: 1.0, hold: 0.6 },
    { p: [30.5, 90.5], t: 225, a1: T(0, 100, -1), l1: [45, 45], label: '천천히 내리기', d: 2.2, hold: 0 },
    { p: FL.p, t: 180, h: 182, a1: T(0, 100, -1), l1: [0, 0], label: '수평까지', d: 2.2, hold: 0.4 },
  ],
}

// ───────── 교정·가동성 ─────────
const sidelyingBase: Pose = { p: [0, 11.5], t: 180, a1: [180, 180], a2: [0, -90], l1: [-3, 3], l2: [3, -3], f1: -30, f2: 30 }
const sideer: FigureSpec = {
  view: 'front',
  props: [db('hand2')],
  muscles: [only({ seg: 'ua', from: 0, to: 0.34, side: 0, w: 5 }, 2)],
  poses: [
    { ...sidelyingBase, d: 0.6, hold: 0.3 },
    { ...sidelyingBase, a2: [0, -90], sc: { fa2: 0.15 }, d: 0.5, hold: 0 },
    { ...sidelyingBase, a2: [0, 90], sc: { fa2: 0.15 }, d: 0.2, hold: 0 },
    { ...sidelyingBase, a2: [0, 90], d: 0.5, hold: 0.45 },
    { ...sidelyingBase, a2: [0, 90], sc: { fa2: 0.15 }, d: 0.6, hold: 0 },
    { ...sidelyingBase, a2: [0, -90], sc: { fa2: 0.15 }, d: 0.2, hold: 0 },
  ],
}

const bandER: FigureSpec = {
  view: 'top',
  floor: false,
  props: [{ k: 'line', a: [-44, 22], b: 'hand2', s: 'band' }, { k: 'disc', at: [-44, 22], r: 2.4 }],
  muscles: [only({ seg: 'fa', from: 0, to: 0.3, side: 0, w: 4 }, 2)],
  poses: [
    { p: [0, 0], t: 90, a1: [-90, -90], a2: [-80, 140], sc: { ua1: 0.12, fa1: 0.12, ua2: 0.18 }, d: 1.2, hold: 0.25 },
    { p: [0, 0], t: 90, a1: [-90, -90], a2: [-80, 25], sc: { ua1: 0.12, fa1: 0.12, ua2: 0.18 }, d: 0.9, hold: 0.45 },
  ],
}

const wallslide: FigureSpec = {
  view: 'front',
  muscles: [M.edgesHigh],
  poses: [
    { p: [0, 48], t: 90, a1: [200, 100], a2: [-20, 80], ...FRONT_LEGS, d: 1.3, hold: 0.3 },
    { p: [0, 48], t: 90, a1: [118, 108], a2: [62, 72], ...FRONT_LEGS, d: 1.3, hold: 0.4 },
  ],
}

const pronePose: Pose = { p: [0, 6.5], t: 0, h: 0, a1: [-5, -5], l1: [180, 180], f1: 185 }
const yraise: FigureSpec = {
  muscles: [M.upperBack, M.rearDelt],
  poses: [
    { ...pronePose, d: 1.0, hold: 0.3 },
    { ...pronePose, h: 4, a1: [12, 12], d: 0.8, hold: 0.6 },
  ],
}
const proneext: FigureSpec = {
  muscles: [M.upperBack, M.rearDelt],
  poses: [
    { ...pronePose, a1: [184, 182], d: 1.0, hold: 0.3 },
    { ...pronePose, a1: [160, 166], d: 0.8, hold: 0.6 },
  ],
}
const traise: FigureSpec = {
  view: 'front',
  lens: { neck: 3 },
  muscles: [M.delts],
  poses: [
    { p: [0, 7], t: 90, h: -90, a1: [186, 181], a2: [-6, -1], l1: [-90, -90], sc: { torso: 0.12, th1: 0.05, sh1: 0.05, th2: 0.05, sh2: 0.05 }, d: 1.0, hold: 0.3 },
    { p: [0, 7], t: 90, h: -90, a1: [165, 168], a2: [15, 12], l1: [-90, -90], sc: { torso: 0.12, th1: 0.05, sh1: 0.05, th2: 0.05, sh2: 0.05 }, d: 0.8, hold: 0.6 },
  ],
}

const foamroll: FigureSpec = {
  props: [{ k: 'ring', at: [-10.5, 7.5], r: 7.5, w: 2.4 }],
  muscles: [{ seg: 'torso', from: 0.5, to: 0.85, side: -1, w: 5 }],
  poses: [
    { p: [0, 10], t: 136.4, sb: 25, a1: TA('head', [0, -4], -1), l1: T(24, 3, 1), d: 1.4, hold: 0.3 },
    { p: [0, 10], t: 136.4, sb: 55, a1: TA('head', [0, -4], -1), l1: T(24, 3, 1), d: 1.6, hold: 0.8 },
  ],
}

// 오픈북: 머리 쪽에서 몸통 방향으로 본 모습 (옆으로 누운 사람, 위쪽 팔이 시계바늘처럼 넘어감)
const openbookBase: Pose = { p: [0, 16.5], t: 0, a1: [-28, -28], a2: [-4, -4] }
const openbook: FigureSpec = {
  view: 'top',
  props: [{ k: 'pad', a: [-46, 1.5], b: [46, 1.5], w: 3 }],
  muscles: [],
  poses: [
    { ...openbookBase, label: '옆으로 누워 양손 모으기', d: 0.9, hold: 0.5 },
    { ...openbookBase, a1: [60, 60], label: '위쪽 팔을 천천히 열기', d: 1.0, hold: 0 },
    { ...openbookBase, a1: [120, 120], label: '위쪽 팔을 천천히 열기', d: 0.8, hold: 0 },
    { ...openbookBase, a1: [192, 192], label: '반대편 바닥 쪽까지, 눈은 손을 따라', d: 1.0, hold: 1.0 },
    { ...openbookBase, a1: [90, 90], label: '다시 모으기', d: 1.1, hold: 0 },
  ],
}

const hipflexor: FigureSpec = {
  muscles: [only({ seg: 'th', from: 0, to: 0.5, side: 1, w: 4.6 }, 2)],
  poses: [
    { p: [0, 26], t: 90, a1: [-95, -85], l1: T(22, 3, 1), l2: T(-27, 5, 1), f2: 190, d: 1.2, hold: 0.3 },
    { p: [5, 25.5], t: 93, a1: [-97, -87], l1: T(22, 3, 1), l2: T(-27, 5, 1), f2: 190, d: 1.4, hold: 1.4 },
  ],
}

const chintuck: FigureSpec = {
  props: [pad([-12, 21], [6, 21]), post([-3, 18], [-3, 0])],
  muscles: [],
  poses: [
    { p: [0, 27], t: 90, h: 74, a1: [-80, -20], l1: T(24, 3, 1), d: 0.9, hold: 0.3, label: '머리 앞으로' },
    { p: [0, 27], t: 90, h: 98, a1: [-80, -20], l1: T(24, 3, 1), d: 0.9, hold: 1.0, label: '턱 뒤로 당기기' },
  ],
}

const catcow: FigureSpec = {
  muscles: [M.core],
  poses: [
    { p: [-14, 27.5], t: 27, sb: -30, h: -40, a1: T(14.5, 1.5, -1), l1: [-90, 180], f1: 185, label: '고양이 (등 둥글게)', d: 1.3, hold: 0.6 },
    { p: [-14, 27.5], t: -3, sb: 30, h: 42, a1: T(14.5, 1.5, -1), l1: [-90, 180], f1: 185, label: '소 (등 내리고 고개 들기)', d: 1.3, hold: 0.6 },
  ],
}

const wristrock: FigureSpec = {
  muscles: [M.forearm],
  poses: [
    { p: [-14, 27.5], t: 12, h: 8, a1: T(14.5, 1.5, -1), l1: [-90, 180], f1: 185, d: 0.9, hold: 0.2 },
    { p: [-7, 27.5], t: 12, h: 8, a1: T(14.5, 1.5, -1), l1: [-72, 180], f1: 185, d: 0.9, hold: 0.4 },
  ],
}

// ───────── 워밍업 ─────────
const armcircle: FigureSpec = {
  muscles: [M.delts],
  poses: [
    { p: [0, 48], t: 90, a1: [-90, -90], ...STAND_LEGS, d: 0.01, hold: 0 },
    { p: [0, 48], t: 90, a1: [0, 0], ...STAND_LEGS, d: 0.45, hold: 0 },
    { p: [0, 48], t: 90, a1: [90, 90], ...STAND_LEGS, d: 0.45, hold: 0 },
    { p: [0, 48], t: 90, a1: [180, 180], ...STAND_LEGS, d: 0.45, hold: 0 },
    { p: [0, 48], t: 90, a1: [270, 270], ...STAND_LEGS, d: 0.45, hold: 0 },
  ],
}

const legswing: FigureSpec = {
  muscles: [only(M.hams, 1), only(M.hipFlex, 1)],
  poses: [
    { p: [0, 48], t: 92, a1: [-100, -95], l1: [-35, -40], l2: [-90, -90], d: 0.55, hold: 0.05 },
    { p: [0, 48], t: 86, a1: [-80, -85], l1: [-128, -135], l2: [-90, -90], d: 0.55, hold: 0.05 },
  ],
}

const wgs: FigureSpec = {
  muscles: [only(M.hipFlex, 2), M.upperBack],
  poses: [
    { p: [4, 22], t: 40, h: 30, a1: [-70, -110], a2: T(23, 1.5, -1), l1: T(26, 3, 1), l2: T(-24, 5, 1), f2: -55, label: '팔꿈치를 발 안쪽으로', d: 1.2, hold: 0.6 },
    { p: [4, 22], t: 52, h: 75, a1: [86, 88], a2: T(23, 1.5, -1), l1: T(26, 3, 1), l2: T(-24, 5, 1), f2: -55, label: '팔을 하늘로', d: 1.2, hold: 0.8 },
  ],
}

const kneewall: FigureSpec = {
  props: [{ k: 'wall', x: 35, top: 72 }],
  muscles: [only(M.calves, 1)],
  poses: [
    { p: [-2.5, 26], t: 90, a1: T(33, 46, -1), l1: T(20, 3, 1), l2: T(-26, 5, 1), f2: 190, d: 1.0, hold: 0.3 },
    { p: [8, 26], t: 88, a1: T(33, 46, -1), l1: T(20, 3, 1), l2: T(-26, 5, 1), f2: 190, d: 1.0, hold: 0.6 },
  ],
}

const sidelunge: FigureSpec = {
  view: 'front',
  muscles: [only({ seg: 'th', from: 0.12, to: 0.86, side: -1, w: 4.4 }, 2), only(M.quads, 1)],
  poses: [
    { p: [-2, 42], t: 90, a1: [-100, -95], a2: [-80, -85], l1: T(-30, 3, -1), l2: T(26, 3, 1), d: 1.1, hold: 0.25 },
    { p: [-17, 28], t: 84, a1: [-110, -60], a2: [-70, -120], l1: [-145, -87], l2: T(26, 3, 1), sc: { th1: 0.45, sh1: 0.87 }, d: 1.2, hold: 0.5 },
  ],
}

const goblet: FigureSpec = {
  props: [{ k: 'db', at: ['handMid', [0, 0]], angle: 90, r: 4.2 }],
  muscles: [M.quads, M.glutes],
  poses: [
    { p: [0, 47.6], t: 88, a1: TA('chest', [3, -4], -1), l1: T(0, 3, 1), d: 1.0, hold: 0.3 },
    { p: [-11.8, 19], t: 68, a1: TA('chest', [3, -4], -1), l1: T(0, 3, 1), d: 1.4, hold: 1.6 },
  ],
}

const bikeCenter: Vec = [8, 16]
const bike: FigureSpec = {
  props: [
    pad([-18, 2], [32, 2], 3),
    post([-5, 2], [8, 16]),
    post([8, 16], [-4, 42]),
    post([8, 16], [26, 54]),
    pad([-9, 43.5], [1, 43.5], 3.5),
    pad([22, 57], [30, 57], 3),
    { k: 'ring', at: bikeCenter, r: 3, w: 2 },
    { k: 'line', a: bikeCenter, b: 'foot1', s: 'post', z: 'front' },
  ],
  muscles: [M.quads],
  poses: Array.from({ length: 8 }, (_, i) => {
    const a = 90 - i * 45
    const r = (deg: number): Vec => [bikeCenter[0] + 8 * Math.cos((deg * Math.PI) / 180), bikeCenter[1] + 8 * Math.sin((deg * Math.PI) / 180)]
    const f1 = r(a)
    const f2 = r(a + 180)
    return { p: [-4, 47] as Vec, t: 68, a1: T(26, 58, -1), l1: T(f1[0], f1[1], 1), l2: T(f2[0], f2[1], 1), f1: -10, f2: -10, d: 0.13, hold: 0 }
  }),
}

// 달리기: 4단계 (착지 → 지지 → 밀기 → 회수)
const RUN = {
  land: [-64, -97] as Limb,
  stance: [-86, -102] as Limb,
  push: [-112, -138] as Limb,
  swing: [-78, -168] as Limb,
  armBack: [-125, -40] as Limb,
  armFwd: [-55, 32] as Limb,
  armMid: [-92, -8] as Limb,
}
const runPose = (l1: Limb, l2: Limb, a1: Limb, a2: Limb, y: number): Pose => ({ p: [0, y], t: 84, h: 86, a1, a2, l1, l2, d: 0.26, hold: 0 })
const run: FigureSpec = {
  muscles: [],
  poses: [
    runPose(RUN.land, RUN.push, RUN.armBack, RUN.armFwd, 46),
    runPose(RUN.stance, RUN.swing, RUN.armMid, RUN.armMid, 47),
    runPose(RUN.push, RUN.land, RUN.armFwd, RUN.armBack, 46),
    runPose(RUN.swing, RUN.stance, RUN.armMid, RUN.armMid, 47),
  ],
}

export const FIGURES: Record<string, FigureSpec> = {
  pullup, wpullup, archer, deadhang, scappull, chestrow, tbar, seatedrow, onearmrow, facepull, pullapart, reardelt,
  benchpress, inclinedb, inclinemachine, pushup, pushupplus, ppp, dip, wdip, ohp, cablefly, lateral, shrug,
  bbcurl, hammer, inclinecurl, pushdown, ohext, wristcurl, revwristcurl, prosup,
  backsquat, frontsquat, legpress, rdl, deadlift, bss, lunge, legcurl, legext, calf, hipthrust, nordic,
  hlr, abwheel, ccrunch, deadbug, hollow, sideplank, copenhagen, suitcase, pallof, lsit, birddog,
  handstand, planche, frontlever, flfull, flneg,
  sideer, bandER, wallslide, yraise, proneext, traise, foamroll, openbook, hipflexor, chintuck, catcow, wristrock,
  armcircle, legswing, wgs, kneewall, sidelunge, goblet, bike, run,
}
