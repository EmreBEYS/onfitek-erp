import { Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { MovementListQuery } from '@shared/schemas'
import { ExportMenu } from '@/components/ExportMenu'
import { MovementFormDialog } from '@/components/MovementFormDialog'
import { MovementsTable } from '@/components/MovementsTable'
import { Button, Card, ErrorState, Input, PageHeader, Pagination, Select } from '@/components/ui'
import { call } from '@/lib/api'
import { dayEndIso, dayStartIso } from '@/lib/format'
import { useNewShortcut } from '@/lib/hooks'
import { useLookups } from '@/lib/lookups'
import { useAsync, useDebounced } from '@/lib/useAsync'

export function MovementsPage() {
  const { warehouses } = useLookups()
  const [q, setQ] = useState('')
  const [type, setType] = useState('')
  const [warehouseId, setWarehouseId] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [open, setOpen] = useState(false)
  const dq = useDebounced(q)
  useNewShortcut(() => setOpen(true))

  const query: MovementListQuery = useMemo(() => ({
    q: dq || undefined, type: (type || undefined) as MovementListQuery['type'], warehouseId: warehouseId || undefined,
    from: dayStartIso(from), to: dayEndIso(to), page, pageSize
  }), [dq, type, warehouseId, from, to, page, pageSize])
  const list = useAsync(() => call('movements.list', query), [JSON.stringify(query)])
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1) }

  return (
    <>
      <PageHeader title="Stok Hareketleri" subtitle="Bakiyeler bu hareketlerden hesaplanır. Hareketler silinmez; iptal ters hareketle yapılır."
        actions={<>
          <ExportMenu disabled={!list.data?.total} build={(format) => ({ dataset: 'movements', format, movements: { ...query, page: undefined, pageSize: undefined } })} />
          <Button variant="primary" onClick={() => setOpen(true)} title="Ctrl+N"><Plus size={14} /> Yeni hareket</Button>
        </>} />
      <Card flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <div className="relative w-60">
            <Search size={14} className="pointer-events-none absolute top-2.5 left-2.5 text-muted" />
            <Input aria-label="Hareket ara" className="pl-8" placeholder="Ürün, hareket no, açıklama…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
          </div>
          <Select aria-label="Hareket türü" className="!w-40" value={type} onChange={(e) => reset(setType)(e.target.value)}>
            <option value="">Tüm türler</option><option value="opening">Açılış stoğu</option><option value="in">Stok giriş</option><option value="out">Stok çıkış</option>
            <option value="transfer">Transfer</option><option value="count_in">Sayım fazlası</option><option value="count_out">Sayım eksiği</option></Select>
          <Select aria-label="Depo" className="!w-36" value={warehouseId} onChange={(e) => reset(setWarehouseId)(e.target.value)}>
            <option value="">Tüm depolar</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</Select>
          <label className="flex items-center gap-1.5 text-xs text-muted">Başlangıç <Input type="date" className="!w-36" value={from} onChange={(e) => reset(setFrom)(e.target.value)} /></label>
          <label className="flex items-center gap-1.5 text-xs text-muted">Bitiş <Input type="date" className="!w-36" value={to} onChange={(e) => reset(setTo)(e.target.value)} /></label>
          {(q || type || warehouseId || from || to) && <Button size="sm" variant="ghost" onClick={() => { setQ(''); setType(''); setWarehouseId(''); setFrom(''); setTo(''); setPage(1) }}>Temizle</Button>}
        </div>
        {list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : (
          <>
            <MovementsTable rows={list.data?.items ?? []} loading={list.loading} onChanged={list.reload} />
            <Pagination page={page} pageSize={pageSize} total={list.data?.total ?? 0} onPage={setPage} onPageSize={(s) => { setPageSize(s); setPage(1) }} />
          </>
        )}
      </Card>
      <MovementFormDialog open={open} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); list.reload() }} />
    </>
  )
}
