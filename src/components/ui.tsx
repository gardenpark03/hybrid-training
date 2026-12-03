import { useEffect, useRef, useState, type ReactNode, type InputHTMLAttributes, type ButtonHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { IconBack, IconX } from './Icons'
import { haptic } from '../lib/sound'

export function cx(...c: (string | false | null | undefined)[]): string {
  return c.filter(Boolean).join(' ')
}

// ───────────────── 페이지 ─────────────────
/**
 * iOS 스타일 페이지: 큰 제목이 스크롤되면 위 막대에 작은 제목이 나타남.
 * 뒤로 가기가 있는 화면은 처음부터 작은 제목만 씀.
 */
export function Page({
  title,
  eyebrow,
  right,
  back,
  sub,
  children,
  largeTitle,
  subSticky = true,
}: {
  title: string
  eyebrow?: ReactNode
  right?: ReactNode
  back?: boolean
  sub?: ReactNode
  children: ReactNode
  largeTitle?: boolean
  subSticky?: boolean
}) {
  const nav = useNavigate()
  const large = largeTitle ?? !back
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > (large ? 44 : 4))
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [large])
  const showCompact = !large || scrolled
  const hairline = scrolled && !(sub && subSticky)

  return (
    <div className="mx-auto w-full max-w-lg pb-[calc(env(safe-area-inset-bottom)+96px)]">
      <header className={cx('sticky top-0 z-30 bg-canvas/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl transition-[border-color]', 'border-b', hairline ? 'border-line' : 'border-transparent')}>
        <div className="relative flex h-12 items-center px-1.5">
          {back ? (
            <button type="button" aria-label="뒤로" onClick={() => nav(-1)} className="z-10 -mr-1 flex h-10 items-center rounded-full pl-1 pr-2.5 text-[16px] font-medium text-emerald-600 active:opacity-50 dark:text-emerald-400">
              <IconBack size={24} />
            </button>
          ) : (
            <span className="w-2" />
          )}
          <div className={cx('pointer-events-none absolute inset-x-16 truncate text-center text-[16px] font-semibold transition-opacity duration-200', showCompact ? 'opacity-100' : 'opacity-0')}>{title}</div>
          <div className="z-10 ml-auto flex items-center gap-0.5 pr-1">{right}</div>
        </div>
      </header>
      {large && (
        <div className="px-4 pb-1.5 pt-0.5">
          {eyebrow && <div className="mb-0.5 text-[13px] font-semibold text-slate-500 dark:text-slate-400">{eyebrow}</div>}
          <h1 className="text-[30px] font-extrabold leading-[1.15] tracking-tight">{title}</h1>
        </div>
      )}
      {sub && (
        <div className={cx(subSticky && 'sticky top-[calc(env(safe-area-inset-top)+48px)] z-20 bg-canvas/85 backdrop-blur-xl', 'border-b px-4 pb-2.5 pt-1.5', subSticky && scrolled ? 'border-line' : 'border-transparent')}>
          {sub}
        </div>
      )}
      <main className="space-y-3 px-4 pt-2">{children}</main>
    </div>
  )
}

export function IconButton({ children, label, onClick, className, to }: { children: ReactNode; label: string; onClick?: () => void; className?: string; to?: string }) {
  const cls = cx('flex h-10 w-10 items-center justify-center rounded-full text-slate-600 transition active:scale-90 active:bg-black/5 dark:text-slate-300 dark:active:bg-white/10', className)
  if (to) {
    return (
      <Link to={to} aria-label={label} className={cls}>
        {children}
      </Link>
    )
  }
  return (
    <button type="button" aria-label={label} onClick={onClick} className={cls}>
      {children}
    </button>
  )
}

// ───────────────── 카드 ─────────────────
export type Tone = 'default' | 'flat' | 'violet' | 'emerald' | 'amber' | 'rose' | 'sky'

const CARD_TONE: Record<Tone, string> = {
  default: 'bg-surface shadow-[0_1px_2px_rgb(15_23_42/0.04),0_8px_24px_-14px_rgb(15_23_42/0.16)] ring-1 ring-black/[0.035] dark:shadow-none dark:ring-white/[0.06]',
  flat: 'bg-surface-2 ring-1 ring-black/[0.03] dark:ring-white/[0.05]',
  violet: 'bg-violet-50 ring-1 ring-violet-200/70 dark:bg-violet-950/35 dark:ring-violet-800/40',
  emerald: 'bg-emerald-50 ring-1 ring-emerald-200/70 dark:bg-emerald-950/35 dark:ring-emerald-800/40',
  amber: 'bg-amber-50 ring-1 ring-amber-200/70 dark:bg-amber-950/35 dark:ring-amber-800/40',
  rose: 'bg-rose-50 ring-1 ring-rose-200/70 dark:bg-rose-950/35 dark:ring-rose-800/40',
  sky: 'bg-sky-50 ring-1 ring-sky-200/70 dark:bg-sky-950/35 dark:ring-sky-800/40',
}

