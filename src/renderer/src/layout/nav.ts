import {
  BarChart3, Boxes, Building2, LayoutDashboard, Receipt, Settings, ShoppingCart, Users, Wallet, type LucideIcon
} from 'lucide-react'

export interface NavItem {
  label: string
  to: string
  soon?: boolean
}
export interface NavGroup {
  label: string
  icon: LucideIcon
  to?: string
  soon?: boolean
  children?: NavItem[]
}

export const NAV: NavGroup[] = [
  { label: 'Ana Sayfa', icon: LayoutDashboard, to: '/dashboard' },
  {
    label: 'Stok Yönetimi', icon: Boxes,
    children: [
      { label: 'Stok Kartları', to: '/stok/kartlar' },
      { label: 'Stok Hareketleri', to: '/stok/hareketler' },
      { label: 'Kategoriler', to: '/stok/kategoriler' },
      { label: 'Markalar', to: '/stok/markalar' },
      { label: 'Birimler', to: '/stok/birimler' },
      { label: 'Depolar', to: '/stok/depolar' }
    ]
  },
  {
    label: 'Cari Yönetimi', icon: Users,
    children: [
      { label: 'Cari Kartlar', to: '/cari/kartlar' },
      { label: 'Müşteriler', to: '/cari/musteriler' },
      { label: 'Tedarikçiler', to: '/cari/tedarikciler' }
    ]
  },
  {
    label: 'Satış Yönetimi', icon: Receipt,
    children: [
      { label: 'Satış Fişleri', to: '/satis/fisler' },
      { label: 'Yeni Satış Fişi', to: '/satis/yeni' }
    ]
  },
  { label: 'Satın Alma Yönetimi', icon: ShoppingCart, to: '/satin-alma', soon: true },
  { label: 'Finans Yönetimi', icon: Wallet, to: '/finans', soon: true },
  { label: 'Raporlar', icon: BarChart3, to: '/raporlar', soon: true },
  { label: 'Ayarlar', icon: Settings, to: '/ayarlar' }
]

export const BrandIcon = Building2

const TITLES: Record<string, string> = {
  dashboard: 'Ana Sayfa', stok: 'Stok Yönetimi', kartlar: 'Kartlar', hareketler: 'Hareketler', kategoriler: 'Kategoriler',
  markalar: 'Markalar', birimler: 'Birimler', depolar: 'Depolar', cari: 'Cari Yönetimi', musteriler: 'Müşteriler',
  tedarikciler: 'Tedarikçiler', satis: 'Satış Yönetimi', 'satin-alma': 'Satın Alma Yönetimi', finans: 'Finans Yönetimi',
  raporlar: 'Raporlar', ayarlar: 'Ayarlar', detay: 'Detay', fisler: 'Satış Fişleri', yeni: 'Yeni Satış Fişi'
}

const PATH_TITLES: Record<string, string> = {
  '/stok/kartlar': 'Stok Kartları', '/stok/hareketler': 'Stok Hareketleri', '/cari/kartlar': 'Cari Kartlar',
  '/satis/fisler': 'Satış Fişleri', '/satis/yeni': 'Yeni Satış Fişi'
}

export function breadcrumbs(pathname: string): { label: string; to?: string }[] {
  const parts = pathname.split('/').filter(Boolean)
  const out: { label: string; to?: string }[] = [{ label: 'Onfitek ERP', to: '/dashboard' }]
  let acc = ''
  parts.forEach((p, i) => {
    acc += `/${p}`
    const isId = /^[0-9a-f-]{20,}$/i.test(p)
    const label = isId ? 'Kayıt' : (PATH_TITLES[acc] ?? TITLES[p] ?? p)
    const navigable = i < parts.length - 1 && !['stok', 'cari', 'detay', 'satis'].includes(p)
    out.push({ label, to: navigable ? acc : undefined })
  })
  return out
}
