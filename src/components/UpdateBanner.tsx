import { useRegisterSW } from 'virtual:pwa-register/react'

/** 새 버전이 배포되면 아래에 알림. 누르면 바로 적용 (운동 중엔 원할 때 적용) */
export function UpdateBanner() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    onRegisteredSW(_url, reg) {
      if (!reg) return
      // 앱을 켜 둔 채로 있어도 1시간마다 새 버전 확인
      setInterval(() => void reg.update(), 60 * 60 * 1000)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void reg.update()
      })
    },
  })
  if (!needRefresh) return null
  return (
    <div className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+8px)] z-[55] flex justify-center px-3">
      <div className="flex w-full max-w-lg items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-white shadow-xl dark:bg-slate-800">
        <span className="flex-1 text-sm font-medium">✨ 새 버전이 있어요</span>
        <button type="button" className="text-sm text-slate-300" onClick={() => setNeedRefresh(false)}>
          나중에
        </button>
        <button type="button" className="rounded-lg bg-emerald-500 px-3 py-1.5 text-sm font-bold text-slate-950" onClick={() => void updateServiceWorker(true)}>
          업데이트
        </button>
      </div>
    </div>
  )
}
