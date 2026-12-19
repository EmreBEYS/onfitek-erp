import type { ColumnDef } from '@tanstack/react-table'
import { Ban, CheckCircle2, Pencil, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { AccountKind, AccountListQuery } from '@shared/schemas'
import type { AccountRow } from '@shared/types'
import { AccountFormDialog } from '@/components/AccountFormDialog'
import { DataTable, type SortState } from '@/components/DataTable'
import { ExportMenu } from '@/components/ExportMenu'
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Input, PageHeader, Pagination, Select } from '@/components/ui'
import { call, errorMessage } from '@/lib/api'
import { balanceLabel, formatMoney, kindLabels } from '@/lib/format'
import { useNewShortcut } from '@/lib/hooks'
import { useAsync, useDebounced } from '@/lib/useAsync'
import { toast } from '@/store/ui'

const TITLES = { all: 'Cari Kartlar', customer: 'Müşteriler', supplier: 'Tedarikçiler' }

export function AccountsPage({ kind }: { kind: 'all' | 'customer' | 'supplier' }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [city, setCity] = useState('')
  const [kindFilter, setKindFilter] = useState<'all' | AccountKind>('all')
  const [status, setStatus] = useState<'all' | 'active' | 'passive'>('active')
  const [risk, setRisk] = useState(false)
  const [sort, setSort] = useState<SortState>({ by: 'code', dir: 'asc' })
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [form, setForm] = useState<{ open: boolean; account: AccountRow | null }>({ open: false, account: null })
  const [toggle, setToggle] = useState<AccountRow | null>(null)
  const [busy, setBusy] = useState(false)
  const dq = useDebounced(q)
  const dcity = useDebounced(city)
  useNewShortcut(() => setForm({ open: true, account: null }))

  const effectiveKind = kind !== 'all' ? kind : kindFilter
  const query: AccountListQuery = useMemo(() => ({
    q: dq || undefined, city: dcity || undefined, kind: effectiveKind, status, riskExceededOnly: risk || undefined,
    sortBy: sort.by as AccountListQuery['sortBy'], sortDir: sort.dir, page, pageSize
  }), [dq, dcity, effectiveKind, status, risk, sort, page, pageSize])
  const list = useAsync(() => call('accounts.list', query), [JSON.stringify(query)])
  const filtered = !!(dq || dcity || risk || status !== 'active' || (kind === 'all' && kindFilter !== 'all'))
  const defaultKind: AccountKind = kind === 'supplier' ? 'supplier' : 'customer'

  const columns = useMemo<ColumnDef<AccountRow>[]>(() => [
    { header: 'Cari kodu', meta: { sortKey: 'code' }, cell: ({ row: { original: a } }) => <span className="font-medium">{a.code}</span> },
    { header: 'Unvan / ad soyad', meta: { sortKey: 'title' }, cell: ({ row: { original: a } }) => <span>{a.title}{a.contactPerson && <span className="text-muted"> · {a.contactPerson}</span>}</span> },
    { header: 'Tür', cell: ({ row: { original: a } }) => <Badge tone={a.kind === 'customer' ? 'primary' : a.kind === 'supplier' ? 'warn' : 'neutral'}>{kindLabels[a.kind]}</Badge> },
    { header: 'İl', meta: { sortKey: 'city' }, cell: ({ row: { original: a } }) => a.city || <span className="text-muted">—</span> },
    { header: 'Telefon', cell: ({ row: { original: a } }) => a.phone || <span className="text-muted">—</span> },
    { header: 'Bakiye', meta: { sortKey: 'balance', align: 'right' }, cell: ({ row: { original: a } }) => (
      <span className="inline-flex items-center gap-1.5">
        {a.riskExceeded && <Badge tone="danger">Risk limiti aşıldı</Badge>}
        <span className={a.balanceMinor > 0 ? 'text-ok' : a.balanceMinor < 0 ? 'text-warn' : 'text-muted'}>
          {formatMoney(Math.abs(a.balanceMinor), a.currency)} {a.balanceMinor !== 0 && <span className="text-xs">({balanceLabel(a.balanceMinor)})</span>}
        </span>
      </span>) },
    { header: 'Durum', meta: { align: 'center' }, cell: ({ row: { original: a } }) => <Badge tone={a.active ? 'ok' : 'neutral'}>{a.active ? 'Aktif' : 'Pasif'}</Badge> },
    { header: '', id: 'actions', meta: { align: 'right' }, cell: ({ row: { original: a } }) => (
      <span className="inline-flex gap-1" onClick={(e) => e.stopPropagation()}>
        <Button size="sm" variant="ghost" aria-label={`${a.code} düzenle`} title="Düzenle" onClick={() => setForm({ open: true, account: a })}><Pencil size={13} /></Button>
        <Button size="sm" variant="ghost" aria-label={a.active ? 'Pasife al' : 'Aktifleştir'} title={a.active ? 'Pasife al' : 'Aktifleştir'} onClick={() => setToggle(a)}>{a.active ? <Ban size={13} /> : <CheckCircle2 size={13} />}</Button>
      </span>) }
  ], [])

  async function confirmToggle() {
    if (!toggle) return
    setBusy(true)
    try {
      await call('accounts.setActive', { id: toggle.id, active: !toggle.active })
      toast.success(toggle.active ? `${toggle.code} pasife alındı` : `${toggle.code} aktifleştirildi`)
      setToggle(null)
      list.reload()
    } catch (e) { toast.error(errorMessage(e)) } finally { setBusy(false) }
  }

  const noun = kind === 'customer' ? 'müşteri' : kind === 'supplier' ? 'tedarikçi' : 'cari'
  return (
    <>
      <PageHeader title={TITLES[kind]} subtitle="Bakiye = borç − alacak. Pozitif: cari bize borçlu · Negatif: biz cariye borçluyuz. Para birimleri ayrı izlenir."
        actions={<>
          <ExportMenu disabled={!list.data?.total} build={(format) => ({ dataset: 'accounts', format, accounts: { ...query, page: undefined, pageSize: undefined } })} />
          <Button variant="primary" onClick={() => setForm({ open: true, account: null })} title="Ctrl+N"><Plus size={14} /> Yeni {noun}</Button>
        </>} />
      <Card flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <div className="relative w-64">
            <Search size={14} className="pointer-events-none absolute top-2.5 left-2.5 text-muted" />
            <Input aria-label="Cari ara" className="pl-8" placeholder="Kod, unvan, vergi no, telefon…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
          </div>
          <Input aria-label="İl" className="!w-32" placeholder="İl" value={city} onChange={(e) => { setCity(e.target.value); setPage(1) }} />
          {kind === 'all' && (
            <Select aria-label="Cari türü" className="!w-44" value={kindFilter} onChange={(e) => { setKindFilter(e.target.value as typeof kindFilter); setPage(1) }}>
              <option value="all">Tüm türler</option><option value="customer">Müşteriler</option><option value="supplier">Tedarikçiler</option><option value="both">Müşteri ve tedarikçi</option></Select>)}
          <Select aria-label="Durum" className="!w-28" value={status} onChange={(e) => { setStatus(e.target.value as typeof status); setPage(1) }}>
            <option value="active">Aktif</option><option value="passive">Pasif</option><option value="all">Tümü</option></Select>
          <label className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" checked={risk} onChange={(e) => { setRisk(e.target.checked); setPage(1) }} /> Risk limiti aşanlar</label>
          {filtered && <Button size="sm" variant="ghost" onClick={() => { setQ(''); setCity(''); setKindFilter('all'); setStatus('active'); setRisk(false); setPage(1) }}>Filtreleri temizle</Button>}
        </div>
        {list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : (
          <>
            <DataTable data={list.data?.items ?? []} columns={columns} sort={sort} loading={list.loading}
              onSort={(k) => { setSort((s) => (s.by === k ? { by: k, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { by: k, dir: 'asc' })); setPage(1) }}
              onRowClick={(a) => navigate(`/cari/detay/${a.id}`)} rowClass={(a) => (a.active ? undefined : 'opacity-60')}
              empty={filtered ? <EmptyState title={`Aramanıza uyan ${noun} yok`} text="Filtreleri değiştirmeyi veya temizlemeyi deneyin." />
                : <EmptyState title={`Henüz ${noun} kaydı yok`} text="Cari kart oluşturarak borç, alacak, tahsilat ve ödeme takibine başlayın."
                    action={<Button variant="primary" onClick={() => setForm({ open: true, account: null })}><Plus size={14} /> Yeni {noun}</Button>} />} />
            <Pagination page={page} pageSize={pageSize} total={list.data?.total ?? 0} onPage={setPage} onPageSize={(s) => { setPageSize(s); setPage(1) }} />
          </>
        )}
      </Card>
      <AccountFormDialog open={form.open} account={form.account} defaultKind={defaultKind} onClose={() => setForm({ open: false, account: null })}
        onSaved={() => { setForm({ open: false, account: null }); list.reload() }} />
      <ConfirmDialog open={!!toggle} title={toggle?.active ? 'Cariyi pasife al' : 'Cariyi aktifleştir'} busy={busy} danger={toggle?.active} confirmLabel={toggle?.active ? 'Pasife al' : 'Aktifleştir'}
        onClose={() => setToggle(null)} onConfirm={() => void confirmToggle()}
        message={toggle?.active ? <><b>{toggle.title}</b> pasife alınacak. Kayıt ve hareketleri silinmez; yeni hareket girilemez.</> : <><b>{toggle?.title}</b> yeniden aktifleştirilecek.</>} />
    </>
  )
}
