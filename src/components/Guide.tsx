import { lazy, Suspense } from 'react'
import type { GuideTarget } from '../lib/guide'
import { IconInfo } from './Icons'
import { cx } from './ui'

export type { GuideTarget }

// 그림·설명 화면은 처음 열 때 불러옴 (첫 화면을 가볍게)
const GuideSheetImpl = lazy(() => import('./GuideSheet'))

/** 종목 설명 시트. 열려 있을 때만 그리면 됨: {guide && <GuideSheet ex={guide} onClose={...} />} */
export function GuideSheet(props: { ex: GuideTarget; onClose: () => void }) {
  return (
    <Suspense fallback={null}>
      <GuideSheetImpl {...props} />
    </Suspense>
  )
}

/** 목록 오른쪽에 붙는 작은 설명 버튼 (줄 전체를 누르면 다른 일이 일어나는 곳에서 씀) */
export function GuideButton({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      aria-label="자세·설명 보기"
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      className={cx('flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition active:scale-90 active:bg-slate-900/[0.06] dark:active:bg-white/[0.08]', className)}
    >
      <IconInfo size={18} />
    </button>
  )
}
