declare const __BUILD_TIME__: string

interface ImportMetaEnv {
  /** 기본 동기화 서버 (GitHub 저장소 변수 SYNC_URL → 빌드 때 주입) */
  readonly VITE_SYNC_URL?: string
  /** 기본 동기화 서버의 publishable 키 (공개용 키. service_role/secret 키는 절대 넣지 말 것) */
  readonly VITE_SYNC_KEY?: string
  /** 기록을 묶는 공간 코드 (대문자·숫자 20자 이상, GitHub 저장소 변수 SYNC_CODE) */
  readonly VITE_SYNC_CODE?: string
}
