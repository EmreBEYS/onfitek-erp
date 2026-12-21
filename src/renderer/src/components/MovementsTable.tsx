import type { ColumnDef } from '@tanstack/react-table'
import { Undo2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { MovementRow } from '@shared/types'
import { call, errorMessage } from '@/lib/api'
import { formatDateTime, formatMoney, formatQty, movementTypeLabels } from '@/lib/format'
import { toast } from '@/store/ui'
import { DataTable } from './DataTable'
import { Badge, Button, ConfirmDialog, EmptyState, Input } from './ui'

const tone = (m: MovementRow) => (m.reversalOf ? 'warn' : m.type === 'out' || m.type === 'count_out' ? 'danger' : m.type === 'transfer' ? 'primary' : 'ok')

/** Hareket listesi + iptal akışı. Hem Stok Hareketleri ekranında hem ürün detayında kullanılır. */
export function MovementsTable({ rows, loading, showProduct = true, onChanged }: {
  rows: MovementRow[]; loading?: boolean; showProduct?: boolean; onChanged: () => void
}) {
  const [target, setTarget] = useState<MovementRow | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  const columns = useMemo<ColumnDef<MovementRow>[]>(() => [
    { header: 'Hareket no', cell: ({ row: { original: m } }) => <span className="font-medium">{m.movementNo}</span> },
    { header: 'Tarih', cell: ({ row: { original: m } }) => <span className="text-muted">{formatDateTime(m.movementDate)}</span> },
    { header: 'Tür', cell: ({ row: { original: m } }) => (
      <span className="inline-flex items-center gap-1.5">
        <Badge tone={tone(m)}>{m.reversalOf ? 'İptal hareketi' : movementTypeLabels[m.type]}</Badge>
        {m.reversedById && <Badge tone="warn">İptal edildi</Badge>}
      </span>) },
    ...(showProduct ? [{ header: 'Ürün', meta: { className: 'max-w-52 truncate' }, cell: ({ row: { original: m } }) => <span title={m.productName}><span className="font-medium">{m.productCode}</span> <span className="text-muted">{m.productName}</span></span> } as ColumnDef<MovementRow>] : []),
    { header: 'Kaynak depo', cell: ({ row: { original: m } }) => m.sourceWarehouseName || <span className="text-muted">—</span> },
    { header: 'Hedef depo', cell: ({ row: { original: m } }) => m.targetWarehouseName || <span className="text-muted">—</span> },
    { header: 'Miktar', meta: { align: 'right' }, cell: ({ row: { original: m } }) => `${formatQty(m.quantityMilli)} ${m.unitName}` },
    { header: 'Birim maliyet', meta: { align: 'right' }, cell: ({ row: { original: m } }) => formatMoney(m.unitCostMinor) },
    { header: 'Açıklama', meta: { className: 'max-w-40 truncate text-muted' }, cell: ({ row: { original: m } }) => <span title={m.description}>{m.description}</span> },
    { header: '', id: 'actions', meta: { align: 'right' }, cell: ({ row: { original: m } }) =>
      m.sourceType === 'sales'
        ? <Link className="text-xs text-primary hover:underline" title="Satış fişine bağlı hareket; iptal fişten yapılır" to={`/satis/fisler/${m.sourceId}`}>{m.sourceNo}</Link>
        : !m.reversalOf && !m.reversedById ? <Button size="sm" variant="ghost" title="Hareketi iptal et" onClick={() => { setTarget(m); setReason('') }}><Undo2 size={13} /> İptal</Button> : null }
  ], [showProduct])

  async function cancel() {
    if (!target) return
    setBusy(true)
    try {
      const r = await call('movements.cancel', { id: target.id, description: reason })
      toast.success(`${target.movementNo} iptal edildi (ters hareket: ${r.movementNo})`)
      setTarget(null)
      onChanged()
    } catch (e) {
      toast.error(errorMessage(e))
    } finally { setBusy(false) }
  }

  return (
    <>
      <DataTable data={rows} columns={columns} loading={loading} empty={<EmptyState title="Stok hareketi bulunamadı" text="Seçili filtrelere uyan hareket yok." />} />
      <ConfirmDialog open={!!target} title="Hareketi iptal et" danger confirmLabel="İptal et" busy={busy} onClose={() => setTarget(null)} onConfirm={() => void cancel()}
        message={target && <>
          <b>{target.movementNo}</b> numaralı {(movementTypeLabels[target.type] ?? "").toLowerCase()} hareketi için ters hareket oluşturulacak.
          Hareket silinmez, geçmişte kalır ve tekrar iptal edilemez.
        </>}>
        <Input placeholder="İptal gerekçesi (isteğe bağlı)" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="İptal gerekçesi" />
      </ConfirmDialog>
    </>
  )
}
