import type { ColumnDef } from '@tanstack/react-table'
import { Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { SalesListQuery } from '@shared/schemas'
import type { SalesDocumentRow } from '@shared/types'
import { DataTable } from '@/components/DataTable'
import { ExportMenu } from '@/components/ExportMenu'
import { Badge, Button, Card, EmptyState, ErrorState, Input, PageHeader, Pagination, Select } from '@/components/ui'
import { call } from '@/lib/api'
import { dayEndIso, dayStartIso, formatDate, formatMoney } from '@/lib/format'
import { useNewShortcut } from '@/lib/hooks'
import { useAsync, useDebounced } from '@/lib/useAsync'

export function SalesPage() {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<'' | 'confirmed' | 'cancelled'>('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const dq = useDebounced(q)
  useNewShortcut(() => navigate('/satis/yeni'))

  const query: SalesListQuery = useMemo(() => ({
    q: dq || undefined, status: status || undefined, from: dayStartIso(from), to: dayEndIso(to), page, pageSize
  }), [dq, status, from, to, page, pageSize])
  const list = useAsync(() => call('sales.list', query), [JSON.stringify(query)])

  const columns = useMemo<ColumnDef<SalesDocumentRow>[]>(() => [
    { header: 'Fiş no', cell: ({ row: { original: d } }) => <span className="font-medium">{d.documentNo}</span> },
    { header: 'Tarih', cell: ({ row: { original: d } }) => formatDate(d.documentDate) },
    { header: 'Vade', cell: ({ row: { original: d } }) => <span className="text-muted">{formatDate(d.dueDate)}</span> },
    { header: 'Müşteri', meta: { className: 'max-w-64 truncate' }, cell: ({ row: { original: d } }) => <span title={d.accountTitle}><span className="font-medium">{d.accountCode}</span> <span className="text-muted">{d.accountTitle}</span></span> },
    { header: 'Satır', meta: { align: 'right' }, cell: ({ row: { original: d } }) => d.lineCount },
    { header: 'Net', meta: { align: 'right' }, cell: ({ row: { original: d } }) => formatMoney(d.netMinor, d.currency) },
    { header: 'KDV', meta: { align: 'right' }, cell: ({ row: { original: d } }) => formatMoney(d.vatMinor, d.currency) },
    { header: 'Toplam', meta: { align: 'right' }, cell: ({ row: { original: d } }) => <span className="font-medium">{formatMoney(d.totalMinor, d.currency)}</span> },
    { header: 'Durum', cell: ({ row: { original: d } }) => d.status === 'cancelled' ? <Badge tone="warn">İptal</Badge> : <Badge tone="ok">Onaylı</Badge> }
  ], [])

  const filtered = !!(q || status || from || to)
  return (
    <>
      <PageHeader title="Satış Fişleri" subtitle="Satış fişi stok çıkışı ve cari borcu birlikte oluşturur; mali belge (fatura) değildir. Fişler silinmez, iptal edilir."
        actions={<>
          <ExportMenu disabled={!list.data?.total} build={(format) => ({ dataset: 'sales', format, sales: { ...query, page: undefined, pageSize: undefined } })} />
          <Button variant="primary" onClick={() => navigate('/satis/yeni')} title="Ctrl+N"><Plus size={14} /> Yeni satış fişi</Button>
        </>} />
      <Card flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <div className="relative w-60">
            <Search size={14} className="pointer-events-none absolute top-2.5 left-2.5 text-muted" />
            <Input aria-label="Satış fişi ara" className="pl-8" placeholder="Fiş no, cari, açıklama…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
          </div>
          <Select aria-label="Durum" className="!w-36" value={status} onChange={(e) => { setStatus(e.target.value as typeof status); setPage(1) }}>
            <option value="">Tüm durumlar</option><option value="confirmed">Onaylı</option><option value="cancelled">İptal</option>
          </Select>
          <label className="flex items-center gap-1.5 text-xs text-muted">Başlangıç <Input type="date" className="!w-36" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1) }} /></label>
          <label className="flex items-center gap-1.5 text-xs text-muted">Bitiş <Input type="date" className="!w-36" value={to} onChange={(e) => { setTo(e.target.value); setPage(1) }} /></label>
          {filtered && <Button size="sm" variant="ghost" onClick={() => { setQ(''); setStatus(''); setFrom(''); setTo(''); setPage(1) }}>Temizle</Button>}
        </div>
        {list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : (
          <>
            <DataTable data={list.data?.items ?? []} columns={columns} loading={list.loading}
              onRowClick={(d) => navigate(`/satis/fisler/${d.id}`)} rowClass={(d) => (d.status === 'cancelled' ? 'text-muted line-through decoration-muted/40' : undefined)}
              empty={filtered
                ? <EmptyState title="Satış fişi bulunamadı" text="Seçili filtrelere uyan fiş yok." />
                : <EmptyState title="Henüz satış fişi yok" text="İlk satış fişini oluşturduğunuzda stok ve cari bakiyeleri birlikte güncellenir."
                    action={<Button variant="primary" onClick={() => navigate('/satis/yeni')}><Plus size={14} /> Yeni satış fişi</Button>} />} />
            <Pagination page={page} pageSize={pageSize} total={list.data?.total ?? 0} onPage={setPage} onPageSize={(s) => { setPageSize(s); setPage(1) }} />
          </>
        )}
      </Card>
    </>
  )
}
