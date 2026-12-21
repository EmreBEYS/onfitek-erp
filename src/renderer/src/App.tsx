import { Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './layout/AppLayout'
import { AccountDetailPage } from './pages/AccountDetailPage'
import { AccountsPage } from './pages/AccountsPage'
import { ComingSoonPage } from './pages/ComingSoonPage'
import { DashboardPage } from './pages/DashboardPage'
import { LookupPage } from './pages/LookupPage'
import { MovementsPage } from './pages/MovementsPage'
import { ProductDetailPage } from './pages/ProductDetailPage'
import { ProductsPage } from './pages/ProductsPage'
import { SalesDetailPage } from './pages/SalesDetailPage'
import { SalesFormPage } from './pages/SalesFormPage'
import { SalesPage } from './pages/SalesPage'
import { SettingsPage } from './pages/SettingsPage'
import { WarehousesPage } from './pages/WarehousesPage'

export function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="stok/kartlar" element={<ProductsPage />} />
        <Route path="stok/kartlar/:id" element={<ProductDetailPage />} />
        <Route path="stok/hareketler" element={<MovementsPage />} />
        <Route path="stok/kategoriler" element={<LookupPage kind="categories" />} />
        <Route path="stok/markalar" element={<LookupPage kind="brands" />} />
        <Route path="stok/birimler" element={<LookupPage kind="units" />} />
        <Route path="stok/depolar" element={<WarehousesPage />} />
        <Route path="cari/kartlar" element={<AccountsPage kind="all" />} />
        <Route path="cari/musteriler" element={<AccountsPage kind="customer" />} />
        <Route path="cari/tedarikciler" element={<AccountsPage kind="supplier" />} />
        <Route path="cari/detay/:id" element={<AccountDetailPage />} />
        <Route path="satis" element={<Navigate to="/satis/fisler" replace />} />
        <Route path="satis/fisler" element={<SalesPage />} />
        <Route path="satis/fisler/:id" element={<SalesDetailPage />} />
        <Route path="satis/yeni" element={<SalesFormPage />} />
        <Route path="satin-alma" element={<ComingSoonPage title="Satın Alma Yönetimi" sprint="00-05" />} />
        <Route path="finans" element={<ComingSoonPage title="Finans Yönetimi" sprint="00-06" />} />
        <Route path="raporlar" element={<ComingSoonPage title="Raporlar" sprint="00-09" />} />
        <Route path="ayarlar" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  )
}
