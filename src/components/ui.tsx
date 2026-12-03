import { useEffect, useRef, useState, type ReactNode, type InputHTMLAttributes, type ButtonHTMLAttributes } from 'react'
import { IconBack, IconX } from './Icons'
import { useNavigate } from 'react-router-dom'

export function cx(...c: (string | false | null | undefined)[]): string {
  return c.filter(Boolean).join(' ')
}

export function Page({ title, right, back, children, sub }: { title: string; right?: ReactNode; back?: boolean; sub?: ReactNode; children: ReactNode }) {
  const nav = useNavigate()
  return (
    <div className="mx-auto w-full max-w-lg pb-28">
      <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-slate-50/90 px-4 pb-2 pt-[calc(env(safe-area-inset-top)+10px)] backdrop-blur dark:border-slate-800/70 dark:bg-slate-950/90">
        <div className="flex min-h-9 items-center gap-2">
          {back && (
            <button type="button" aria-label="뒤로" onClick={() => nav(-1)} className="-ml-2 rounded-full p-1.5 text-slate-500 active:bg-slate-200 dark:active:bg-slate-800">
              <IconBack />
            </button>
          )}
          <h1 className="flex-1 truncate text-xl font-bold tracking-tight">{title}</h1>
          {right}
        </div>
        {sub && <div className="mt-1">{sub}</div>}
      </header>
      <main className="space-y-3 px-4 pt-3">{children}</main>
    </div>
  )
}

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <section
      onClick={onClick}
      className={cx(
        'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900',
        onClick && 'cursor-pointer active:scale-[0.99] transition',
        className,
      )}
    >
      {children}
    </section>
  )
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h2 className="text-[15px] font-semibold text-slate-800 dark:text-slate-100">{children}</h2>
      {right}
    </div>
  )
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'soft' | 'danger'; size?: 'sm' | 'md' }

export function Button({ variant = 'primary', size = 'md', className, ...rest }: BtnProps) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold transition active:scale-[0.97] disabled:opacity-40',
        size === 'sm' ? 'px-3 py-1.5 text-sm' : 'px-4 py-2.5 text-[15px]',
        variant === 'primary' && 'bg-emerald-500 text-white active:bg-emerald-600 dark:bg-emerald-500 dark:text-slate-950',
        variant === 'soft' && 'bg-slate-100 text-slate-800 active:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:active:bg-slate-700',
        variant === 'ghost' && 'text-emerald-600 active:bg-emerald-50 dark:text-emerald-400 dark:active:bg-slate-800',
        variant === 'danger' && 'bg-rose-50 text-rose-600 active:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-400',
        className,
      )}
    />
  )
}

export function Chip({ active, children, onClick, className }: { active?: boolean; children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'shrink-0 rounded-full px-3 py-1.5 text-sm font-medium transition',
        active ? 'bg-slate-900 text-white dark:bg-emerald-500 dark:text-slate-950' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
        className,
      )}
    >
      {children}
    </button>
  )
}

export function Badge({ children, tone = 'slate' }: { children: ReactNode; tone?: 'slate' | 'green' | 'amber' | 'rose' | 'blue' | 'violet' }) {
  const tones: Record<string, string> = {
    slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    amber: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
    rose: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
    blue: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
    violet: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
  }
  return <span className={cx('inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold', tones[tone])}>{children}</span>
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cx(
            'flex-1 rounded-lg px-2 py-1.5 text-sm font-semibold transition',
            value === o.value ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white' : 'text-slate-500',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Check({ checked, onChange, size = 26, label }: { checked: boolean; onChange: () => void; size?: number; label?: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation()
        onChange()
      }}
      style={{ width: size, height: size }}
      className={cx(
        'flex shrink-0 items-center justify-center rounded-full border-2 transition',
        checked ? 'border-emerald-500 bg-emerald-500 text-white dark:text-slate-950' : 'border-slate-300 dark:border-slate-600',
      )}
    >
      {checked && (
        <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      )}
    </button>
  )
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-slate-400">{hint}</span>}
    </label>
  )
}

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base outline-none transition placeholder:text-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:placeholder:text-slate-600'

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputCls, props.className)} />
}

export function TextArea({ value, onChange, rows = 3, placeholder }: { value: string; onChange: (v: string) => void; rows?: number; placeholder?: string }) {
  return <textarea value={value} rows={rows} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={cx(inputCls, 'resize-y leading-relaxed')} />
}

/** 숫자 입력: 빈 칸은 undefined */
export function NumInput({ value, onChange, placeholder, step, className, autoFocus }: { value?: number; onChange: (v: number | undefined) => void; placeholder?: string; step?: string; className?: string; autoFocus?: boolean }) {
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
      inputMode="decimal"
      type="text"
      step={step}
      autoFocus={autoFocus}
      placeholder={placeholder}
      value={text}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const t = e.target.value.replace(',', '.')
        if (!/^-?\d*\.?\d*$/.test(t)) return
        setText(t)
        const n = t === '' || t === '-' || t === '.' ? undefined : Number(t)
        last.current = n
        onChange(n == null || Number.isNaN(n) ? undefined : n)
      }}
      className={cx(inputCls, 'text-center tabular-nums', className)}
    />
  )
}

export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-slate-50 shadow-2xl dark:bg-slate-900">
        <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h3 className="flex-1 truncate text-base font-bold">{title}</h3>
          <button type="button" aria-label="닫기" onClick={onClose} className="rounded-full p-1.5 text-slate-500 active:bg-slate-200 dark:active:bg-slate-800">
            <IconX />
          </button>
        </div>
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">{children}</div>
        {footer && <div className="border-t border-slate-200 px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 dark:border-slate-800">{footer}</div>}
        {!footer && <div className="pb-[env(safe-area-inset-bottom)]" />}
      </div>
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-400 dark:border-slate-700">{children}</p>
}

export function Collapse({ title, children, defaultOpen = false, right }: { title: ReactNode; children: ReactNode; defaultOpen?: boolean; right?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <Card>
      <button type="button" className="flex w-full items-center gap-2 text-left" onClick={() => setOpen((o) => !o)}>
        <span className="flex-1 text-[15px] font-semibold">{title}</span>
        {right}
        <span className={cx('text-slate-400 transition', open && 'rotate-90')}>›</span>
      </button>
      {open && <div className="mt-3">{children}</div>}
    </Card>
  )
}

let toastTimer: ReturnType<typeof setTimeout> | null = null
const toastListeners = new Set<(m: string | null) => void>()
export function toast(msg: string) {
  toastListeners.forEach((fn) => fn(msg))
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => toastListeners.forEach((fn) => fn(null)), 2200)
}
export function ToastHost() {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    toastListeners.add(setMsg)
    return () => {
      toastListeners.delete(setMsg)
    }
  }, [])
  if (!msg) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+12px)] z-[60] flex justify-center px-4">
      <div className="rounded-full bg-slate-900/95 px-4 py-2 text-sm font-medium text-white shadow-lg dark:bg-white dark:text-slate-900">{msg}</div>
    </div>
  )
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      <div className="text-lg font-bold tabular-nums">{value}</div>
      {sub && <div className="text-[11px] text-slate-400">{sub}</div>}
    </div>
  )
}

export function confirmAsk(msg: string): boolean {
  return window.confirm(msg)
}
