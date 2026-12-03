import { useEffect } from 'react'

/** 켜져 있는 동안 화면이 꺼지지 않게 (아이폰 16.4+ 지원, 저전력 모드에선 실패할 수 있음) */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active) return
    type WakeLockSentinelLike = { release: () => Promise<void> }
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<WakeLockSentinelLike> } }
    if (!nav.wakeLock) return
    let lock: WakeLockSentinelLike | null = null
    let alive = true
    const acquire = async () => {
      try {
        const l = await nav.wakeLock!.request('screen')
        if (alive) lock = l
        else void l.release()
      } catch {
        /* 무시 */
      }
    }
    void acquire()
    const onVis = () => {
      if (document.visibilityState === 'visible') void acquire()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', onVis)
      void lock?.release()
    }
  }, [active])
}