export function Card({
  children,
  className,
  onClick,
  tone = 'default',
  padded = true,
  id,
}: {
  children: ReactNode
  className?: string
  onClick?: () => void
  tone?: Tone
  padded?: boolean | 'sm'
  id?: string
}) {
  return (
    <section
      id={id}
      onClick={onClick}
      className={cx(
        'rounded-[20px]',
        CARD_TONE[tone],
        padded === true && 'p-4',
        padded === 'sm' && 'p-3',
        onClick && 'cursor-pointer transition-transform active:scale-[0.985]',
        className,
      )}
    >
      {children}
    </section>
  )
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2.5 flex items-center justify-between gap-2">
      <h2 className="text-[15px] font-bold text-slate-800 dark:text-slate-100">{children}</h2>
      {right}
    </div>
  )
}

/** 카드 바깥의 섹션 제목 (iOS 설정 앱처럼) */
export function SectionHeader({ title, caption, right, icon }: { title: ReactNode; caption?: ReactNode; right?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex items-end gap-2 px-1 pt-3">
      <div className="min-w-0 flex-1">
        <h2 className="flex items-center gap-1.5 text-[18px] font-extrabold tracking-tight">
          {icon}
          {title}
        </h2>
        {caption && <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{caption}</p>}
      </div>
      {right}
    </div>
  )
}

// ───────────────── 버튼 ─────────────────
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'soft' | 'danger' | 'dark' | 'white'; size?: 'sm' | 'md' | 'lg' }

export function Button({ variant = 'primary', size = 'md', className, ...rest }: BtnProps) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        'inline-flex select-none items-center justify-center gap-1.5 rounded-2xl font-semibold transition active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40',
        size === 'sm' && 'h-9 rounded-xl px-3 text-sm',
        size === 'md' && 'h-11 px-4 text-[15px]',
        size === 'lg' && 'h-[52px] px-5 text-[16px]',
        variant === 'primary' && 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-white shadow-[0_6px_16px_-6px_rgb(16_185_129/0.6)] active:brightness-95',
        variant === 'soft' && 'bg-slate-900/[0.05] text-slate-800 active:bg-slate-900/[0.09] dark:bg-white/[0.07] dark:text-slate-100 dark:active:bg-white/[0.12]',
        variant === 'ghost' && 'text-emerald-600 active:bg-emerald-500/10 dark:text-emerald-400',
        variant === 'danger' && 'bg-rose-500/10 text-rose-600 active:bg-rose-500/20 dark:text-rose-400',
        variant === 'dark' && 'bg-slate-900 text-white active:bg-slate-800 dark:bg-white dark:text-slate-900',
        variant === 'white' && 'bg-white text-slate-900 shadow-sm active:bg-slate-100',
        className,
      )}
    />
  )
}

export function Chip({ active, children, onClick, className, tone = 'emerald' }: { active?: boolean; children: ReactNode; onClick?: () => void; className?: string; tone?: 'emerald' | 'dark' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        'shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold transition active:scale-95',
        active
          ? tone === 'dark'
            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
            : 'bg-emerald-500 text-white shadow-[0_4px_12px_-6px_rgb(16_185_129/0.8)]'
          : 'bg-slate-900/[0.05] text-slate-600 dark:bg-white/[0.07] dark:text-slate-300',
        className,
      )}
    >
      {children}
    </button>
  )
}

