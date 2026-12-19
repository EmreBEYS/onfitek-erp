import type { ColumnDef } from '@tanstack/react-table'
import { Ban, CheckCircle2, Pencil, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { ProductListQuery } from '@shared/schemas'
import type { ProductRow } from '@shared/types'
import { DataTable, type SortState } from '@/components/DataTable'
import { ExportMenu } from '@/components/ExportMenu'
import { ProductFormDialog } from '@/components/ProductFormDialog'
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Input, PageHeader, Pagination, Select } from '@/components/ui'
import { call, errorMessage } from '@/lib/api'
import { useNewShortcut } from '@/lib/hooks'
import { formatMoney, formatQty } from '@/lib/format'
import { useLookups } from '@/lib/lookups'
import { useAsync, useDebounced } from '@/lib/useAsync'
import { toast } from '@/store/ui'

export function ProductsPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const lookups = useLookups()
  const [q, setQ] = useState(params.get('q') ?? '')
  const [categoryId, setCategoryId] = useState('')
  const [brandId, setBrandId] = useState('')
  const [warehouseId, setWarehouseId] = useState('')
  const [status, setStatus] = useState<'all' | 'active' | 'passive'>('active')
  const [critical, setCritical] = useState(params.get('critical') === '1')
  const [sort, setSort] = useState<SortState>({ by: 'code', dir: 'asc' })
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [form, setForm] = useState<{ open: boolean; product: ProductRow | null }>({ open: false, product: null })
  const [toggle, setToggle] = useState<ProductRow | null>(null)
  const [busy, setBusy] = useState(false)
  const dq = useDebounced(q)

  const query: ProductListQuery = useMemo(() => ({
    q: dq || undefined, categoryId: categoryId || undefined, brandId: brandId || undefined, warehouseId: warehouseId || undefined,
    status, criticalOnly: critical || undefined, sortBy: sort.by as ProductListQuery['sortBy'], sortDir: sort.dir, page, pageSize
  }), [dq, categoryId, brandId, warehouseId, status, critical, sort, page, pageSize])

  const list = useAsync(() => call('products.list', query), [JSON.stringify(query)])
  useNewShortcut(() => setForm({ open: true, product: null }))

  const filtered = !!(dq || categoryId || brandId || warehouseId || critical || status !== 'active')
  const resetPage = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1) }

  const columns = useMemo<ColumnDef<ProductRow>[]>(() => [
    { header: 'Stok kodu', meta: { sortKey: 'code' }, cell: ({ row: { original: p } }) => <span className="font-medium">{p.code}</span> },
    { header: 'Ürün adı', meta: { sortKey: 'name', className: 'max-w-72 truncate' }, cell: ({ row: { original: p } }) => <span>{p.name}{p.model && <span className="text-muted"> · {p.model}</span>}</span> },
    { header: 'Kategori', meta: { sortKey: 'category' }, cell: ({ row: { original: p } }) => p.categoryName || <span className="text-muted">—</span> },
    { header: 'Marka', meta: { sortKey: 'brand' }, cell: ({ row: { original: p } }) => p.brandName || <span className="text-muted">—</span> },
    { header: 'Stok', meta: { sortKey: 'stock', align: 'right' }, cell: ({ row: { original: p } }) => (
      <span className="inline-flex items-center gap-1.5">{p.critical && <Badge tone="danger">Kritik</Badge>}
        <span className={p.stockMilli < 0 ? 'text-danger' : ''}>{formatQty(p.stockMilli)} {p.unitName}</span></span>) },
    { header: 'Ort. maliyet', meta: { align: 'right' }, cell: ({ row: { original: p } }) => p.stockMilli > 0 ? formatMoney(p.avgCostMinor) : <span className="text-muted">—</span> },
    { header: 'Satış fiyatı', meta: { sortKey: 'salePrice', align: 'right' }, cell: ({ row: { original: p } }) => formatMoney(p.salePriceMinor, p.currency) },
    { header: 'Durum', meta: { align: 'center' }, cell: ({ row: { original: p } }) => <Badge tone={p.active ? 'ok' : 'neutral'}>{p.active ? 'Aktif' : 'Pasif'}</Badge> },
    { header: '', id: 'actions', meta: { align: 'right' }, cell: ({ row: { original: p } }) => (
      <span className="inline-flex gap-1" onClick={(e) => e.stopPropagation()}>
        <Button size="sm" variant="ghost" aria-label={`${p.code} düzenle`} title="Düzenle" onClick={() => setForm({ open: true, product: p })}><Pencil size={13} /></Button>
        <Button size="sm" variant="ghost" aria-label={p.active ? 'Pasife al' : 'Aktifleştir'} title={p.active ? 'Pasife al' : 'Aktifleştir'} onClick={() => setToggle(p)}>
          {p.active ? <Ban size={13} /> : <CheckCircle2 size={13} />}</Button>
      </span>) }
  ], [])

  function onSort(key: string) {
    setSort((s) => (s.by === key ? { by: key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { by: key, dir: 'asc' }))
    setPage(1)
  }

  async function confirmToggle() {
    if (!toggle) return
    setBusy(true)
    try {
      await call('products.setActive', { id: toggle.id, active: !toggle.active })
      toast.success(toggle.active ? `${toggle.code} pasife alındı` : `${toggle.code} aktifleştirildi`)
      setToggle(null)
      list.reload()
    } catch (e) { toast.error(errorMessage(e)) } finally { setBusy(false) }
  }

  const page_ = list.data

  return (
    <>
      <PageHeader title="Stok Kartları" subtitle="Ürün tanımları ve hareketlerden hesaplanan stok bakiyeleri"
        actions={<>
          <ExportMenu disabled={!page_?.total} build={(format) => ({ dataset: 'products', format, products: { ...query, page: undefined, pageSize: undefined } })} />
          <Button variant="primary" onClick={() => setForm({ open: true, product: null })} title="Ctrl+N"><Plus size={14} /> Yeni stok kartı</Button>
        </>} />
      <Card flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <div className="relative w-64">
            <Search size={14} className="pointer-events-none absolute top-2.5 left-2.5 text-muted" />
            <Input aria-label="Ürün ara" className="pl-8" placeholder="Kod, ad, barkod, marka…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
          </div>
          <Select aria-label="Kategori" className="!w-40" value={categoryId} onChange={(e) => resetPage(setCategoryId)(e.target.value)}>
            <option value="">Tüm kategoriler</option>{lookups.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          <Select aria-label="Marka" className="!w-36" value={brandId} onChange={(e) => resetPage(setBrandId)(e.target.value)}>
            <option value="">Tüm markalar</option>{lookups.brands.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          <Select aria-label="Depo" className="!w-36" value={warehouseId} onChange={(e) => resetPage(setWarehouseId)(e.target.value)}>
            <option value="">Tüm depolar</option>{lookups.warehouses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          <Select aria-label="Durum" className="!w-28" value={status} onChange={(e) => resetPage(setStatus)(e.target.value as typeof status)}>
            <option value="active">Aktif</option><option value="passive">Pasif</option><option value="all">Tümü</option></Select>
          <label className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" checked={critical} onChange={(e) => resetPage(setCritical)(e.target.checked)} /> Yalnızca kritik stok</label>
          {filtered && <Button size="sm" variant="ghost" onClick={() => { setQ(''); setCategoryId(''); setBrandId(''); setWarehouseId(''); setStatus('active'); setCritical(false); setPage(1) }}>Filtreleri temizle</Button>}
        </div>
        {list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : (
          <>
            <DataTable data={page_?.items ?? []} columns={columns} sort={sort} onSort={onSort} loading={list.loading}
              onRowClick={(p) => navigate(`/stok/kartlar/${p.id}`)} rowClass={(p) => (p.active ? undefined : 'opacity-60')}
              empty={filtered ? <EmptyState title="Aramanıza uyan stok kartı yok" text="Filtreleri değiştirmeyi veya temizlemeyi deneyin." />
                : <EmptyState title="Henüz stok kartı yok" text="İlk ürününüzü oluşturarak başlayın. Stok miktarları daha sonra hareketlerle oluşur."
                    action={<Button variant="primary" onClick={() => setForm({ open: true, product: null })}><Plus size={14} /> Yeni stok kartı</Button>} />} />
            <Pagination page={page} pageSize={pageSize} total={page_?.total ?? 0} onPage={setPage} onPageSize={(s) => { setPageSize(s); setPage(1) }} />
          </>
        )}
      </Card>

      <ProductFormDialog open={form.open} product={form.product} onClose={() => setForm({ open: false, product: null })}
        onSaved={() => { setForm({ open: false, product: null }); list.reload(); lookups.reload() }} />
      <ConfirmDialog open={!!toggle} title={toggle?.active ? 'Stok kartını pasife al' : 'Stok kartını aktifleştir'} busy={busy} onClose={() => setToggle(null)} onConfirm={() => void confirmToggle()}
        confirmLabel={toggle?.active ? 'Pasife al' : 'Aktifleştir'} danger={toggle?.active}
        message={toggle?.active ? <><b>{toggle.code}</b> pasife alınacak. Kayıt silinmez; geçmiş hareketler korunur, yeni hareket girilemez.</> : <><b>{toggle?.code}</b> yeniden aktifleştirilecek.</>} />
    </>
  )
}
