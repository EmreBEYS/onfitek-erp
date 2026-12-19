import { useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import { call } from '@/lib/api'
import { useAsync } from '@/lib/useAsync'
import { useUi } from '@/store/ui'
import { Toaster } from '@/components/ui'
import { Header } from './Header'
import { Sidebar } from './Sidebar'

/** Tema sınıfını <html> üzerine uygular ("system" için işletim sistemi tercihini izler). */
function useApplyTheme() {
  const theme = useUi((s) => s.theme)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => document.documentElement.classList.toggle('dark', theme === 'dark' || (theme === 'system' && mq.matches))
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
}

export function AppLayout() {
  useApplyTheme()
  const toggleSidebar = useUi((s) => s.toggleSidebar)
  const setTheme = useUi((s) => s.setTheme)
  const info = useAsync(() => call('app.info'), [])
  const company = useAsync(() => call('company.get'), [])

  // Kayıtlı tema tercihi veritabanından okunur.
  useEffect(() => {
    call('settings.get').then((s) => setTheme(s.theme)).catch(() => undefined)
  }, [setTheme])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      const k = e.key.toLowerCase()
      if (k === 'k') { e.preventDefault(); window.dispatchEvent(new Event('app:focus-search')) }
      else if (k === 'b') { e.preventDefault(); toggleSidebar() }
      else if (k === 'n' && !e.shiftKey) { e.preventDefault(); window.dispatchEvent(new Event('app:new')) }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('company:changed', company.reload)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('company:changed', company.reload) }
  }, [toggleSidebar, company.reload])

  return (
    <div className="flex h-full">
      <Sidebar version={info.data?.version ?? ''} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header companyName={company.data?.name ?? ''} />
        <main className="min-h-0 flex-1 overflow-y-auto p-4">
          <Outlet />
        </main>
      </div>
      <Toaster />
    </div>
  )
}
