/** 이 폰에만 저장하는 화면 설정 (동기화 안 함) */

export type ThemePref = 'system' | 'light' | 'dark'

const THEME_KEY = 'theme'
const SOUND_KEY = 'sound'
const HAPTIC_KEY = 'haptic'
const BAR_KEY = 'plate-bar'
const PLATES_KEY = 'plate-set'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function write(key: string, v: string) {
  try {
    localStorage.setItem(key, v)
  } catch {
    /* 저장 공간이 없으면 무시 */
  }
}

// ───────── 테마 ─────────
export function getThemePref(): ThemePref {
  const v = read(THEME_KEY)
  return v === 'light' || v === 'dark' ? v : 'system'
}

function systemDark(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches
}

export function isDark(pref = getThemePref()): boolean {
  return pref === 'dark' || (pref === 'system' && systemDark())
}

export function applyTheme(pref = getThemePref()): void {
  if (typeof document === 'undefined') return
  const dark = isDark(pref)
  document.documentElement.classList.toggle('dark', dark)
  const meta = document.querySelector('meta[name="theme-color"]')
  meta?.setAttribute('content', dark ? '#05080f' : '#0b1220')
}

export function setThemePref(pref: ThemePref): void {
  write(THEME_KEY, pref)
  applyTheme(pref)
}

/** 시스템 설정이 바뀌면 따라가기 */
export function watchSystemTheme(): () => void {
  const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
  if (!mq) return () => {}
  const fn = () => {
    if (getThemePref() === 'system') applyTheme('system')
  }
  mq.addEventListener?.('change', fn)
  return () => mq.removeEventListener?.('change', fn)
}

// ───────── 소리·진동 ─────────
export function soundOn(): boolean {
  return read(SOUND_KEY) !== 'off'
}
export function setSoundOn(on: boolean): void {
  write(SOUND_KEY, on ? 'on' : 'off')
}
export function hapticOn(): boolean {
  return read(HAPTIC_KEY) !== 'off'
}
export function setHapticOn(on: boolean): void {
  write(HAPTIC_KEY, on ? 'on' : 'off')
}

// ───────── 원판 계산기 ─────────
export const ALL_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25] as const

export function getBarWeight(): number {
  const n = Number(read(BAR_KEY))
  return n > 0 ? n : 20
}
export function setBarWeight(kg: number): void {
  write(BAR_KEY, String(kg))
}
export function getPlateSet(): number[] {
  const raw = read(PLATES_KEY)
  if (!raw) return [20, 15, 10, 5, 2.5, 1.25]
  const arr = raw
    .split(',')
    .map(Number)
    .filter((n) => n > 0)
  return arr.length ? arr.sort((a, b) => b - a) : [20, 15, 10, 5, 2.5, 1.25]
}
export function setPlateSet(plates: number[]): void {
  write(PLATES_KEY, [...plates].sort((a, b) => b - a).join(','))
}
