import type { SkillsDoc } from '../lib/types'

export const SEED_SKILLS: SkillsDoc = {
  id: 'skills',
  updatedAt: 0,
  principles: [
    '배우는 순서: 프론트레버·핸드스탠드 (지금 주력) → 한 팔 풀업 (지금은 아처) → 플란체 (지금은 린, 가장 오래 걸림)',
    '다음 단계로 넘어가도 이전 단계는 워밍업·볼륨용으로 1–2세트 남기기',
    '좌우가 있는 기술은 약한 쪽 기준으로 넘어가기',
    '팔꿈치(안쪽·앞쪽), 손목, 왼쪽 어깨가 아프면 한 단계 내려가기',
    '단계 기준은 실무자 기준이에요 (동료심사 근거는 거의 없음)',
  ],
  current: {
    frontlever: 'fl-advtuck',
    handstand: 'hs-1',
    oap: 'oap-1',
    planche: 'pl-1',
    lsit: 'ls-1',
  },
  skills: [
    {
      key: 'frontlever',
      name: '프론트레버',
      schedule: '주 3회: 월 근력형 (5–10초 버티는 레벨에서 3–6초 × 6) · 수 가볍게 (볼륨 레벨 5초 × 4, 힘의 70%) · 금 볼륨형 (20–30초 버티는 레벨에서 10–15초 × 6)',
      cleanRule: '깨끗한 기준: 엉덩이가 어깨 높이, 팔꿈치 완전히 펴짐. 옆에서 영상으로 판정',
      tips: [
        '근력 레벨 = 최대 5–10초 버티는 가장 어려운 단계, 볼륨 레벨 = 최대 20–30초 버티는 단계',
        '레벨 사이 간격이 크면 다음 레벨을 밴드 보조로 5–10초, 2–4주마다 밴드를 약하게',
        '네거티브 블록 (금): 5주차 이후 3주씩, 풀 레이 네거티브 4–6초 × 2–4회 × 3묶음. 블록 사이 3–4주 이상',
        '풀 자세 1초 노출은 월요일 신선할 때 2–3회만',
      ],
      estimate: '토크 모델 계산 (실측 아님): 스트래들·하프 레이 3–6초 → 풀 3–5초까지 약 3–6개월 / 원레그 3–6초 → 약 4–8개월 / 어드밴스드 턱 10초 이상 → 약 6–13개월',
      stages: [
        { id: 'fl-advtuck', name: '어드밴스드 턱', how: '등 평평, 무릎 90°', criteria: '15–20초씩 여러 세트 + 다음 단계 3–5초', unit: 'sec', target: 15, targetSets: 3 },
        { id: 'fl-oneleg', name: '원레그', how: '한 다리 펴고 다른 다리는 어드밴스드 턱', criteria: '좌우 각각 15–20초씩 여러 세트 + 다음 단계 3–5초', unit: 'sec', perSide: true, target: 15, targetSets: 3 },
        { id: 'fl-straddle', name: '스트래들', how: '다리를 벌리고 편 채', criteria: '15–20초씩 여러 세트 + 다음 단계 3–5초', unit: 'sec', target: 15, targetSets: 3 },
        { id: 'fl-halflay', name: '하프 레이', how: '무릎만 90°로 굽힘', criteria: '15–20초씩 여러 세트 + 풀 3–5초', unit: 'sec', target: 15, targetSets: 3 },
        { id: 'fl-full', name: '풀 프론트레버', how: '몸 전체 일직선 수평', criteria: '3–5초 → 10초 → 15초 이상', unit: 'sec', target: 15 },
      ],
    },
    {
      key: 'handstand',
      name: '핸드스탠드',
      schedule: '주 6회 저녁 집: 월·수·금 10분 (메인), 화·목·토 5분 (짧게)',
      cleanRule: '배가 벽 쪽으로 서기 (등을 대는 방식보다 몸 일직선 익히기 좋음)',
      tips: [
        '매번 손목 풀기 1–2분 먼저 (원 돌리기, 손바닥·손등 짚고 체중 싣기)',
        '실패할 때까지 버티지 않기. 자세가 무너지기 전에 내려오기',
        '짧은 날(화·목·토)엔 익숙한 단계만 반복',
        '손목·왼쪽 어깨가 아프면 그날은 쉬기',
      ],
      stages: [
        { id: 'hs-1', name: '벽 걷기 올라가기', how: '배가 벽 쪽, 손을 벽에 점점 가깝게', criteria: '손이 벽에서 30cm 이내까지 편하게', unit: 'reps', target: 5 },
        { id: 'hs-2', name: '벽 보고 핸드스탠드', how: '배·가슴이 벽 쪽, 몸 일직선', criteria: '60초 안정적으로', unit: 'sec', target: 60 },
        { id: 'hs-3', name: '벽에서 발 떼기', how: '발끝·뒤꿈치로 벽을 살짝 밀며 균형', criteria: '발 뗀 채 5초 이상 반복', unit: 'sec', target: 5, targetSets: 3 },
        { id: 'hs-4', name: '킥업 → 프리 10초', how: '빈 공간, 옆으로 굴러 내려오는 법 먼저', criteria: '프리 10초', unit: 'sec', target: 10 },
        { id: 'hs-5', name: '프리 핸드스탠드', how: '벽 없이', criteria: '30초 → 60초', unit: 'sec', target: 60 },
      ],
    },
    {
      key: 'oap',
      name: '한 팔 풀업',
      schedule: '주 2회: 수 3×3–5/쪽 · 금 2×3/쪽 (공원) + 월요일 중량 풀업이 근력 기반. 4주 뒤 팔꿈치가 괜찮으면 주 3회 검토',
      tips: [
        '참고 지표: 중량 풀업 +체중의 40–50% (약 +30–35kg)',
        '3단계(한 팔 네거티브)부터 팔꿈치·이두 힘줄 부담이 크게 늘어요. 이 단계부터는 무거운 날을 주 1회로, 아프면 한 단계 아래로',
      ],
      stages: [
        { id: 'oap-1', name: '아처 풀업', how: '보조 팔은 거의 편 채 살짝만, 턱이 바 위로, 2–3초에 걸쳐 내려오기', criteria: '3×5/쪽 깨끗하게', unit: 'reps', perSide: true, target: 5, targetSets: 3 },
        { id: 'oap-2', name: '보조 한 팔 풀업 (수건·밴드)', how: '수건 잡는 위치를 이마 → 턱 → 가슴으로 내리며 보조 줄이기', criteria: '수건을 가슴 높이에서 잡고 3×3/쪽', unit: 'reps', perSide: true, target: 3, targetSets: 3 },
        { id: 'oap-3', name: '한 팔 네거티브', how: '양손으로 올라가 한 팔로 3–5초에 걸쳐 내려오기', criteria: '5초 × 3회/쪽', unit: 'sec', perSide: true, target: 5, targetSets: 3 },
        { id: 'oap-4', name: '한 팔 버티기', how: '위(턱이 바 위)·90°·아래에서 각각 버티기', criteria: '각 위치 3–5초', unit: 'sec', perSide: true, target: 5 },
        { id: 'oap-5', name: '한 팔 풀업', how: '반동 없이', criteria: '1회 → 2–3회', unit: 'reps', perSide: true, target: 3 },
      ],
    },
    {
      key: 'planche',
      name: '플란체',
      schedule: '주 3회 (공원): 월 3×15초 짧게 · 수 메인 3×20–30초 · 금 2×15초 (린 30초가 되면 금요일은 턱 플란체 시도) + 수요일 공원 수도 플란체 푸시업 (린 바로 다음)',
      cleanRule: '린 자세: 팔꿈치 완전히 펴기, 견갑을 앞으로 밀어냄, 골반 후방경사로 몸 일직선. 패럴렛을 쓰면 손목이 편함',
      tips: [
        '기울기를 늘리면서 시간을 채우기. 덜 기울이고 오래 버티는 건 의미가 적음',
        '수도 플란체 푸시업 3×5–8은 수요일 공원에서 린 바로 다음에 (손은 허리 옆, 어깨가 손보다 앞). 지쳐서 기울기가 줄면 횟수를 줄이기',
        '이두 힘줄(팔꿈치 안쪽·앞쪽)이 가장 흔한 문제 부위. 아프면 기울기나 시간부터 줄이기',
      ],
      stages: [
        { id: 'pl-1', name: '플란체 린', how: '어깨가 손가락 끝보다 앞, 손이 허리 옆까지 기울이기', criteria: '많이 기울인 자세로 3×20–30초', unit: 'sec', target: 20, targetSets: 3 },
        { id: 'pl-2', name: '프로그 스탠드', how: '팔 굽혀 무릎을 팔 위에, 균형 감각용', criteria: '30초', unit: 'sec', target: 30 },
        { id: 'pl-3', name: '턱 플란체', how: '팔 편 채, 무릎을 가슴으로 모으고 발 떼기', criteria: '10–15초', unit: 'sec', target: 10 },
        { id: 'pl-4', name: '어드밴스드 턱 플란체', how: '등 평평', criteria: '10–15초', unit: 'sec', target: 10 },
        { id: 'pl-5', name: '스트래들 플란체', how: '다리 벌리고 편 채', criteria: '10초', unit: 'sec', target: 10 },
        { id: 'pl-6', name: '풀 플란체', how: '몸 전체 일직선', criteria: '—', unit: 'sec' },
      ],
    },
    {
      key: 'lsit',
      name: 'L-sit',
      schedule: '주 1회 토요일 저녁 집 (고강도 코어)',
      tips: ['바닥이 어려우면 패럴렛이나 의자 두 개 사이에서', '무릎을 굽힌 턱 L-sit → 한 다리 → 양다리 순서'],
      stages: [
        { id: 'ls-1', name: '턱 L-sit', how: '무릎을 가슴 쪽으로 굽혀 들기', criteria: '4×20초', unit: 'sec', target: 20, targetSets: 4 },
        { id: 'ls-2', name: '한 다리 L-sit', how: '한 다리씩 번갈아 펴기', criteria: '4×15초', unit: 'sec', target: 15, targetSets: 4 },
        { id: 'ls-3', name: 'L-sit', how: '양다리 편 채 수평', criteria: '4×20초', unit: 'sec', target: 20, targetSets: 4 },
        { id: 'ls-4', name: 'V-sit 준비', how: '다리를 수평보다 위로', criteria: '—', unit: 'sec' },
      ],
    },
  ],
}