export function Badge({ children, tone = 'slate', className }: { children: ReactNode; tone?: 'slate' | 'green' | 'amber' | 'rose' | 'blue' | 'violet' | 'white'; className?: string }) {
  const tones: Record<string, string> = {
    slate: 'bg-slate-900/[0.06] text-slate-600 dark:bg-white/[0.08] dark:text-slate-300',
    green: 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300',
    amber: 'bg-amber-500/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
    rose: 'bg-rose-500/12 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300',
    blue: 'bg-sky-500/12 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300',
    violet: 'bg-violet-500/12 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300',
    white: 'bg-white/15 text-white',
  }
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold', tones[tone], className)}>{children}</span>
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-[14px] bg-slate-900/[0.06] p-[3px] dark:bg-white/[0.07]" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'flex-1 rounded-[11px] px-2 py-1.5 text-[13px] font-semibold transition',
            value === o.value ? 'bg-white text-slate-900 shadow-[0_1px_4px_rgb(0_0_0/0.12)] dark:bg-slate-700 dark:text-white' : 'text-slate-500 dark:text-slate-400',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Check({ checked, onChange, size = 26, label, color = 'emerald' }: { checked: boolean; onChange: () => void; size?: number; label?: string; color?: 'emerald' | 'violet' | 'amber' | 'sky' }) {
  const on: Record<string, string> = {
    emerald: 'border-emerald-500 bg-emerald-500',
    violet: 'border-violet-500 bg-violet-500',
    amber: 'border-amber-500 bg-amber-500',
    sky: 'border-sky-500 bg-sky-500',
  }
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation()
        if (!checked) haptic()
        onChange()
      }}
      style={{ width: size, height: size }}
      className={cx(
        'flex shrink-0 items-center justify-center rounded-full border-2 transition active:scale-90',
        checked ? cx(on[color], 'text-white') : 'border-slate-300 bg-transparent dark:border-slate-600',
      )}
    >
      {checked && (
        <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" className="animate-pop">
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      )}
    </button>
  )
}

// ───────────────── 입력 ─────────────────
export function Field({ label, children, hint }: { label: ReactNode; children: ReactNode; hint?: ReactNode }) {
  return (
    <label
      className="block"
      // 안의 버튼(칩·스톱워치)을 눌렀을 때 label이 첫 입력칸으로 클릭을 넘기지 않게 (iOS에서 키보드가 뜨거나 첫 칩이 눌리는 문제)
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button')) e.preventDefault()
      }}
    >
      <span className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] leading-relaxed text-slate-400">{hint}</span>}
    </label>
  )
}

const inputCls =
  'w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-base outline-none transition placeholder:text-slate-300 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15 dark:placeholder:text-slate-600'

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputCls, props.className)} />
}

export function TextArea({ value, onChange, rows = 3, placeholder }: { value: string; onChange: (v: string) => void; rows?: number; placeholder?: string }) {
  return <textarea value={value} rows={rows} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={cx(inputCls, 'resize-y leading-relaxed')} />
}

/** 숫자 입력: 빈 칸은 undefined */
export function NumInput({
  value,
  onChange,
  placeholder,
  className,
  autoFocus,
  label,
  integer,
}: {
  value?: number
  onChange: (v: number | undefined) => void
  placeholder?: string
  className?: string
  autoFocus?: boolean
  label?: string
  integer?: boolean
}) {
  const [text, setText] = useState(value == null ? '' : String(value))
  const last = useRef(value)
  useEffect(() => {
    if (value !== last.current) {
      last.current = value
      setText(value == null ? '' : String(value))
    }
  }, [value])
  return (
    <input
      inputMode={integer ? 'numeric' : 'decimal'}
      type="text"
      autoFocus={autoFocus}
      aria-label={label}
      placeholder={placeholder}
      value={text}
      enterKeyHint="done"
      onFocus={(e) => e.currentTarget.select()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
      onChange={(e) => {
        const t = e.target.value.replace(',', '.')
        if (!/^-?\d*\.?\d*$/.test(t)) return
        setText(t)
        const n = t === '' || t === '-' || t === '.' ? undefined : Number(t)
        last.current = n
        onChange(n == null || Number.isNaN(n) ? undefined : n)
      }}
      className={cx(inputCls, 'text-center font-semibold tabular-nums', className)}
    />
  )
}

/** − [숫자] + */
export function Stepper({ value, onChange, step = 1, min = 0, max, label, suffix }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; label?: string; suffix?: string }) {
  const clamp = (v: number) => Math.round(Math.min(max ?? Infinity, Math.max(min, v)) * 100) / 100
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" aria-label={`${label ?? ''} 줄이기`} onClick={() => onChange(clamp(value - step))} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900/[0.05] text-xl font-bold active:scale-95 dark:bg-white/[0.07]">
        −
      </button>
      <div className="relative flex-1">
        <NumInput value={value} onChange={(v) => onChange(clamp(v ?? min))} label={label} />
        {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">{suffix}</span>}
      </div>
      <button type="button" aria-label={`${label ?? ''} 늘리기`} onClick={() => onChange(clamp(value + step))} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900/[0.05] text-xl font-bold active:scale-95 dark:bg-white/[0.07]">
        +
      </button>
    </div>
  )
}

