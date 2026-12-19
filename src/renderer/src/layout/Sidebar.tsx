import { ChevronDown, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { cn } from '@/lib/cn'
import { useUi } from '@/store/ui'
import { NAV, BrandIcon } from './nav'

const SOON = <span className="ml-auto rounded bg-sidebarhover px-1.5 py-px text-[10px] text-sidebarfg/80">Yakında</span>

export function Sidebar({ version }: { version: string }) {
  const { sidebarCollapsed: collapsed, toggleSidebar } = useUi()
  const { pathname } = useLocation()
  const [open, setOpen] = useState<Record<string, boolean>>({})

  const link = ({ isActive }: { isActive: boolean }) =>
    cn('flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] text-sidebarfg hover:bg-sidebarhover hover:text-white',
      isActive && 'bg-primary/20 font-medium text-white')

  return (
    <aside className={cn('flex shrink-0 flex-col bg-sidebar transition-[width] duration-150', collapsed ? 'w-14' : 'w-60')} aria-label="Ana menü">
      <div className="flex h-12 items-center gap-2.5 border-b border-white/10 px-3.5">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-primary text-primaryfg"><BrandIcon size={16} /></span>
        {!collapsed && (
          <div className="leading-tight">
            <p className="text-sm font-semibold tracking-wide text-white">Onfitek ERP</p>
            <p className="text-[10px] text-sidebarfg/70">İşletme Yönetimi</p>
          </div>
        )}
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-2">
        {NAV.map((g) => {
          const Icon = g.icon
          if (!g.children) {
            return (
              <NavLink key={g.label} to={g.to!} className={link} title={collapsed ? g.label : undefined}>
                <Icon size={16} className="shrink-0" />
                {!collapsed && <><span className="truncate">{g.label}</span>{g.soon && SOON}</>}
              </NavLink>
            )
          }
          const active = g.children.some((c) => pathname.startsWith(c.to.split('/').slice(0, 3).join('/')))
          const expanded = open[g.label] ?? active
          return (
            <div key={g.label}>
              <NavLink to={g.children[0]!.to} onClick={(e) => { if (!collapsed) { e.preventDefault(); setOpen({ ...open, [g.label]: !expanded }) } }}
                className={cn('flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] text-sidebarfg hover:bg-sidebarhover hover:text-white', active && 'text-white')}
                title={collapsed ? g.label : undefined} aria-expanded={!collapsed ? expanded : undefined}>
                <Icon size={16} className="shrink-0" />
                {!collapsed && <>
                  <span className="truncate">{g.label}</span>
                  <ChevronDown size={14} className={cn('ml-auto transition-transform', !expanded && '-rotate-90')} />
                </>}
              </NavLink>
              {!collapsed && expanded && (
                <div className="mt-0.5 mb-1 ml-[18px] space-y-0.5 border-l border-white/10 pl-2.5">
                  {g.children.map((c) => (
                    <NavLink key={c.to} to={c.to} className={link}>
                      <span className="truncate">{c.label}</span>
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </nav>
      <div className="flex items-center justify-between border-t border-white/10 px-3 py-2">
        {!collapsed && <span className="text-[11px] text-sidebarfg/60">v{version}</span>}
        <button type="button" onClick={toggleSidebar} aria-label={collapsed ? 'Menüyü genişlet' : 'Menüyü daralt'} title="Menüyü daralt/genişlet (Ctrl+B)"
          className="rounded p-1 text-sidebarfg hover:bg-sidebarhover hover:text-white">
          {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </button>
      </div>
    </aside>
  )
}
