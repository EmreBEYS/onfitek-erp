import type { ColumnDef } from '@tanstack/react-table'
import { ArrowLeft, Plus, Undo2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { SalesLineRow } from '@shared/types'
import { DataTable } from '@/components/DataTable'
import { Badge, Banner, Button, Card, ConfirmDialog, DescList, ErrorState, Input, PageHeader, Spinner, Stat } from '@/components/ui'
import { call, errorMessage } from '@/lib/api'
import { formatDate, formatDateTime, formatDecimal, formatMoney, formatQty } from '@/lib/format'
import { useAsync } from '@/lib/useAsync'
import { toast } from '@/store/ui'

export function SalesDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const doc = useAsync(() => call('sales.get', { id }), [id])
  const [confirm, setConfirm] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const cur = doc.data?.currency ?? 'TRY'

  const columns = useMemo<ColumnDef<SalesLineRow>[]>(() => [
    { header: '#', cell: ({ row: { original: l } }) => <span className="text-muted">{l.lineNo}</span> },
    { header: 'Ürün', meta: { className: 'max-w-64 truncate' }, cell: ({ row: { original: l } }) => <Link className="hover:underline" to={`/stok/kartlar/${l.productId}`} title={l.productName}><span className="font-medium">{l.productCode}</span> <span className="text-muted">{l.productName}</span></Link> },
    { header: 'Depo', cell: ({ row: { original: l } }) => l.warehouseName },
    { header: 'Miktar', meta: { align: 'right' }, cell: ({ row: { original: l } }) => `${formatQty(l.quantityMilli)} ${l.unitName}` },
    { header: 'Birim fiyat', meta: { align: 'right' }, cell: ({ row: { original: l } }) => formatMoney(l.unitPriceMinor, cur) },
    { header: 'İsk. %', meta: { align: 'right' }, cell: ({ row: { original: l } }) => (l.discountBp ? formatDecimal(l.discountBp) : '—') },
    { header: 'Net', meta: { align: 'right' }, cell: ({ row: { original: l } }) => formatMoney(l.netMinor, cur) },
    { header: 'KDV', meta: { align: 'right' }, cell: ({ row: { original: l } }) => <span>{formatMoney(l.vatMinor, cur)} <span className="text-xs text-muted">%{l.vatRate}</span></span> },
    { header: 'Toplam', meta: { align: 'right' }, cell: ({ row: { original: l } }) => <span className="font-medium">{formatMoney(l.totalMinor, cur)}</span> },
    { header: 'Maliyet (TRY)', meta: { align: 'right' }, cell: ({ row: { original: l } }) => <span className="text-muted">{formatMoney(l.costMinor)}</span> },
    { header: 'Stok hareketi', cell: ({ row: { original: l } }) => <span className="text-xs text-muted">{l.stockMovementNo}</span> }
  ], [cur])

  async function cancel() {
    setBusy(true)
    try {
      const d = await call('sales.cancel', { id, reason })
      toast.success(`${d.documentNo} iptal edildi; stok ve cari ters kayıtlarla geri alındı`)
      setConfirm(false)
      doc.reload()
    } catch (e) { toast.error(errorMessage(e)) } finally { setBusy(false) }
  }

  if (doc.loading && !doc.data) return <Spinner />
  if (doc.error || !doc.data) return <ErrorState message={doc.error ?? 'Satış fişi bulunamadı'} onRetry={doc.reload} />
  const d = doc.data
  const cancelled = d.status === 'cancelled'

  return (
    <>
      <PageHeader title={`Satış Fişi ${d.documentNo}`} subtitle={`${d.accountCode} — ${d.accountTitle}`}
        actions={<>
          <Link to="/satis/fisler"><Button><ArrowLeft size={14} /> Satış fişleri</Button></Link>
          <Button onClick={() => navigate(`/satis/yeni?cari=${d.accountId}`)}><Plus size={14} /> Bu cariye yeni fiş</Button>
          {!cancelled && <Button variant="danger" onClick={() => { setReason(''); setConfirm(true) }}><Undo2 size={14} /> Fişi iptal et</Button>}
        </>} />
      <div className="mb-3 space-y-2">
        {cancelled
          ? <Banner tone="warn">Bu fiş {formatDateTime(d.cancelledAt)} tarihinde iptal edildi{d.cancelReason ? ` (${d.cancelReason})` : ''}. Stok çıkışları ve cari borç ters kayıtlarla geri alındı.</Banner>
          : <Banner tone="ok">Onaylı satış fişi. Bu belge mali belge (fatura) değildir; resmî fatura ilerleyen sürümde eklenecektir.</Banner>}
      </div>
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={`Genel toplam (${d.currency})`} value={formatMoney(d.totalMinor, d.currency)} sub={<Badge tone={cancelled ? 'warn' : 'ok'}>{cancelled ? 'İptal' : 'Onaylı'}</Badge>} />
        <Stat label="Net (KDV hariç)" value={formatMoney(d.netMinor, d.currency)} sub={d.discountMinor ? `İskonto: ${formatMoney(d.discountMinor, d.currency)}` : undefined} />
        <Stat label="KDV" value={formatMoney(d.vatMinor, d.currency)} />
        <Stat label="Brüt kâr" value={d.profitMinor === null ? '—' : formatMoney(d.profitMinor)}
          sub={d.profitMinor === null ? 'Belge TRY değil; maliyet TRY tutulduğu için hesaplanmaz' : `Maliyet: ${formatMoney(d.costMinor)}`}
          tone={d.profitMinor !== null && d.profitMinor < 0 ? 'danger' : undefined} />
      </div>
      <Card title="Belge bilgileri" className="mb-3">
        <DescList items={[
          { label: 'Müşteri', value: <Link className="text-primary hover:underline" to={`/cari/detay/${d.accountId}`}>{d.accountCode} — {d.accountTitle}</Link> },
          { label: 'Belge tarihi', value: formatDateTime(d.documentDate) },
          { label: 'Vade tarihi', value: formatDate(d.dueDate) },
          { label: 'Para birimi', value: d.currency },
          { label: 'Cari hareket', value: d.accountMovementNo },
          { label: 'Kayıt zamanı', value: formatDateTime(d.createdAt) },
          { label: 'Açıklama', value: d.notes }
        ]} />
      </Card>
      <Card flush title={`Satırlar (${d.lines.length})`}>
        <DataTable data={d.lines} columns={columns} />
      </Card>
      <ConfirmDialog open={confirm} title="Satış fişini iptal et" danger confirmLabel="İptal et" busy={busy} onClose={() => setConfirm(false)} onConfirm={() => void cancel()}
        message={<><b>{d.documentNo}</b> iptal edilecek: {d.lines.length} stok çıkışı ve {formatMoney(d.totalMinor, d.currency)} cari borç ters kayıtla geri alınır. Fiş silinmez ve tekrar onaylanamaz.</>}>
        <Input placeholder="İptal gerekçesi (isteğe bağlı)" aria-label="İptal gerekçesi" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
      </ConfirmDialog>
    </>
  )
}
