import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Link, useNavigate } from 'react-router-dom'
import { Boxes } from 'lucide-react'
import { call } from '@/lib/api'
import { formatDateTime, formatMoney, formatQty, movementTypeLabels } from '@/lib/format'
import { useAsync } from '@/lib/useAsync'
import { Badge, Card, EmptyState, ErrorState, PageHeader, Spinner, Stat } from '@/components/ui'

export function DashboardPage() {
  const { data, loading, error, reload } = useAsync(() => call('dashboard.get'), [])
  const navigate = useNavigate()
  if (loading && !data) return <Spinner />
  if (error || !data) return <ErrorState message={error ?? 'Veriler okunamadı'} onRetry={reload} />

  const hasFlow = data.flow.some((f) => f.inMinor > 0 || f.outMinor > 0)
  const chart = data.flow.map((f) => ({
    gun: new Date(f.day + 'T12:00:00').toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' }),
    Giriş: f.inMinor / 100,
    Çıkış: f.outMinor / 100
  }))

  return (
    <>
      <PageHeader title="Ana Sayfa" subtitle="Veriler yerel veritabanındaki kayıtlardan hesaplanır" />
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Stat label="Toplam ürün" value={data.productCount} sub="Aktif stok kartı" />
        <Stat label="Toplam müşteri" value={data.customerCount} sub="Aktif cari" />
        <Stat label="Toplam tedarikçi" value={data.supplierCount} sub="Aktif cari" />
        <Stat label="Kritik stok" value={data.criticalCount} tone={data.criticalCount > 0 ? 'danger' : undefined} sub="Minimum seviye ve altı" />
        <div className="col-span-2 xl:col-span-2">
          <Stat label="Toplam stok maliyeti" value={formatMoney(data.stockCostMinor, data.currency)} sub="Hareketli ağırlıklı ortalama" />
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-5">
        <Card title="Stok giriş ve çıkışları (son 14 gün, maliyet tutarı)" className="xl:col-span-3">
          {hasFlow ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="gun" tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={{ stroke: 'var(--line)' }} />
                  <YAxis tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} width={60} />
                  <Tooltip formatter={(v) => formatMoney(Math.round(Number(v) * 100), data.currency)} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 6, fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Giriş" fill="var(--primary)" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Çıkış" fill="#e08a1e" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState title="Gösterilecek hareket yok" text="Son 14 günde stok girişi veya çıkışı kaydedildiğinde grafik burada görünür." />
          )}
        </Card>

        <Card title="Kritik stok listesi" className="xl:col-span-2" flush
          actions={data.criticalCount > 0 ? <Link className="text-xs text-primary hover:underline" to="/stok/kartlar?critical=1">Tümü ({data.criticalCount})</Link> : undefined}>
          {data.criticalProducts.length === 0 ? (
            <EmptyState title="Kritik stok yok" text="Minimum stok seviyesi tanımlı ürünlerden seviyesinin altına inenler burada listelenir." />
          ) : (
            <table className="w-full text-[13px]">
              <thead><tr className="border-b border-line bg-surface2 text-xs text-muted">
                <th className="h-8 px-3 text-left font-semibold">Ürün</th><th className="px-3 text-right font-semibold">Stok</th><th className="px-3 text-right font-semibold">Minimum</th>
              </tr></thead>
              <tbody>
                {data.criticalProducts.map((p) => (
                  <tr key={p.id} className="cursor-pointer border-b border-line/70 last:border-0 hover:bg-primarysoft/60" onClick={() => navigate(`/stok/kartlar/${p.id}`)}>
                    <td className="h-9 px-3"><span className="font-medium">{p.code}</span> <span className="text-muted">{p.name}</span></td>
                    <td className="num px-3 text-right font-medium text-danger">{formatQty(p.stockMilli)} {p.unitName}</td>
                    <td className="num px-3 text-right text-muted">{formatQty(p.minStockMilli)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card title="Son stok hareketleri" className="xl:col-span-5" flush
          actions={<Link className="text-xs text-primary hover:underline" to="/stok/hareketler">Tüm hareketler</Link>}>
          {data.recentMovements.length === 0 ? (
            <EmptyState icon={<Boxes size={32} strokeWidth={1.5} />} title="Henüz stok hareketi yok" text="Stok kartı oluşturup açılış stoğu ya da giriş hareketi kaydettiğinizde burada görünür."
              action={<Link className="text-xs text-primary hover:underline" to="/stok/kartlar">Stok kartlarına git</Link>} />
          ) : (
            <table className="w-full text-[13px]">
              <thead><tr className="border-b border-line bg-surface2 text-xs text-muted">
                {['Hareket no', 'Tarih', 'Tür', 'Ürün', 'Depo', 'Miktar'].map((h, i) => <th key={h} className={`h-8 px-3 font-semibold ${i === 5 ? 'text-right' : 'text-left'}`}>{h}</th>)}
              </tr></thead>
              <tbody>
                {data.recentMovements.map((m) => (
                  <tr key={m.id} className="border-b border-line/70 last:border-0">
                    <td className="h-9 px-3 font-medium">{m.movementNo}</td>
                    <td className="px-3 text-muted">{formatDateTime(m.movementDate)}</td>
                    <td className="px-3"><Badge tone={m.reversalOf ? 'warn' : 'neutral'}>{m.reversalOf ? 'İptal' : movementTypeLabels[m.type]}</Badge></td>
                    <td className="px-3">{m.productCode} <span className="text-muted">{m.productName}</span></td>
                    <td className="px-3 text-muted">{[m.sourceWarehouseName, m.targetWarehouseName].filter(Boolean).join(' → ')}</td>
                    <td className="num px-3 text-right">{formatQty(m.quantityMilli)} {m.unitName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </>
  )
}