// ───────────────── 바텀 시트 ─────────────────
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; dy: number } | null>(null)
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])
  if (!open) return null

  // 위쪽 손잡이를 아래로 끌면 닫힘
  const onTouchStart = (e: React.TouchEvent) => {
    drag.current = { y: e.touches[0].clientY, dy: 0 }
  }
  const onTouchMove = (e: React.TouchEvent) => {
    if (!drag.current || !panel.current) return
    const dy = Math.max(0, e.touches[0].clientY - drag.current.y)
    drag.current.dy = dy
    panel.current.style.transform = `translateY(${dy}px)`
    panel.current.style.transition = 'none'
  }
  const onTouchEnd = () => {
    const d = drag.current
    drag.current = null
    if (!panel.current || !d) return
    panel.current.style.transition = 'transform 0.2s ease'
    if (d.dy > 110) {
      panel.current.style.transform = 'translateY(100%)'
      setTimeout(onClose, 160)
    } else {
      panel.current.style.transform = ''
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="absolute inset-0 animate-fade-in bg-slate-950/45 backdrop-blur-[2px]" onClick={onClose} />
      <div ref={panel} role="dialog" aria-modal="true" aria-label={title} className="relative flex max-h-[92dvh] w-full max-w-lg animate-sheet-up flex-col rounded-t-[28px] bg-canvas shadow-2xl">
        <div onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} className="shrink-0 touch-none">
          <div className="flex justify-center pt-2">
            <span className="h-[5px] w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
          </div>
          <div className="flex items-center gap-2 px-5 pb-2 pt-2">
            <h3 className="min-w-0 flex-1 truncate text-[18px] font-bold tracking-tight">{title}</h3>
            <button type="button" aria-label="닫기" onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/[0.06] text-slate-500 active:scale-90 dark:bg-white/[0.08] dark:text-slate-300">
              <IconX size={17} />
            </button>
          </div>
        </div>
        <div className="flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-5 pb-5 pt-1">{children}</div>
        {footer && <div className="border-t border-line bg-canvas px-5 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3">{footer}</div>}
        {!footer && <div className="pb-[env(safe-area-inset-bottom)]" />}
      </div>
    </div>,
    document.body,
  )
}

export function Empty({ children, icon }: { children: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[20px] border border-dashed border-slate-300 px-4 py-7 text-center text-sm text-slate-400 dark:border-slate-700">
      {icon && <span className="text-slate-300 dark:text-slate-600">{icon}</span>}
      <span className="leading-relaxed">{children}</span>
    </div>
  )
}

export function Collapse({ title, children, defaultOpen = false, right }: { title: ReactNode; children: ReactNode; defaultOpen?: boolean; right?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <Card>
      <button type="button" aria-expanded={open} className="flex w-full items-center gap-2 text-left" onClick={() => setOpen((o) => !o)}>
        <span className="flex-1 text-[15px] font-bold">{title}</span>
        {right}
        <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" className={cx('text-slate-400 transition-transform', open && 'rotate-90')}>
          <path d="m9 6 6 6-6 6" />
        </svg>
      </button>
      {open && <div className="mt-3 animate-fade-in">{children}</div>}
    </Card>
  )
}

// ───────────────── 토스트 (되돌리기 지원) ─────────────────
interface ToastMsg {
  id: number
  text: string
  action?: { label: string; run: () => void }
}
let toastTimer: ReturnType<typeof setTimeout> | null = null
let toastSeq = 0
const toastListeners = new Set<(m: ToastMsg | null) => void>()

export function toast(text: string, opts?: { action?: { label: string; run: () => void }; duration?: number }) {
  const msg: ToastMsg = { id: ++toastSeq, text, action: opts?.action }
  toastListeners.forEach((fn) => fn(msg))
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => toastListeners.forEach((fn) => fn(null)), opts?.duration ?? (opts?.action ? 4500 : 2200))
}

/** 지운 뒤 '되돌리기' 버튼이 있는 알림 */
export function undoToast(text: string, undo: () => void | Promise<void>) {
  toast(text, { action: { label: '되돌리기', run: () => void undo() } })
}

