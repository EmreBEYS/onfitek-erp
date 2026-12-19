import { ArrowLeft, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { MovementFormDialog } from '@/components/MovementFormDialog'
import { MovementsTable } from '@/components/MovementsTable'
import { ProductFormDialog } from '@/components/ProductFormDialog'
import { Badge, Button, Card, DescList, ErrorState, PageHeader, Spinner, Stat } from '@/components/ui'
import { call } from '@/lib/api'
import { formatDateTime, formatMoney, formatQty } from '@/lib/format'
import { useNewShortcut } from '@/lib/hooks'
import { useAsync } from '@/lib/useAsync'

export function ProductDetailPage() {
  const { id = '' } = useParams()
  const detail = useAsync(() => call('products.get', { id }), [id])
  const moves = useAsync(() => call('movements.list', { productId: id, pageSize: 100 }), [id])
  const [edit, setEdit] = useState(false)
  const [move, setMove] = useState(false)
  useNewShortcut(() => setMove(true))

  if (detail.loading && !detail.data) return <Spinner />
  if (detail.error || !detail.data) return <ErrorState message={detail.error ?? 'Stok kartı bulunamadı'} onRetry={detail.reload} />
  const p = detail.data
  const reload = () => { detail.reload(); moves.reload() }

  return (
    <>
      <PageHeader title={`${p.code} — ${p.name}`} subtitle={p.categoryName || undefined}
        actions={<>
          <Link to="/stok/kartlar"><Button><ArrowLeft size={14} /> Listeye dön</Button></Link>
          <Button onClick={() => setEdit(true)}><Pencil size={14} /> Düzenle</Button>
          <Button variant="primary" onClick={() => setMove(true)} disabled={!p.active} title={p.active ? 'Ctrl+N' : 'Pasif karta hareket girilemez'}><Plus size={14} /> Stok hareketi</Button>
        </>} />
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Toplam stok" value={`${formatQty(p.stockMilli)} ${p.unitName}`} tone={p.critical ? 'danger' : undefined} sub={p.critical ? 'Kritik seviyede' : undefined} />
        <Stat label="Ortalama maliyet" value={p.stockMilli > 0 ? formatMoney(p.avgCostMinor) : '—'} sub="Hareketli ağırlıklı ortalama" />
        <Stat label="Stok maliyeti" value={formatMoney(p.stockValueMinor)} />
        <Stat label="Satış fiyatı" value={formatMoney(p.salePriceMinor, p.currency)} sub={`KDV %${p.vatRate}`} />
      </div>
      <div className="mb-3 grid gap-3 xl:grid-cols-3">
        <Card title="Kart bilgileri" className="xl:col-span-2">
          <div className="grid gap-x-8 gap-y-1.5 md:grid-cols-2">
            <DescList items={[
              { label: 'Stok kodu', value: p.code }, { label: 'Barkod', value: p.barcode }, { label: 'Kategori', value: p.categoryName },
              { label: 'Marka', value: p.brandName }, { label: 'Model', value: p.model }, { label: 'Birim', value: p.unitName }]} />
            <DescList items={[
              { label: 'Alış fiyatı', value: formatMoney(p.purchasePriceMinor, p.currency) }, { label: 'Minimum stok', value: p.minStockMilli ? `${formatQty(p.minStockMilli)} ${p.unitName}` : '' },
              { label: 'Maksimum stok', value: p.maxStockMilli ? `${formatQty(p.maxStockMilli)} ${p.unitName}` : '' },
              { label: 'Durum', value: <Badge tone={p.active ? 'ok' : 'neutral'}>{p.active ? 'Aktif' : 'Pasif'}</Badge> },
              { label: 'Oluşturulma', value: formatDateTime(p.createdAt) }, { label: 'Güncellenme', value: formatDateTime(p.updatedAt) }]} />
          </div>
          {p.description && <p className="mt-3 border-t border-line pt-2 text-[13px] text-muted">{p.description}</p>}
        </Card>
        <Card title="Depo bakiyeleri" flush>
          <table className="w-full text-[13px]"><tbody>
            {p.balances.map((b) => (
              <tr key={b.warehouseId} className="border-b border-line/70 last:border-0"><td className="h-9 px-3.5">{b.warehouseName}</td>
                <td className={`num px-3.5 text-right ${b.quantityMilli < 0 ? 'text-danger' : ''}`}>{formatQty(b.quantityMilli)} {p.unitName}</td></tr>))}
          </tbody></table>
        </Card>
      </div>
      <Card title={`Hareket geçmişi (${moves.data?.total ?? 0})`} flush>
        {moves.error ? <ErrorState message={moves.error} onRetry={moves.reload} /> :
          <MovementsTable rows={moves.data?.items ?? []} loading={moves.loading} showProduct={false} onChanged={reload} />}
      </Card>
      <ProductFormDialog open={edit} product={p} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); reload() }} />
      <MovementFormDialog open={move} product={p} onClose={() => setMove(false)} onSaved={() => { setMove(false); reload() }} />
    </>
  )
}
