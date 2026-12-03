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

export function beep(times = 3): void {
  const c = getCtx()
  if (!c) return
  const start = c.currentTime + 0.02
  for (let i = 0; i < times; i++) {
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = 'sine'
    o.frequency.value = i === times - 1 ? 1175 : 880
    g.gain.setValueAtTime(0.0001, start + i * 0.35)
    g.gain.exponentialRampToValueAtTime(0.35, start + i * 0.35 + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, start + i * 0.35 + 0.25)
    o.connect(g).connect(c.destination)
    o.start(start + i * 0.35)
    o.stop(start + i * 0.35 + 0.3)
  }
  if ('vibrate' in navigator) navigator.vibrate?.([200, 100, 200])
}
