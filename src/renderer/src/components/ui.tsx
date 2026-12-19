import {
  AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Info, Inbox, Loader2, X, XCircle
} from 'lucide-react'
import {
  forwardRef, useEffect, useId, useRef,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes
} from 'react'
import { cn } from '@/lib/cn'
import { useUi } from '@/store/ui'

/* ------------------------------------------------------------------ düğme */

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
const variants: Record<Variant, string> = {
  primary: 'bg-primary text-primaryfg hover:opacity-90 border-transparent',
  secondary: 'bg-surface text-fg border-line hover:bg-surface2',
  ghost: 'bg-transparent text-muted border-transparent hover:bg-surface2 hover:text-fg',
  danger: 'bg-danger text-white border-transparent hover:opacity-90'
}

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md'; loading?: boolean }
>(({ variant = 'secondary', size = 'md', loading, className, children, disabled, type = 'button', ...rest }, ref) => (
  <button
    ref={ref}
    type={type}
    disabled={disabled || loading}
    className={cn(
      'inline-flex items-center justify-center gap-1.5 rounded-md border font-medium transition-colors select-none',
      'disabled:cursor-not-allowed disabled:opacity-50',
      size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-[13px]',
      variants[variant],
      className
    )}
    {...rest}
  >
    {loading && <Loader2 size={14} className="animate-spin" />}
    {children}
  </button>
))
Button.displayName = 'Button'

/* ----------------------------------------------------------------- alanlar */

const control =
  'w-full rounded-md border border-line bg-surface px-2.5 text-[13px] text-fg placeholder:text-muted/70 ' +
  'focus:border-primary focus:outline-none disabled:bg-surface2 disabled:opacity-70 aria-[invalid=true]:border-danger'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cn(control, 'h-8', className)} {...p} />
))
Input.displayName = 'Input'

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, ...p }, ref) => (
  <select ref={ref} className={cn(control, 'h-8 pr-6', className)} {...p} />
))
Select.displayName = 'Select'

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea ref={ref} className={cn(control, 'min-h-16 py-1.5', className)} {...p} />
))
Textarea.displayName = 'Textarea'

