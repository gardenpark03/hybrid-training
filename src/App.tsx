import { Suspense, lazy, useEffect, useState } from 'react'
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { onLocalChange, seedIfNeeded } from './lib/db'
import { getSyncConfig, scheduleSync, syncNow } from './lib/sync'
import { applyTheme, watchSystemTheme } from './lib/prefs'
import { RestTimerProvider, useRestTimer } from './components/RestTimer'
import { ToastHost, cx } from './components/ui'
import { Onboarding } from './components/Onboarding'
import { UpdateBanner } from './components/UpdateBanner'
import { IconChart, IconFood, IconHome, IconList, IconTarget } from './components/Icons'
import TodayPage from './pages/Today'
import MeasurePage from './pages/Measure'

// 첫 화면(오늘)만 바로 싣고 나머지는 필요할 때 (앱 켜진 뒤 미리 불러 둠)
const loaders = {
  routine: () => import('./pages/Routine'),
  session: () => import('./pages/Session'),
  history: () => import('./pages/History'),
  skills: () => import('./pages/Skills'),
  nutrition: () => import('./pages/Nutrition'),
  settings: () => import('./pages/Settings'),
  tools: () => import('./pages/Tools'),
}
const RoutinePage = lazy(loaders.routine)
const SessionPage = lazy(loaders.session)
const HistoryPage = lazy(loaders.history)
const SkillsPage = lazy(loaders.skills)
const SkillDetailPage = lazy(() => loaders.skills().then((m) => ({ default: m.SkillDetailPage })))
const NutritionPage = lazy(loaders.nutrition)
const SettingsPage = lazy(loaders.settings)
const ToolsPage = lazy(loaders.tools)
const FigureGallery = import.meta.env.DEV ? lazy(() => import('./dev/FigureGallery')) : null

const TABS = [
  { to: '/', label: '오늘', Icon: IconHome, end: true },
  { to: '/routine', label: '루틴', Icon: IconList },
  { to: '/skills', label: '기술', Icon: IconTarget },
  { to: '/measure', label: '측정', Icon: IconChart },
  { to: '/nutrition', label: '식단', Icon: IconFood },
]

function TabBar() {
  const loc = useLocation()
  if (loc.pathname.startsWith('/session/')) return null
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl" aria-label="주요 화면">
      <div className="mx-auto flex max-w-lg px-1">
        {TABS.map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => cx('flex flex-1 flex-col items-center gap-0.5 pb-1 pt-1.5 text-[10.5px] font-bold transition', isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500')}
          >
            {({ isActive }) => (
              <>
                <span className={cx('flex h-8 w-14 items-center justify-center rounded-full transition-all', isActive && 'bg-emerald-500/12 dark:bg-emerald-400/15')}>
                  <Icon size={22} strokeWidth={isActive ? 2.3 : 1.9} />
                </span>
                {label}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

/** 휴식 타이머가 떠 있으면 알림을 그 위로 */
function Toasts() {
  const timer = useRestTimer()
  return <ToastHost lifted={timer.active} />
}

export default function App() {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    applyTheme()
    const offTheme = watchSystemTheme()
    void (async () => {
      await seedIfNeeded()
      setReady(true)
      setTimeout(() => Object.values(loaders).forEach((load) => void load().catch(() => undefined)), 1200)
      // 홈 화면 앱은 저장공간이 오래 유지되지만, 가능하면 영구 저장을 요청
      try {
        await navigator.storage?.persist?.()
      } catch {
        /* 무시 */
      }
      if (getSyncConfig()) void syncNow()
    })()
    const off = onLocalChange(() => scheduleSync())
    const onVis = () => {
      if (document.visibilityState === 'visible' && getSyncConfig()) void syncNow()
    }
    const onOnline = () => {
      if (getSyncConfig()) void syncNow()
    }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('online', onOnline)
    return () => {
      off()
      offTheme()
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('online', onOnline)
    }
  }, [])

  if (!ready) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 text-sm text-slate-400">
        <img src="icons/favicon.svg" alt="" width={56} height={56} className="animate-pulse rounded-2xl" />
        불러오는 중…
      </div>
    )
  }

  return (
    <HashRouter>
      <RestTimerProvider>
        <div className="statusbar-band" aria-hidden="true" />
        <ScrollTop />
        <Suspense fallback={<div className="min-h-dvh" />}>
          <Routes>
            <Route path="/" element={<TodayPage />} />
            <Route path="/routine" element={<RoutinePage />} />
            <Route path="/session/:id" element={<SessionPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/skills" element={<SkillsPage />} />
            <Route path="/skills/:key" element={<SkillDetailPage />} />
            <Route path="/measure" element={<MeasurePage />} />
            <Route path="/nutrition" element={<NutritionPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/tools" element={<ToolsPage />} />
            {FigureGallery && <Route path="/dev/figures" element={<FigureGallery />} />}
            <Route path="*" element={<TodayPage />} />
          </Routes>
        </Suspense>
        <TabBar />
        <Toasts />
        <Onboarding />
        <UpdateBanner />
      </RestTimerProvider>
    </HashRouter>
  )
}
