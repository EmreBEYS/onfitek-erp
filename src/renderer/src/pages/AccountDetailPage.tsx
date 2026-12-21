import type { ColumnDef } from '@tanstack/react-table'
import { ArrowDownToLine, ArrowLeft, ArrowUpFromLine, Pencil, Plus, Receipt, Undo2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { AccountMovementCreateInput } from '@shared/schemas'
import type { AccountMovementRow, StatementRow } from '@shared/types'
import { AccountFormDialog } from '@/components/AccountFormDialog'
import { AccountMovementDialog } from '@/components/AccountMovementDialog'
import { DataTable } from '@/components/DataTable'
import { ExportMenu } from '@/components/ExportMenu'
import { Badge, Banner, Button, Card, ConfirmDialog, DescList, EmptyState, ErrorState, Input, PageHeader, Pagination, Spinner, Stat } from '@/components/ui'
import { call, errorMessage } from '@/lib/api'
import { accountMovementLabels, balanceLabel, dayEndIso, dayStartIso, formatDate, formatMoney, kindLabels } from '@/lib/format'
import { useNewShortcut } from '@/lib/hooks'
import { useAsync } from '@/lib/useAsync'
import { toast } from '@/store/ui'

type Tab = 'hareketler' | 'ekstre'

export function AccountDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const acc = useAsync(() => call('accounts.get', { id }), [id])
  const [tab, setTab] = useState<Tab>('hareketler')
  const [page, setPage] = useState(1)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const moves = useAsync(() => call('accounts.movements', { accountId: id, page, pageSize: 25 }), [id, page])
  const statement = useAsync(() => call('accounts.statement', { accountId: id, from: dayStartIso(from), to: dayEndIso(to) }), [id, from, to])
  const [edit, setEdit] = useState(false)
  const [dialog, setDialog] = useState<{ open: boolean; type: AccountMovementCreateInput['type'] }>({ open: false, type: 'debit' })
  const [cancel, setCancel] = useState<AccountMovementRow | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  useNewShortcut(() => setDialog({ open: true, type: acc.data?.kind === 'supplier' ? 'payment' : 'collection' }))

  const reload = () => { acc.reload(); moves.reload(); statement.reload() }

  const moveCols = useMemo<ColumnDef<AccountMovementRow>[]>(() => [
    { header: 'Hareket no', cell: ({ row: { original: m } }) => <span className="font-medium">{m.movementNo}</span> },
    { header: 'Tarih', cell: ({ row: { original: m } }) => formatDate(m.movementDate) },
    { header: 'Tür', cell: ({ row: { original: m } }) => <span className="inline-flex gap-1.5"><Badge tone={m.type === 'reversal' ? 'warn' : 'neutral'}>{accountMovementLabels[m.type]}</Badge>{m.reversedById && <Badge tone="warn">İptal edildi</Badge>}</span> },
    { header: 'Vade', cell: ({ row: { original: m } }) => (m.dueDate ? formatDate(m.dueDate) : <span className="text-muted">—</span>) },
    { header: 'Açıklama', meta: { className: 'max-w-64 truncate text-muted' }, cell: ({ row: { original: m } }) => <span title={m.description}>{m.description}</span> },
    { header: 'Borç', meta: { align: 'right' }, cell: ({ row: { original: m } }) => (m.debitMinor ? formatMoney(m.debitMinor, m.currency) : '') },
    { header: 'Alacak', meta: { align: 'right' }, cell: ({ row: { original: m } }) => (m.creditMinor ? formatMoney(m.creditMinor, m.currency) : '') },
    { header: '', id: 'a', meta: { align: 'right' }, cell: ({ row: { original: m } }) => m.sourceType === 'sales'
      ? <Link className="text-xs text-primary hover:underline" title="Satış fişine bağlı hareket; iptal fişten yapılır" to={`/satis/fisler/${m.sourceId}`}>{m.sourceNo}</Link>
      : !m.reversalOf && !m.reversedById
        ? <Button size="sm" variant="ghost" onClick={() => { setCancel(m); setReason('') }}><Undo2 size={13} /> İptal</Button> : null }
  ], [])

  const stmtCols = useMemo<ColumnDef<StatementRow>[]>(() => [
    { header: 'Tarih', cell: ({ row: { original: m } }) => formatDate(m.movementDate) },
    { header: 'Hareket no', cell: ({ row: { original: m } }) => m.movementNo },
    { header: 'Tür', cell: ({ row: { original: m } }) => accountMovementLabels[m.type] },
    { header: 'Açıklama', meta: { className: 'text-muted' }, cell: ({ row: { original: m } }) => m.description },
    { header: 'Borç', meta: { align: 'right' }, cell: ({ row: { original: m } }) => (m.debitMinor ? formatMoney(m.debitMinor) : '') },
    { header: 'Alacak', meta: { align: 'right' }, cell: ({ row: { original: m } }) => (m.creditMinor ? formatMoney(m.creditMinor) : '') },
    { header: 'Bakiye', meta: { align: 'right' }, cell: ({ row: { original: m } }) => <span className="font-medium">{formatMoney(Math.abs(m.balanceMinor))} <span className="text-xs text-muted">{m.balanceMinor ? balanceLabel(m.balanceMinor) : ''}</span></span> }
  ], [])

  async function doCancel() {
    if (!cancel) return
    setBusy(true)
    try {
      const r = await call('accounts.cancelMovement', { id: cancel.id, description: reason })
      toast.success(`${cancel.movementNo} iptal edildi (ters kayıt: ${r.movementNo})`)
      setCancel(null)
      reload()
    } catch (e) { toast.error(errorMessage(e)) } finally { setBusy(false) }
  }

  if (acc.loading && !acc.data) return <Spinner />
  if (acc.error || !acc.data) return <ErrorState message={acc.error ?? 'Cari kart bulunamadı'} onRetry={acc.reload} />
  const a = acc.data
  const s = statement.data

  return (
    <>
      <PageHeader title={`${a.code} — ${a.title}`} subtitle={kindLabels[a.kind]}
        actions={<>
          <Link to={a.kind === 'supplier' ? '/cari/tedarikciler' : a.kind === 'customer' ? '/cari/musteriler' : '/cari/kartlar'}><Button><ArrowLeft size={14} /> Listeye dön</Button></Link>
          <Button onClick={() => setEdit(true)}><Pencil size={14} /> Düzenle</Button>
          {a.kind !== 'supplier' && <Button disabled={!a.active} onClick={() => navigate(`/satis/yeni?cari=${a.id}`)}><Receipt size={14} /> Satış fişi</Button>}
          {a.kind !== 'supplier' && <Button variant="primary" disabled={!a.active} onClick={() => setDialog({ open: true, type: 'collection' })} title="Ctrl+N"><ArrowDownToLine size={14} /> Tahsilat</Button>}
          {a.kind !== 'customer' && <Button variant="primary" disabled={!a.active} onClick={() => setDialog({ open: true, type: 'payment' })}><ArrowUpFromLine size={14} /> Ödeme</Button>}
          <Button disabled={!a.active} onClick={() => setDialog({ open: true, type: 'debit' })}><Plus size={14} /> Borç / alacak kaydı</Button>
        </>} />
      {a.riskExceeded && <div className="mb-3"><Banner tone="danger">Risk limiti aşıldı: bakiye {formatMoney(a.balanceMinor, a.currency)}, limit {formatMoney(a.riskLimitMinor, a.currency)}.</Banner></div>}
      {!a.active && <div className="mb-3"><Banner tone="warn">Bu cari pasif; yeni hareket girilemez.</Banner></div>}
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={`Bakiye (${a.currency})`} value={formatMoney(Math.abs(a.balanceMinor), a.currency)} sub={a.balanceMinor > 0 ? 'Borçlu — cari bize borçlu' : a.balanceMinor < 0 ? 'Alacaklı — biz cariye borçluyuz' : 'Bakiye kapalı'} tone={a.riskExceeded ? 'danger' : undefined} />
        <Stat label="Toplam borç" value={formatMoney(a.debitMinor, a.currency)} />
        <Stat label="Toplam alacak" value={formatMoney(a.creditMinor, a.currency)} />
        <Stat label="Risk limiti" value={a.riskLimitMinor ? formatMoney(a.riskLimitMinor, a.currency) : 'Limitsiz'} sub={a.paymentTermDays ? `Vade: ${a.paymentTermDays} gün` : undefined} />
      </div>
      <div className="mb-3 grid gap-3 xl:grid-cols-2">
        <Card title="Cari bilgileri">
          <DescList items={[
            { label: 'Kişi tipi', value: a.partyType === 'corporate' ? 'Kurumsal' : 'Bireysel' }, { label: 'Vergi no / dairesi', value: [a.taxNumber, a.taxOffice].filter(Boolean).join(' / ') },
            { label: 'T.C. kimlik no', value: a.nationalId }, { label: 'Yetkili', value: a.contactPerson }, { label: 'Telefon', value: a.phone }, { label: 'E-posta', value: a.email },
            { label: 'Konum', value: [a.district, a.city].filter(Boolean).join(' / ') }, { label: 'Adres', value: a.address }, { label: 'IBAN', value: a.iban }, { label: 'Açıklama', value: a.description }]} />
        </Card>
        <Card title="Bakiye yönü nasıl okunur?">
          <ul className="list-disc space-y-1.5 pl-4 text-[13px] text-muted">
            <li><b className="text-fg">Borç</b>: cari bize borçlanır (satış, yaptığımız ödeme) → bakiye artar.</li>
            <li><b className="text-fg">Alacak</b>: tahsilat ya da alışla cari alacaklanır → bakiye azalır.</li>
            <li>Bakiye = toplam borç − toplam alacak. <b className="text-fg">Borçlu</b>: cari bize borçlu · <b className="text-fg">Alacaklı</b>: biz cariye borçluyuz.</li>
            <li>Tutarlar yalnızca bu carinin para biriminde ({a.currency}) tutulur.</li>
          </ul>
        </Card>
      </div>

      <div className="mb-2 flex gap-1 border-b border-line" role="tablist">
        {(['hareketler', 'ekstre'] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} type="button" onClick={() => setTab(t)}
            className={`-mb-px border-b-2 px-3 py-1.5 text-[13px] font-medium ${tab === t ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-fg'}`}>
            {t === 'hareketler' ? `Cari hareketler (${moves.data?.total ?? 0})` : 'Hesap ekstresi'}
          </button>))}
      </div>

      {tab === 'hareketler' ? (
        <Card flush>
          {moves.error ? <ErrorState message={moves.error} onRetry={moves.reload} /> : (<>
            <DataTable data={moves.data?.items ?? []} columns={moveCols} loading={moves.loading} empty={<EmptyState title="Henüz cari hareket yok" text="Borç, alacak, tahsilat veya ödeme kaydı girdiğinizde burada listelenir." />} />
            <Pagination page={page} pageSize={25} total={moves.data?.total ?? 0} onPage={setPage} />
          </>)}
        </Card>
      ) : (
        <Card flush title="Cari hesap ekstresi" actions={
          <>
            <label className="flex items-center gap-1.5 text-xs text-muted">Başlangıç <Input type="date" className="!w-36" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
            <label className="flex items-center gap-1.5 text-xs text-muted">Bitiş <Input type="date" className="!w-36" value={to} onChange={(e) => setTo(e.target.value)} /></label>
            <ExportMenu build={(format) => ({ dataset: 'statement', format, statement: { accountId: a.id, from: dayStartIso(from), to: dayEndIso(to) } })} />
          </>}>
          {statement.error ? <ErrorState message={statement.error} onRetry={statement.reload} /> : s && (<>
            <div className="flex flex-wrap gap-x-8 gap-y-1 border-b border-line bg-surface2 px-3.5 py-2 text-[13px]">
              <span>Devir bakiyesi: <b className="num">{formatMoney(Math.abs(s.carriedBalanceMinor), a.currency)}</b> <span className="text-xs text-muted">{s.carriedBalanceMinor ? balanceLabel(s.carriedBalanceMinor) : ''}</span></span>
              <span>Toplam borç: <b className="num">{formatMoney(s.totalDebitMinor, a.currency)}</b></span>
              <span>Toplam alacak: <b className="num">{formatMoney(s.totalCreditMinor, a.currency)}</b></span>
              <span>Kapanış bakiyesi: <b className="num">{formatMoney(Math.abs(s.closingBalanceMinor), a.currency)}</b> <span className="text-xs text-muted">{s.closingBalanceMinor ? balanceLabel(s.closingBalanceMinor) : ''}</span></span>
            </div>
            <DataTable data={s.rows} columns={stmtCols} loading={statement.loading} empty={<EmptyState title="Bu dönemde hareket yok" />} />
          </>)}
        </Card>
      )}

      <AccountFormDialog open={edit} account={a} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); reload() }} />
      <AccountMovementDialog open={dialog.open} account={a} defaultType={dialog.type} onClose={() => setDialog({ ...dialog, open: false })} onSaved={() => { setDialog({ ...dialog, open: false }); reload() }} />
      <ConfirmDialog open={!!cancel} title="Cari hareketi iptal et" danger confirmLabel="İptal et" busy={busy} onClose={() => setCancel(null)} onConfirm={() => void doCancel()}
        message={cancel && <><b>{cancel.movementNo}</b> için ters kayıt oluşturulacak. Hareket silinmez ve tekrar iptal edilemez.</>}>
        <Input placeholder="İptal gerekçesi (isteğe bağlı)" aria-label="İptal gerekçesi" value={reason} onChange={(e) => setReason(e.target.value)} />
      </ConfirmDialog>
    </>
  )
}
