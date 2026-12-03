import type { DayKey, MeasureDoc, MeasureItem, MeasureKind } from '../lib/types'

function m(id: string, cat: string, name: string, unit: string, kind: MeasureKind = 'single', how?: string, lowerIsBetter?: boolean): MeasureItem {
  return { id, cat, name, unit, kind, how, lowerIsBetter }
}

export const MEASURE_CATS = ['몸 상태', '자세', '가동범위', '좌우 비대칭', '맨몸 퍼포먼스', '맨몸 기술', '코어', '러닝', '생활'] as const

export const SEED_MEASURE: MeasureDoc = {
  id: 'measure',
  updatedAt: 0,
  items: [
    m('bw', '몸 상태', '체중 (3일 평균)', 'kg', 'single', '아침 공복, 화장실 다녀온 뒤'),
    m('waist', '몸 상태', '허리 둘레 (배꼽 높이)', 'cm'),
    m('chest', '몸 상태', '가슴 둘레', 'cm'),
    m('arm', '몸 상태', '팔 둘레 (힘 뺀 상태)', 'cm', 'bilateral'),
    m('forearm', '몸 상태', '전완 둘레 (가장 굵은 곳)', 'cm', 'bilateral'),
    m('thigh', '몸 상태', '허벅지 둘레', 'cm', 'bilateral'),
    m('bodyfat', '몸 상태', '체지방률', '%'),

    m('cva', '자세', '머리 전방 각도 (CV각, 측면 사진)', '°', 'single', '귀구슬–C7 선과 수평선 각도. 클수록 좋음'),
    m('atr', '자세', '전방굴곡 몸통 회전각 (스콜리오미터)', '°', 'atr', '파트너가 등 높이 확인, 휴대폰 앱으로 측정', true),
    m('lld', '자세', '다리 길이 차이 (책 두께)', 'cm', 'lld', '골반 꼭대기 높이 비교 → 낮은 쪽 발밑에 책', true),
    m('fukuda', '자세', '눈 감고 제자리걸음 회전 (50걸음 × 3회 평균)', '°', 'single', '돌아간 방향은 메모에', true),
    m('shoulderpain', '자세', '왼쪽 어깨 통증 (인클라인·딥스 중)', '0–10', 'pain', '통증이 시작되는 각도도 메모', true),

    m('sh-er', '가동범위', '어깨 외회전', '°', 'bilateral', '누워서 팔꿈치 90°, 휴대폰 각도 앱'),
    m('sh-ir', '가동범위', '어깨 내회전', '°', 'bilateral'),
    m('t-rot', '가동범위', '흉추 회전 (오픈북)', '°', 'bilateral'),
    m('hip-ext', '가동범위', '고관절 신전 (토마스, 허벅지가 뜬 각도)', '°', 'bilateral', '작을수록 좋음', true),
    m('ankle', '가동범위', '발목 (무릎–벽 거리)', 'cm', 'bilateral'),
    m('sh-flex', '가동범위', '어깨 굴곡 (벽에서 엄지 거리, 닿으면 0)', 'cm', 'bilateral', '작을수록 좋음', true),

    m('as-dbbench', '좌우 비대칭', '원암 덤벨 벤치 (같은 무게 최대 반복)', '회', 'bilateral', '순서를 바꿔 두 번. 먼저 한 쪽 기록'),
    m('as-dbrow', '좌우 비대칭', '원암 덤벨 로우 (같은 무게 최대 반복)', '회', 'bilateral'),
    m('as-bss', '좌우 비대칭', '불가리안 스플릿 스쿼트 (같은 무게 최대 반복)', '회', 'bilateral'),
    m('as-sideplank', '좌우 비대칭', '사이드 플랭크', '초', 'bilateral'),
    m('as-pallof', '좌우 비대칭', '팔로프 프레스 (같은 무게 버티기)', '초', 'bilateral'),

    m('pullup', '맨몸 퍼포먼스', '맨몸 풀업 최대', '회'),
    m('dip', '맨몸 퍼포먼스', '맨몸 딥스 최대', '회'),
    m('pushup', '맨몸 퍼포먼스', '푸시업 최대', '회'),
    m('deadhang', '맨몸 퍼포먼스', '데드행 최대', '초'),

    m('fl-advtuck', '맨몸 기술', '프론트레버 어드밴스드 턱', '초', 'single', '3초를 못 넘기면 그 위 단계 생략'),
    m('fl-oneleg', '맨몸 기술', '프론트레버 원레그', '초', 'bilateral'),
    m('fl-straddle', '맨몸 기술', '프론트레버 스트래들', '초'),
    m('fl-halflay', '맨몸 기술', '프론트레버 하프 레이', '초'),
    m('fl-full', '맨몸 기술', '프론트레버 풀', '초'),
    m('hs-wall', '맨몸 기술', '벽 핸드스탠드 (배가 벽 쪽)', '초'),
    m('archer', '맨몸 기술', '아처 풀업', '회', 'bilateral'),
    m('plean', '맨몸 기술', '플란체 린', '초', 'single', '기울기 사진도 같이'),
    m('lsit', '맨몸 기술', 'L-sit', '초'),

    m('mc-flex', '코어', '굴곡근 지구력 (McGill)', '초'),
    m('mc-ext', '코어', '신전근 지구력 (비에링-소렌센)', '초'),
    m('mc-side', '코어', '사이드 브리지', '초', 'bilateral'),
    m('plank', '코어', '프론 플랭크', '초'),

    m('run30', '러닝', '30분 이지런 거리', 'km'),
    m('run30hr', '러닝', '30분 이지런 마지막 10분 평균 심박', 'bpm', 'single', undefined, true),
    m('run5k', '러닝', '5km 기록 (4주차부터)', '분', 'single', undefined, true),

    m('sleep', '생활', '평균 수면 (1–2주)', '시간'),
    m('rhr', '생활', '아침 안정시 심박', 'bpm', 'single', undefined, true),
  ],
  schedule: [
    { day: 'mon', text: '아침: 몸 상태·사진·자세·가동범위 / 헬스장: 벤치·중량 풀업 3–5RM, 원암 덤벨 벤치 좌우' },
    { day: 'tue', text: '스쿼트 3–5RM, 불가리안 스플릿 스쿼트 좌우' },
    { day: 'wed', text: '맨몸 퍼포먼스 (풀업·딥스·푸시업·데드행) → 기술 (프론트레버·아처·L-sit·플란체 린)' },
    { day: 'thu', text: '휴식 + 집: McGill 코어, 사이드 플랭크, 제자리걸음, 벽 핸드스탠드' },
    { day: 'fri', text: '데드리프트·OHP 3–5RM, 원암 로우 좌우, 팔로프 좌우' },
    { day: 'sat', text: '30분 이지런 + 좌우 비대칭 2차 측정 (순서 바꿔서)' },
    { day: 'sun', text: '휴식' },
  ],
  cycles: [
    { what: '체중', when: '매주 (3일 평균)' },
    { what: '둘레, 맨몸 최대 개수, 기술', when: '디로드 주마다 (6주)' },
    { what: '자세 사진, 가동범위, 코어', when: '8–12주마다' },
    { what: '추정 1RM', when: '디로드 주 또는 12주마다' },
    { what: '5km 기록', when: '4주차, 이후 디로드 주마다' },
  ],
}


const DAY_BY_ID: Record<string, DayKey> = {
  'as-dbbench': 'mon',
  'as-bss': 'tue',
  'as-sideplank': 'thu',
  'as-dbrow': 'fri',
  'as-pallof': 'fri',
  'hs-wall': 'thu',
  fukuda: 'thu',
  run30: 'sat',
  run30hr: 'sat',
}
const DAY_BY_CAT: Record<string, DayKey> = {
  '몸 상태': 'mon',
  자세: 'mon',
  가동범위: 'mon',
  '맨몸 퍼포먼스': 'wed',
  '맨몸 기술': 'wed',
  코어: 'thu',
  러닝: 'sat',
}

/** 측정 주에 이 항목을 재는 요일 (생활 항목처럼 평균이면 undefined) */
export function measureDayOf(item: MeasureItem): DayKey | undefined {
  if (item.id === 'run5k') return undefined
  return DAY_BY_ID[item.id] ?? DAY_BY_CAT[item.cat]
}
