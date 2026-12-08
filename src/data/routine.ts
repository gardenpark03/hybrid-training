import type { PlanBlock, PlanExercise, RoutineDoc, TrackType } from '../lib/types'

type Extra = Partial<Omit<PlanExercise, 'id' | 'name' | 'prescription' | 'track'>>

function ex(id: string, name: string, prescription: string, track: TrackType, extra: Extra = {}): PlanExercise {
  return { id, name, prescription, track, ...extra }
}
function warm(id: string, text: string): PlanExercise {
  return { id, name: '워밍업', prescription: text, track: 'check', isWarmup: true }
}
function chk(id: string, name: string, prescription: string, extra: Extra = {}): PlanExercise {
  return { id, name, prescription, track: 'check', ...extra }
}
function block(b: PlanBlock): PlanBlock {
  return b
}

const HS_MAIN = '10분 (메인) — 지금 단계 + 다음 단계 시도'
const HS_SHORT = '5분 (짧게) — 익숙한 단계만 편하게, 새 단계 도전 X'

export const SEED_ROUTINE: RoutineDoc = {
  id: 'routine',
  updatedAt: 0,
  notes: [
    '세션 순서: 1. 기술 (공원·집) → 2. 중량·기본 맨몸 → 3. 웨이트 (헬스장). 가장 중요한 것을 가장 신선할 때 (Simão 2012)',
    '러닝 주 2회: 월 품질 러닝, 목 이지런 (근력 운동이 없는 날). 헬스장 트레드밀로 해도 돼요',
    '우선순위: 맨몸 기술과 중량 풀업·딥스가 먼저, 헬스장 웨이트는 그걸 받쳐주는 만큼. 상체는 맨몸, 하체는 바벨',
    '공원 안에서도 그날 가장 중요한 기술부터 (월 프론트레버, 수 플란체, 금 프론트레버). 밀기와 당기기는 번갈아 (수: 플란체 린 → 수도 플란체 푸시업 → 아처 → 프론트레버). 공원 → 헬스장 사이는 20분 이상 쉬기 (이동 시간이면 충분)',
    '맨몸 기술은 헬스장에서 하지 않아요. 공원(철봉) 또는 집에서 먼저 하고 헬스장으로 이동',
    '고강도 복근·코어는 기술이 없는 화·토에만. 기술 날 전후로 코어를 지치게 하지 않기',
    '핸드스탠드는 저녁 집 루틴의 맨 앞 (월·수·금 10분, 화·목·토 5분). 손목·왼쪽 어깨가 아프면 그날은 쉼',
  ],
  days: [
    {
      key: 'mon',
      title: '품질 러닝 + 프론트레버 근력형 + 중량 풀업·벤치',
      summary: '오전 품질 러닝 · 공원 프론트레버 근력형·플란체 린 · 중량 풀업 · 벤치',
      blocks: [
        block({
          id: 'mon-run', kind: 'run', title: '품질 러닝', time: '오전',
          note: '1–4주차: 이지런 30–40분 / 5주차부터 격주로 역치 5분 × 3–5 (사이 1분 조깅) ↔ 인터벌 4분 × 4 (최대심박 90–95%, 사이 3분 조깅). 뛰기 30–60분 전 바나나 1개',
          exercises: [
            warm('mon-run-w', '조깅 10–15분 → 드릴 → 스트라이드 15–20초 × 4'),
            chk('mon-run-main', '본 러닝', '이번 주 단계에 맞게 (이지런 / 역치 / 인터벌)'),
          ],
        }),
        block({
          id: 'mon-skill', kind: 'skill', title: '공원 – 프론트레버 근력형 + 플란체 린', where: '공원', time: '18:00',
          exercises: [
            warm('mon-skill-w', '팔 돌리기 → 견갑 풀업 1×8 → 매달리기 20초 → 쉬운 턱 프론트레버 2×5초'),
            ex('mon-fl-expo', '풀 프론트레버 노출', '1초 × 2–3회', 'time', { rest: '3분', sets: 3 }),
            ex('mon-fl-str', '프론트레버 근력 홀드', '5–10초 버티는 레벨에서 3–6초 × 6 (1–4주차는 4)', 'time', { rest: '2–3분', sets: 6, skill: 'frontlever' }),
            ex('mon-plean', '플란체 린 (짧게)', '3×15초 (1–2주차는 2×10–15초)', 'time', { rest: '90초', sets: 3, skill: 'planche', note: '손목 풀기 1분 먼저' }),
          ],
        }),
        block({
          id: 'mon-gym', kind: 'gym', title: '헬스장 – 중량 풀업 + 벤치', where: '헬스장', time: '19:00',
          exercises: [
            warm('mon-gym-w', '자전거 3분 → 밴드 외회전 1×12/팔 (가볍게) → 밴드 풀어파트 1×15 → 월 슬라이드 1×8 → 램프 세트'),
            ex('mon-wpu', '중량 풀업', '4×4–6, RIR 1–2', 'weighted', { rest: '2–3분', sets: 4, lift: 'wpu' }),
            ex('mon-bench', '바벨 벤치프레스', '3×5–6, RIR 1–2', 'weight', { rest: '2–3분', sets: 3, lift: 'bench' }),
            ex('mon-lat', '덤벨 사이드 레터럴 (어깨 높이까지)', '3×12–20', 'weight', { rest: '60–90초', sets: 3, group: 'A' }),
            ex('mon-rdelt', '리어 델트 플라이', '2×15–20', 'weight', { rest: '60–90초', sets: 2, group: 'A' }),
            ex('mon-inccurl', '인클라인 덤벨 컬', '3×10–12', 'weight', { rest: '60–90초', sets: 3 }),
          ],
        }),
        block({
          id: 'mon-home', kind: 'home', title: '저녁 집', where: '집', time: '귀가 후',
          exercises: [
            ex('mon-hs', '핸드스탠드', HS_MAIN, 'time', { sets: 3, skill: 'handstand' }),
            chk('mon-facepull', '밴드 페이스풀', '2×15'),
            chk('mon-sler', '옆으로 누워 외회전 (약한 쪽 먼저)', '2×12–15/팔'),
            chk('mon-deadbug', '데드버그', '2×8/쪽'),
          ],
        }),
      ],
    },
    {
      key: 'tue',
      title: '하체 A + 고강도 복근',
      summary: '스쿼트 · RDL · 불가리안 · 행잉 레그레이즈 · 앱휠',
      blocks: [
        block({
          id: 'tue-gym', kind: 'gym', title: '헬스장 – 하체 A + 고강도 복근', where: '헬스장', time: '19:00',
          exercises: [
            warm('tue-gym-w', '자전거 5분 → 레그 스윙 → 월드 그레이티스트 1×5/쪽 → 무릎–벽 발목 1×10/쪽 → 사이드 런지 1×6–8/쪽 → 고블릿 스쿼트 홀드 2×30초 → 램프 세트'),
            ex('tue-squat', '백스쿼트', '4×6–8, RIR 1–2', 'weight', { rest: '2–3분', sets: 4, lift: 'squat' }),
            ex('tue-rdl', 'RDL', '3×8–10, RIR 2', 'weight', { rest: '2–3분', sets: 3 }),
            ex('tue-bss', '불가리안 스플릿 스쿼트 (약한 쪽 먼저)', '3×8–10/다리', 'weight', { rest: '90초', sets: 3, perSide: true }),
            ex('tue-lcurl', '레그 컬', '3×10–15', 'weight', { rest: '60–90초', sets: 3 }),
            ex('tue-lext', '레그 익스텐션', '2×12–15', 'weight', { rest: '60–90초', sets: 2 }),
            ex('tue-calf', '카프 레이즈', '4×10–15', 'weight', { rest: '60초', sets: 4 }),
            ex('tue-hlr', '행잉 레그레이즈', '3×8–12', 'bodyweight', { rest: '90초', sets: 3 }),
            ex('tue-abwheel', '앱휠 롤아웃', '3×6–10', 'bodyweight', { rest: '90초', sets: 3 }),
            chk('tue-stretch', '스트레칭', '하프 닐링 고관절 굴곡근 30초×2/쪽', { isWarmup: true }),
          ],
        }),
        block({
          id: 'tue-home', kind: 'home', title: '저녁 집', where: '집', time: '귀가 후',
          exercises: [
            ex('tue-hs', '핸드스탠드', HS_SHORT, 'time', { sets: 2, skill: 'handstand' }),
            ex('tue-hollow', '할로우 바디', '3×20–30초', 'time', { sets: 3, note: '플란체 몸통 자세 연습: 허리를 바닥에 붙이고 꼬리뼈 말기. 허리가 뜨면 무릎을 굽혀 난이도 낮추기' }),
            chk('tue-chintuck', '턱 당기기', '3×10회 × 10초'),
            chk('tue-yraise', '엎드려 Y 레이즈', '2×10'),
          ],
        }),
      ],
    },
    {
      key: 'wed',
      title: '플란체 메인 + 아처 풀업 + 중량 딥스',
      summary: '공원 플란체 린·수도 플란체 푸시업·아처 풀업·프론트레버 가볍게 · 중량 딥스 · 원암 로우 · 어깨·삼두',
      blocks: [
        block({
          id: 'wed-skill', kind: 'skill', title: '공원 – 플란체 (린·수도 플란체 푸시업) + 아처 풀업 + 프론트레버 가볍게', where: '공원', time: '18:00',
          exercises: [
            warm('wed-skill-w', '팔 돌리기 → 손목 풀기 → 견갑 풀업 1×8 → 매달리기 20초'),
            ex('wed-plean', '플란체 린 (메인)', '3×20–30초, 기울기를 늘려가기 (1–2주차는 2×15–20초)', 'time', { rest: '90초–2분', sets: 3, skill: 'planche' }),
            ex('wed-ppp', '수도 플란체 푸시업', '3×5–8', 'bodyweight', { rest: '2분', sets: 3, note: '손은 허리 옆, 어깨가 손보다 앞. 팔꿈치 안쪽이 아프면 기울기부터 줄이기' }),
            ex('wed-archer', '아처 풀업 (약한 쪽 먼저)', '3×3–5/쪽 (1–4주차는 2×3/쪽)', 'bodyweight', { rest: '2–3분', sets: 3, perSide: true, skill: 'oap' }),
            ex('wed-fl-light', '프론트레버 가볍게', '볼륨 레벨에서 5초 × 4, 힘의 70% (1–2주차는 5초 × 3)', 'time', { rest: '90초', sets: 4, note: '자세 다듬기용. 지치게 하지 않기' }),
          ],
        }),
        block({
          id: 'wed-gym', kind: 'gym', title: '헬스장 – 중량 딥스 + 로우 + 어깨·삼두', where: '헬스장', time: '19:00',
          exercises: [
            warm('wed-gym-w', '자전거 3분 → 옆으로 누워 외회전 1×12/팔 (가볍게) → 밴드 풀어파트 1×15 → 램프 세트'),
            ex('wed-wdip', '중량 딥스', '4×6–8, RIR 1–2', 'weighted', { rest: '2–3분', sets: 4, lift: 'wdip', note: '1–2주차는 맨몸으로 얕게 시작, 통증 없으면 깊이·중량 추가' }),
            ex('wed-1arow', '원암 덤벨 로우 (약한 쪽 먼저)', '2×10–12/팔', 'weight', { rest: '90초', sets: 2, perSide: true }),
            ex('wed-lat', '덤벨 사이드 레터럴', '3×15–20', 'weight', { rest: '60–90초', sets: 3, group: 'A' }),
            ex('wed-rdelt', '리어 델트 플라이', '2×15–20', 'weight', { rest: '60–90초', sets: 2, group: 'A' }),
            ex('wed-ohext', '케이블 오버헤드 트라이셉스 익스텐션', '2×10–15', 'weight', { rest: '60–90초', sets: 2 }),
          ],
        }),
        block({
          id: 'wed-home', kind: 'home', title: '저녁 집', where: '집', time: '귀가 후',
          exercises: [
            ex('wed-hs', '핸드스탠드', HS_MAIN, 'time', { sets: 3, skill: 'handstand' }),
            chk('wed-pt', '엎드려 팔 옆으로 들기 (엄지 위)', '2×12'),
            chk('wed-pe', '엎드려 팔 뒤로 들기', '2×12'),
            chk('wed-pup', '푸시업 플러스', '2×10'),
            chk('wed-foam', '폼롤러 흉추 신전', '1–2분'),
            chk('wed-pallof', '밴드 팔로프 (양방향)', '2×10/쪽'),
            ex('wed-wcurl', '리스트 컬', '3×12–20', 'weight', { sets: 3 }),
            ex('wed-rwcurl', '리버스 리스트 컬', '3×15–20', 'weight', { sets: 3 }),
            chk('wed-prosup', '회내·회외 (프로네이션·수피네이션)', '2×12/쪽'),
          ],
        }),
      ],
    },
    {
      key: 'thu',
      title: '이지런 + 좌우 균형 코어',
      summary: '오전 이지런 · 저녁 집 교정·좌우 균형 코어 (25분)',
      blocks: [
        block({
          id: 'thu-run', kind: 'run', title: '이지런', time: '오전',
          note: '30–40분, 심박 150 이하, 대화 가능한 속도. 헬스장 트레드밀도 OK (경사 1%). 근력 운동은 없는 날이라 가볍게. 러닝 후 아침에 탄수화물 추가',
          exercises: [chk('thu-run-main', '이지런', '30–40분')],
        }),
        block({
          id: 'thu-home', kind: 'home', title: '저녁 집 (조금 길게, 25분)', where: '집', time: '저녁',
          exercises: [
            ex('thu-hs', '핸드스탠드', HS_SHORT, 'time', { sets: 2, skill: 'handstand' }),
            chk('thu-wallslide', '월 슬라이드', '2×10'),
            chk('thu-ber', '밴드 외회전 (약한 쪽 먼저)', '2×12/팔'),
            chk('thu-openbook', '오픈북', '2×8/쪽'),
            chk('thu-chintuck', '턱 당기기', '3×10회 × 10초'),
            ex('thu-sideplank', '사이드 플랭크 (약한 쪽 먼저)', '3×30–45초/쪽', 'time', { sets: 3, perSide: true }),
            ex('thu-copen', '코펜하겐 플랭크 (약한 쪽 먼저)', '2×20–30초/쪽', 'time', { sets: 2, perSide: true }),
            chk('thu-suitcase', '덤벨 수트케이스 캐리 (약한 쪽 먼저)', '3×30m/쪽'),
          ],
        }),
      ],
    },
    {
      key: 'fri',
      title: '프론트레버 볼륨형 + 맨몸 퍼포먼스',
      summary: '공원 프론트레버 볼륨형·아처·플란체 린 · 맨몸 풀업·딥스 최대 · 어깨·팔',
      blocks: [
        block({
          id: 'fri-skill', kind: 'skill', title: '공원 – 프론트레버 볼륨형 + 아처 + 플란체 린', where: '공원', time: '18:00',
          note: '네거티브 블록은 5주차 이후 3주씩 (블록 사이 3–4주 이상). 블록 기간엔 볼륨 홀드 대신 네거티브',
          exercises: [
            warm('fri-skill-w', '견갑 풀업 1×8 → 매달리기 20초 → 쉬운 턱 프론트레버 2×5초'),
            ex('fri-fl-vol', '프론트레버 볼륨 홀드', '20–30초 버티는 레벨에서 10–15초 × 6 (1–4주차는 4)', 'time', { rest: '2분', sets: 6, skill: 'frontlever' }),
            ex('fri-fl-neg', '(네거티브 블록) 풀 레이 네거티브', '4–6초 × 2–4회 × 3묶음', 'time', { rest: '묶음 사이 3–5분', sets: 3, optional: true }),
            ex('fri-archer', '아처 풀업 (약한 쪽 먼저)', '2×3/쪽 (1–2주차는 1×3/쪽)', 'bodyweight', { rest: '2–3분', sets: 2, perSide: true, skill: 'oap' }),
            ex('fri-plean', '플란체 린', '2×15초 (1–2주차는 1×15초). 린 30초가 되면 이 자리는 턱 플란체 시도로', 'time', { rest: '90초', sets: 2, skill: 'planche', note: '손목 풀기 1분 먼저' }),
          ],
        }),
        block({
          id: 'fri-gym', kind: 'gym', title: '헬스장 – 맨몸 퍼포먼스 + 어깨·팔', where: '헬스장', time: '19:00',
          exercises: [
            warm('fri-gym-w', '자전거 3분 → 밴드 외회전 1×12/팔 (가볍게) → 밴드 풀어파트 1×15'),
            ex('fri-pullup', '맨몸 풀업 (최대 개수 향상)', '2세트: 최대−1 → 최대−2', 'bodyweight', { rest: '3분', sets: 2 }),
            ex('fri-dip', '맨몸 딥스 (통증 없는 깊이까지)', '2세트: 최대−1 → 최대−2', 'bodyweight', { rest: '3분', sets: 2 }),
            ex('fri-lat', '덤벨 사이드 레터럴', '4×12–20', 'weight', { rest: '60–90초', sets: 4, group: 'A' }),
            ex('fri-rdelt', '리어 델트 플라이', '4×15', 'weight', { rest: '60–90초', sets: 4, group: 'A' }),
            ex('fri-hammer', '해머컬', '3×10–12', 'weight', { rest: '60–90초', sets: 3, group: 'B' }),
            ex('fri-pushdown', '케이블 푸시다운', '2×12–15', 'weight', { rest: '60–90초', sets: 2, group: 'B' }),
            ex('fri-deadhang', '데드행 (단독, 마지막)', '2×최대 시간', 'time', { rest: '90초', sets: 2 }),
          ],
        }),
        block({
          id: 'fri-home', kind: 'home', title: '저녁 집', where: '집', time: '귀가 후',
          exercises: [
            ex('fri-hs', '핸드스탠드', HS_MAIN, 'time', { sets: 3, skill: 'handstand' }),
            chk('fri-pullapart', '밴드 풀어파트', '2×15'),
            chk('fri-chintuck', '턱 당기기', '3×10회 × 10초'),
            chk('fri-birddog', '버드독', '2×8/쪽'),
          ],
        }),
      ],
    },
    {
      key: 'sat',
      title: '하체 B + 복근 + 고강도 코어',
      summary: '데드리프트 · 프론트스쿼트 · 노르딕 · 런지 · 힙 쓰러스트 · L-sit·할로우',
      blocks: [
        block({
          id: 'sat-gym', kind: 'gym', title: '헬스장 – 하체 B + 복근', where: '헬스장', time: '19:00',
          exercises: [
            warm('sat-gym-w', '자전거 5분 → 레그 스윙 → 월드 그레이티스트 1×5/쪽 → 사이드 런지 1×6–8/쪽 → 고양이–소 1×8 → 램프 세트'),
            ex('sat-dl', '데드리프트', '탑 1×3–5 + 백오프 2×5', 'weight', { rest: '3분', sets: 3, lift: 'deadlift', note: '탑 세트는 스트랩 없이, 백오프는 스트랩 허용' }),
            ex('sat-fsq', '프론트스쿼트 또는 레그프레스', '3×8–12', 'weight', { rest: '2분', sets: 3 }),
            ex('sat-nordic', '노르딕 햄스트링 컬', '2×3–5 → 3×4–6 → 3×6–8', 'bodyweight', { rest: '2분', sets: 3 }),
            ex('sat-lunge', '워킹 런지 (약한 쪽 먼저)', '3×10/다리', 'weight', { rest: '90초', sets: 3, perSide: true }),
            ex('sat-hipthrust', '힙 쓰러스트', '3×8–12', 'weight', { rest: '90초', sets: 3 }),
            ex('sat-shrug', '덤벨 또는 바벨 슈러그 (상부 승모)', '3×10–15', 'weight', { rest: '90초', sets: 3 }),
            ex('sat-calf', '카프 레이즈', '4×10–15', 'weight', { rest: '60초', sets: 4 }),
            ex('sat-ccrunch', '케이블 크런치', '3×10–15', 'weight', { rest: '60–90초', sets: 3 }),
            chk('sat-stretch', '스트레칭', '하프 닐링 고관절 굴곡근 30초×2/쪽 · (필요 시) 내전근, 둔근', { isWarmup: true }),
          ],
        }),
        block({
          id: 'sat-home', kind: 'home', title: '저녁 집 – 고강도 코어', where: '집', time: '귀가 후',
          exercises: [
            ex('sat-hs', '핸드스탠드', HS_SHORT, 'time', { sets: 2, skill: 'handstand' }),
            ex('sat-lsit', 'L-sit (바닥 또는 패럴렛)', '4×10–20초', 'time', { sets: 4, skill: 'lsit' }),
            ex('sat-hollow', '할로우 바디', '3×20–30초', 'time', { sets: 3 }),
            chk('sat-yraise', '엎드려 Y 레이즈', '2×10'),
            chk('sat-openbook', '오픈북', '2×8/쪽'),
          ],
        }),
      ],
    },
    {
      key: 'sun',
      title: '완전 휴식',
      summary: '휴식 · 선택: 가벼운 걷기·가동성 15분',
      blocks: [
        block({ id: 'sun-rest', kind: 'rest', title: '완전 휴식', note: '선택으로 가벼운 걷기와 가동성 15분. 술자리는 이날로', exercises: [] }),
      ],
    },
  ],
  rules: [
    '1–2주차: 모든 운동 RIR 2, 고립 운동 세트 −1, 기술 볼륨은 1–4주차 기준. 3주차부터 정식',
    '5주 훈련 + 1주 디로드 (헬스장·기술·집 모두 세트 절반. 근거 수준: 전문가 합의, Bell 2023)',
    '휴식: 복합 운동·맨몸 퍼포먼스 2–3분, 고립 운동·슈퍼세트 60–90초. 시간이 부족하면 고립 운동부터 줄임 (Schoenfeld 2016)',
    '무게·개수 올리기: 횟수 범위 상단을 목표 RIR로 모든 세트 성공하면 올림. 맨몸 퍼포먼스는 디로드 주에 최대 개수 재측정',
    '편측·옆구리 운동은 약한 쪽 먼저. 차이가 15% 이상 두 번 연속이면 약한 쪽 +1세트',
    '러닝: 품질 러닝은 월요일(일요일 휴식 다음), 하체 다음 날 오전엔 강한 러닝 금지, 어떤 러닝도 30일 최장 거리의 110% 이하',
    '복근·코어: 고강도는 화·토만. 기상 후 1–2시간 이내 허리 굽히는 운동 금지',
    '교정은 매일 저녁, 가볍게 (RPE 6–7), 취침 1–2시간 전까지',
    '장소: 맨몸 기술은 공원·집에서만. 헬스장의 맨몸운동은 중량 풀업·딥스, 맨몸 풀업·딥스, 행잉 레그레이즈, 노르딕, 데드행',
    '맨몸 기술 횟수: 프론트레버 주 3회 (월 근력형 · 수 가볍게 · 금 볼륨형, 근력형과 볼륨형 사이 72시간), 플란체 주 3회 (월·수·금, 수요일이 메인), 아처 풀업 주 2회 (수·금), 핸드스탠드 주 6회 (저녁 집). 한 팔 턱걸이는 아처 단계부터, 플란체는 린부터',
    '팔꿈치 안쪽이 아프면 수요일 프론트레버(가볍게)와 금요일 아처부터 빼고, 그래도 아프면 기술 볼륨 → 전완 직접 운동 순으로 30–50% 줄임',
    '왼쪽 어깨: 밀기 운동·딥스·플란체·핸드스탠드는 통증 3/10 이하 범위에서만, 다음 날 심해지면 그 동작 제외. 3/10을 넘는 주에는 벤치 → 수도 플란체 푸시업 순으로 세트를 줄이고 기술과 중량 딥스는 지킴. 밤에 아프거나, 힘이 빠지거나, 팔이 저리거나, 4–6주 교정 운동 후에도 그대로면 진료',
    '피곤할 때 빼는 순서: 고립 운동 → 목요일 이지런 → 맨몸 퍼포먼스 세트 −1. 공원 기술과 큰 복합 운동은 지킴',
    '맨몸 최대 개수는 평소엔 최대−1까지만, 끝까지 짜내는 건 디로드 주 측정 때만. 푸시업은 따로 훈련하지 않고 측정 주에만 잼',
    '4주 뒤 점검: 팔꿈치가 괜찮고 기술 기록이 오르면 아처 주 3회 검토. 맨몸 풀업·딥스 개수가 4주 넘게 그대로면 3세트로',
  ],
  volume: [
    { part: '가슴', sets: '12 (벤치 3, 중량 딥스 4, 수도 플란체 푸시업 3, 맨몸 딥스 2) + 플란체' },
    { part: '등', sets: '13 (중량 풀업 4, 아처 5, 원암 로우 2, 맨몸 풀업 2) + 프론트레버 주 3회' },
    { part: '어깨 앞', sets: '따로 없음 (밀기 12 + 플란체·핸드스탠드로 충분)' },
    { part: '어깨 옆', sets: '10' },
    { part: '어깨 뒤', sets: '8 + 교정 운동' },
    { part: '이두', sets: '6 + 풀업·아처' },
    { part: '삼두', sets: '4 + 딥스·벤치' },
    { part: '상부 승모', sets: '3' },
    { part: '대퇴사두', sets: '15' },
    { part: '햄스트링', sets: '12 + 힙 쓰러스트' },
    { part: '종아리', sets: '8' },
    { part: '고강도 복근·코어', sets: '화·토' },
    { part: '전완', sets: '직접 8 + 해머컬·데드행·데드리프트' },
  ],
}
