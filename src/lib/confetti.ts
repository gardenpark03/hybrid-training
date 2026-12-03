/** 최고 기록 축하용 색종이 (가볍게 DOM으로) */
export function confetti(count = 90): void {
  if (typeof document === 'undefined') return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  const colors = ['#10b981', '#34d399', '#f59e0b', '#3b82f6', '#ec4899', '#a855f7', '#facc15', '#22d3ee']
  for (let i = 0; i < count; i++) {
    const el = document.createElement('div')
    el.className = 'confetti-piece'
    el.style.left = `${Math.random() * 100}vw`
    el.style.background = colors[i % colors.length]
    el.style.setProperty('--dx', `${Math.round(Math.random() * 200 - 100)}px`)
    el.style.setProperty('--rot', `${Math.round(Math.random() * 900 - 450)}deg`)
    el.style.setProperty('--dur', `${(1.8 + Math.random() * 1.6).toFixed(2)}s`)
    el.style.animationDelay = `${(Math.random() * 0.35).toFixed(2)}s`
    if (i % 3 === 0) {
      el.style.width = '6px'
      el.style.height = '6px'
      el.style.borderRadius = '9999px'
    }
    document.body.appendChild(el)
    setTimeout(() => el.remove(), 4200)
  }
}