export function ToastHost({ lifted }: { lifted?: boolean }) {
  const [msg, setMsg] = useState<ToastMsg | null>(null)
  const { pathname } = useLocation()
  useEffect(() => {
    toastListeners.add(setMsg)
    return () => {
      toastListeners.delete(setMsg)
    }
  }, [])
  if (!msg) return null
  const noTabs = pathname.startsWith('/session/')
  const base = noTabs ? 16 : 84
  const bottom = `calc(env(safe-area-inset-bottom) + ${base + (lifted ? 72 : 0)}px)`
  return (
    <div className="pointer-events-none fixed inset-x-0 z-[60] flex justify-center px-4" style={{ bottom }}>
      <div key={msg.id} role="status" className="pointer-events-auto flex max-w-md animate-toast items-center gap-3 rounded-2xl bg-slate-900/95 py-2.5 pl-4 pr-2.5 text-sm font-medium text-white shadow-xl backdrop-blur dark:bg-white/95 dark:text-slate-900">
        <span className="py-0.5">{msg.text}</span>
        {msg.action && (
          <button
            type="button"
            className="rounded-xl bg-white/15 px-3 py-1 font-bold text-emerald-300 active:scale-95 dark:bg-slate-900/10 dark:text-emerald-600"
            onClick={() => {
              msg.action?.run()
              setMsg(null)
            }}
          >
            {msg.action.label}
          </button>
        )}
      </div>
    </div>
  )
}

// ───────────────── 숫자 표시 ─────────────────
export function Stat({ label, value, sub, icon, tone }: { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode; tone?: 'emerald' | 'violet' | 'sky' | 'amber' | 'rose' }) {
  const iconTone: Record<string, string> = {
    emerald: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
    violet: 'bg-violet-500/12 text-violet-600 dark:text-violet-400',
    sky: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
    amber: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
    rose: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
  }
  return (
    <div className="rounded-[18px] bg-surface px-3.5 py-3 shadow-[0_1px_2px_rgb(15_23_42/0.04)] ring-1 ring-black/[0.035] dark:ring-white/[0.06]">
      <div className="flex items-center gap-1.5">
        {icon && <span className={cx('flex h-6 w-6 items-center justify-center rounded-lg', iconTone[tone ?? 'emerald'])}>{icon}</span>}
        <span className="truncate text-[11px] font-semibold text-slate-500 dark:text-slate-400">{label}</span>
      </div>
      <div className="mt-1 text-[19px] font-extrabold tabular-nums tracking-tight">{value}</div>
      {sub && <div className="text-[11px] text-slate-400">{sub}</div>}
    </div>
  )
}

export function ProgressRing({ pct, size = 56, stroke = 6, color = '#10b981', track, children }: { pct: number; size?: number; stroke?: number; color?: string; track?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const p = Math.max(0, Math.min(1, pct))
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track ?? 'currentColor'} strokeWidth={stroke} className={track ? undefined : 'text-slate-900/[0.07] dark:text-white/[0.08]'} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - p)} className="transition-[stroke-dashoffset] duration-700 ease-out" />
      </svg>
      {children && <div className="absolute inset-0 flex items-center justify-center">{children}</div>}
    </div>
  )
}

export function ProgressBar({ pct, color = 'bg-emerald-500', className }: { pct: number; color?: string; className?: string }) {
  return (
    <div className={cx('h-2 overflow-hidden rounded-full bg-slate-900/[0.07] dark:bg-white/[0.08]', className)}>
      <div className={cx('h-full rounded-full transition-[width] duration-500', color)} style={{ width: `${Math.max(0, Math.min(100, pct * 100))}%` }} />
    </div>
  )
}

export function confirmAsk(msg: string): boolean {
  return window.confirm(msg)
}

/** iOS 스타일 켜기/끄기 스위치 */
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => {
        onChange(!checked)
        haptic('light')
      }}
      className={cx('relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200', checked ? 'bg-emerald-500' : 'bg-slate-900/[0.12] dark:bg-white/[0.16]')}
    >
      <span className={cx('absolute top-[2px] left-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-[0_2px_6px_rgb(0_0_0/0.22)] transition-transform duration-200', checked && 'translate-x-5')} />
    </button>
  )
}

/** 설정 목록 한 줄 (왼쪽 글, 오른쪽 컨트롤) */
export function Row({ title, sub, right, icon }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      {icon && <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-surface-2 text-slate-500 dark:text-slate-300">{icon}</span>}
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-semibold">{title}</div>
        {sub && <div className="text-xs text-slate-400">{sub}</div>}
      </div>
      {right}
    </div>
  )
}
