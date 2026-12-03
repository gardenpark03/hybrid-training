import { useEffect, useState } from 'react'
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { onLocalChange, seedIfNeeded } from './lib/db'
import { getSyncConfig, scheduleSync, syncNow } from './lib/sync'
import { RestTimerProvider } from './components/RestTimer'
import { ToastHost, cx } from './components/ui'
import { Onboarding } from './components/Onboarding'
import { UpdateBanner } from './components/UpdateBanner'
import { IconChart, IconFood, IconHome, IconList, IconTarget } from './components/Icons'
import TodayPage from './pages/Today'
import RoutinePage from './pages/Routine'
import SessionPage from './pages/Session'
import HistoryPage from './pages/History'
import SkillsPage, { SkillDetailPage } from './pages/Skills'
import MeasurePage from './pages/Measure'
import NutritionPage from './pages/Nutrition'
import SettingsPage from './pages/Settings'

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
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
      <div className="mx-auto flex max-w-lg">
        {TABS.map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cx('flex flex-1 flex-col items-center gap-0.5 pb-1.5 pt-1.5 text-[11px] font-semibold transition', isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400')
            }
          >
            {({ isActive }) => (
              <>
                <span className={cx('flex h-8 w-14 items-center justify-center rounded-full transition', isActive && 'bg-emerald-50 dark:bg-emerald-950/60')}>
                  <Icon size={22} />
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

export default function App() {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    void (async () => {
      await seedIfNeeded()
      setReady(true)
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
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('online', onOnline)
    }
  }, [])

  if (!ready) {
    return <div className="flex min-h-dvh items-center justify-center text-sm text-slate-400">불러오는 중…</div>
  }

  return (
    <HashRouter>
      <RestTimerProvider>
        <ScrollTop />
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
          <Route path="*" element={<TodayPage />} />
        </Routes>
        <TabBar />
        <ToastHost />
        <Onboarding />
        <UpdateBanner />
      </RestTimerProvider>
    </HashRouter>
  )
}
