import { hapticOn, soundOn } from './prefs'

let ctx: AudioContext | null = null

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  if (!ctx) ctx = new AC()
  return ctx
}

/** 아이폰은 사용자 터치 안에서 한 번 깨워야 이후 소리가 남 */
export function unlockAudio(): void {
  const c = getCtx()
  if (c && c.state === 'suspended') void c.resume()
}

function tone(c: AudioContext, at: number, freq: number, len = 0.25, vol = 0.35) {
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = 'sine'
  o.frequency.value = freq
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(vol, at + 0.02)
  g.gain.exponentialRampToValueAtTime(0.0001, at + len)
  o.connect(g).connect(c.destination)
  o.start(at)
  o.stop(at + len + 0.05)
}

/** 휴식 끝 알림: 삐-삐-삐이 */
export function beep(times = 3): void {
  if (soundOn()) {
    const c = getCtx()
    if (c) {
      const start = c.currentTime + 0.02
      for (let i = 0; i < times; i++) tone(c, start + i * 0.35, i === times - 1 ? 1175 : 880)
    }
  }
  haptic('strong')
}

/** 카운트다운 짧은 소리 */
export function tick(high = false): void {
  if (!soundOn()) return
  const c = getCtx()
  if (!c) return
  tone(c, c.currentTime + 0.01, high ? 1320 : 660, high ? 0.35 : 0.12, high ? 0.4 : 0.25)
}

/**
 * 가벼운 진동. 안드로이드는 vibrate, 아이폰(iOS 18+)은 스위치 체크박스를 누르는 방식으로 햅틱을 냄.
 * 지원하지 않으면 아무 일도 없음.
 */
export function haptic(kind: 'light' | 'strong' = 'light'): void {
  if (typeof document === 'undefined' || !hapticOn()) return
  try {
    if ('vibrate' in navigator && typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'strong' ? [30, 60, 30] : 12)
      return
    }
    const label = document.createElement('label')
    label.ariaHidden = 'true'
    label.style.display = 'none'
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.setAttribute('switch', '')
    label.appendChild(input)
    document.body.appendChild(label)
    label.click()
    if (kind === 'strong') setTimeout(() => label.click(), 90)
    setTimeout(() => label.remove(), 200)
  } catch {
    /* 무시 */
  }
}