/** Etiket + alan + doğrulama mesajı. */
export function Field({
  label, error, hint, required, className, children
}: {
  label: string
  error?: string
  hint?: string
  required?: boolean
  className?: string
  children: (id: string, invalid: boolean) => ReactNode
}) {
  const id = useId()
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={id} className="text-xs font-medium text-muted">
        {label}
        {required && <span className="text-danger"> *</span>}
      </label>
      {children(id, !!error)}
      {error ? (
        <p role="alert" className="text-xs text-danger">{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  )
}

/* -------------------------------------------------------------------- kart */

export function Card({ title, actions, children, className, flush }: {
  title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; flush?: boolean
}) {
  return (
    <section className={cn('rounded-lg border border-line bg-surface', className)}>
      {(title || actions) && (
        <header className="flex min-h-10 items-center justify-between gap-2 border-b border-line px-3.5 py-2">
          <h2 className="text-[13px] font-semibold">{title}</h2>
          <div className="flex items-center gap-2">{actions}</div>
        </header>
      )}
      <div className={flush ? '' : 'p-3.5'}>{children}</div>
    </section>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h1 className="text-lg font-semibold leading-tight">{title}</h1>
        {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </div>
  )
}

/* ------------------------------------------------------------------- rozet */

const tones = {
  neutral: 'bg-surface2 text-muted border-line',
  ok: 'bg-oksoft text-ok border-transparent',
  warn: 'bg-warnsoft text-warn border-transparent',
  danger: 'bg-dangersoft text-danger border-transparent',
  primary: 'bg-primarysoft text-primary border-transparent'
}
export function Badge({ tone = 'neutral', children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center rounded border px-1.5 py-px text-[11px] font-medium whitespace-nowrap', tones[tone])}>
      {children}
    </span>
  )
}

/* ------------------------------------------------------------ durum ekranları */

export function Spinner({ label = 'Yükleniyor…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-muted" role="status">
      <Loader2 size={16} className="animate-spin" /> {label}
    </div>
  )
}

export function EmptyState({ title, text, action, icon }: { title: string; text?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
      <div className="text-muted/70">{icon ?? <Inbox size={32} strokeWidth={1.5} />}</div>
      <p className="text-sm font-medium">{title}</p>
      {text && <p className="max-w-sm text-xs text-muted">{text}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center" role="alert">
      <XCircle size={28} className="text-danger" />
      <p className="text-sm">{message}</p>
      {onRetry && <Button size="sm" onClick={onRetry}>Yeniden dene</Button>}
    </div>
  )
}

export function Banner({ tone = 'danger', children }: { tone?: 'danger' | 'warn' | 'ok'; children: ReactNode }) {
  const cls = { danger: 'bg-dangersoft text-danger', warn: 'bg-warnsoft text-warn', ok: 'bg-oksoft text-ok' }[tone]
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cn('flex items-start gap-2 rounded-md px-3 py-2 text-xs', cls)}>
      <AlertTriangle size={14} className="mt-px shrink-0" />
      <div>{children}</div>
    </div>
  )
}

/* ------------------------------------------------------------------ diyalog */

export function Dialog({ open, title, onClose, children, footer, width = 'max-w-2xl' }: {
  open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.activeElement as HTMLElement | null
    ref.current?.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea')?.focus()
    return () => {
      window.removeEventListener('keydown', onKey)
      prev?.focus?.()
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/45 p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className={cn('my-auto w-full rounded-lg border border-line bg-surface shadow-xl', width)}>
        <header className="flex items-center justify-between border-b border-line px-4 py-2.5">
          <h2 className="text-sm font-semibold">{title}</h2>
          <button type="button" aria-label="Kapat" onClick={onClose} className="rounded p-1 text-muted hover:bg-surface2"><X size={16} /></button>
        </header>
        <div className="p-4">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-line bg-surface2 px-4 py-2.5">{footer}</footer>}
      </div>
    </div>
  )
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Onayla', danger, busy, onConfirm, onClose, children }: {
  open: boolean; title: string; message: ReactNode; confirmLabel?: string; danger?: boolean; busy?: boolean
  onConfirm: () => void; onClose: () => void; children?: ReactNode
}) {
  return (
    <Dialog open={open} title={title} onClose={onClose} width="max-w-md"
      footer={<>
        <Button onClick={onClose} disabled={busy}>Vazgeç</Button>
        <Button variant={danger ? 'danger' : 'primary'} loading={busy} onClick={onConfirm}>{confirmLabel}</Button>
      </>}>
      <div className="space-y-3 text-[13px]">
        <div>{message}</div>
        {children}
      </div>
    </Dialog>
  )
}

/* --------------------------------------------------------------- sayfalama */

export function Pagination({ page, pageSize, total, onPage, onPageSize }: {
  page: number; pageSize: number; total: number; onPage: (p: number) => void; onPageSize?: (s: number) => void
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 text-xs text-muted">
      <span className="num">{total === 0 ? 'Kayıt yok' : `${from}–${to} / ${total} kayıt`}</span>
      <div className="flex items-center gap-2">
        {onPageSize && (
          <Select aria-label="Sayfa boyutu" className="!h-7 !w-auto text-xs" value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))}>
            {[10, 25, 50, 100].map((s) => <option key={s} value={s}>{s} / sayfa</option>)}
          </Select>
        )}
        <Button size="sm" variant="ghost" aria-label="Önceki sayfa" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft size={14} /></Button>
        <span className="num">{page} / {pages}</span>
        <Button size="sm" variant="ghost" aria-label="Sonraki sayfa" disabled={page >= pages} onClick={() => onPage(page + 1)}><ChevronRight size={14} /></Button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------- toast */

const toastIcon = { success: CheckCircle2, error: XCircle, warning: AlertTriangle, info: Info }
const toastTone = { success: 'text-ok', error: 'text-danger', warning: 'text-warn', info: 'text-primary' }

export function Toaster() {
  const { toasts, dismiss } = useUi()
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-80 flex-col gap-2" aria-live="polite">
      {toasts.map((t) => {
        const Icon = toastIcon[t.kind]
        return (
          <div key={t.id} className="pointer-events-auto flex items-start gap-2 rounded-md border border-line bg-surface px-3 py-2.5 text-[13px] shadow-lg">
            <Icon size={16} className={cn('mt-px shrink-0', toastTone[t.kind])} />
            <p className="flex-1">{t.message}</p>
            <button type="button" aria-label="Kapat" onClick={() => dismiss(t.id)} className="text-muted hover:text-fg"><X size={14} /></button>
          </div>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------- yardımcılar */

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'danger' | 'warn' }) {
  return (
    <div className="rounded-lg border border-line bg-surface px-3.5 py-2.5">
      <p className="text-xs text-muted">{label}</p>
      <p className={cn('num mt-0.5 text-xl font-semibold leading-tight', tone === 'danger' && 'text-danger', tone === 'warn' && 'text-warn')}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </div>
  )
}

export function DescList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-1.5 text-[13px]">
      {items.map((i) => (
        <div key={i.label} className="contents">
          <dt className="text-muted">{i.label}</dt>
          <dd className="[overflow-wrap:anywhere]">{i.value || <span className="text-muted">—</span>}</dd>
        </div>
      ))}
    </dl>
  )
}
