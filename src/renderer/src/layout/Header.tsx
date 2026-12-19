import { Boxes, Monitor, Moon, Search, Sun, User, Users } from 'lucide-react'
import { Fragment, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import type { GlobalSearchResult } from '@shared/types'
import { call, errorMessage } from '@/lib/api'
import { cn } from '@/lib/cn'
import { useDebounced } from '@/lib/useAsync'
import { toast, useUi, type Theme } from '@/store/ui'
import { breadcrumbs } from './nav'

const THEME_ORDER: Theme[] = ['light', 'dark', 'system']
const THEME_ICON = { light: Sun, dark: Moon, system: Monitor }
const THEME_LABEL = { light: 'Açık tema', dark: 'Koyu tema', system: 'Sistem teması' }

export function Header({ companyName }: { companyName: string }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { theme, setTheme } = useUi()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [res, setRes] = useState<GlobalSearchResult | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const dq = useDebounced(q.trim(), 220)

  useEffect(() => {
    if (!dq) return setRes(null)
    let live = true
    call('search.global', { q: dq }).then((r) => live && setRes(r)).catch(() => live && setRes(null))
    return () => { live = false }
  }, [dq])

  useEffect(() => {
    const focus = () => { input.current?.focus(); input.current?.select() }
    window.addEventListener('app:focus-search', focus)
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('mousedown', close)
    return () => { window.removeEventListener('app:focus-search', focus); window.removeEventListener('mousedown', close) }
  }, [])

  async function cycleTheme() {
    const next = THEME_ORDER[(THEME_ORDER.indexOf(theme) + 1) % THEME_ORDER.length]!
    setTheme(next)
    try {
      const cur = await call('settings.get')
      await call('settings.save', { ...cur, theme: next })
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  const go = (to: string) => { setOpen(false); setQ(''); navigate(to) }
  const ThemeIcon = THEME_ICON[theme]
  const crumbs = breadcrumbs(pathname)
  const empty = res && res.products.length === 0 && res.accounts.length === 0

  return (
    <header className="flex h-12 shrink-0 items-center gap-4 border-b border-line bg-surface px-4">
      <nav aria-label="Konum" className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
        {crumbs.map((c, i) => (
          <Fragment key={i}>
            {i > 0 && <span aria-hidden>/</span>}
            {c.to ? <Link to={c.to} className="hover:text-fg">{c.label}</Link>
              : <span className={cn('truncate', i === crumbs.length - 1 && 'font-medium text-fg')}>{c.label}</span>}
          </Fragment>
        ))}
      </nav>

      <div className="relative mx-auto w-full max-w-md" ref={box}>
        <Search size={14} className="pointer-events-none absolute top-2.5 left-2.5 text-muted" />
        <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') { setOpen(false); input.current?.blur() }
            if (e.key === 'Enter' && q.trim()) go(`/stok/kartlar?q=${encodeURIComponent(q.trim())}`)
          }}
          placeholder="Stok kartı veya cari ara…  (Ctrl+K)" aria-label="Genel arama"
          className="h-8 w-full rounded-md border border-line bg-surface2 pr-3 pl-8 text-[13px] placeholder:text-muted/70 focus:border-primary focus:outline-none" />
        {open && dq && (
          <div className="absolute z-40 mt-1 w-full rounded-md border border-line bg-surface py-1 shadow-lg">
            {empty && <p className="px-3 py-2 text-xs text-muted">“{dq}” için sonuç bulunamadı</p>}
            {res && res.products.length > 0 && <p className="px-3 pt-1 text-[11px] font-semibold text-muted uppercase">Stok kartları</p>}
            {res?.products.map((p) => (
              <button key={p.id} type="button" onClick={() => go(`/stok/kartlar/${p.id}`)} className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-surface2">
                <Boxes size={14} className="text-muted" /><span className="font-medium">{p.code}</span><span className="truncate text-muted">{p.name}</span>
              </button>
            ))}
            {res && res.accounts.length > 0 && <p className="px-3 pt-1 text-[11px] font-semibold text-muted uppercase">Cariler</p>}
            {res?.accounts.map((a) => (
              <button key={a.id} type="button" onClick={() => go(`/cari/detay/${a.id}`)} className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-surface2">
                <Users size={14} className="text-muted" /><span className="font-medium">{a.code}</span><span className="truncate text-muted">{a.title}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-3">
        <button type="button" onClick={() => void cycleTheme()} title={`${THEME_LABEL[theme]} — değiştirmek için tıklayın`} aria-label={THEME_LABEL[theme]}
          className="rounded-md p-1.5 text-muted hover:bg-surface2 hover:text-fg"><ThemeIcon size={16} /></button>
        <div className="flex items-center gap-2 border-l border-line pl-3">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-primarysoft text-primary"><User size={14} /></span>
          <div className="hidden leading-tight lg:block">
            <p className="max-w-40 truncate text-xs font-medium">{companyName || 'Firma bilgisi girilmedi'}</p>
            <p className="text-[11px] text-muted">Yerel kullanıcı</p>
          </div>
        </div>
      </div>
    </header>
  )
}
