import { zodResolver } from '@hookform/resolvers/zod'
import { Pencil, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { WarehouseSaveSchema, type WarehouseSaveInput } from '@shared/schemas'
import type { Warehouse } from '@shared/types'
import { Badge, Banner, Button, Card, Dialog, EmptyState, ErrorState, Field, Input, PageHeader, Spinner } from '@/components/ui'
import { ApiError, call } from '@/lib/api'
import { useNewShortcut } from '@/lib/hooks'
import { useAsync } from '@/lib/useAsync'
import { toast } from '@/store/ui'

export function WarehousesPage() {
  const list = useAsync(() => call('warehouses.list'), [])
  const [editing, setEditing] = useState<Warehouse | null | 'new'>(null)
  useNewShortcut(() => setEditing('new'))
  return (
    <>
      <PageHeader title="Depolar" actions={<Button variant="primary" onClick={() => setEditing('new')} title="Ctrl+N"><Plus size={14} /> Yeni depo</Button>} />
      <Card flush className="max-w-4xl">
        {list.loading && !list.data ? <Spinner /> : list.error ? <ErrorState message={list.error} onRetry={list.reload} /> :
          list.data!.length === 0 ? <EmptyState title="Henüz depo yok" /> : (
          <table className="w-full text-[13px]">
            <thead><tr className="border-b border-line bg-surface2 text-xs text-muted">
              {['Kod', 'Depo adı', 'Adres'].map((h) => <th key={h} className="h-8 px-3 text-left font-semibold">{h}</th>)}
              <th className="px-3 text-right font-semibold">Hareket</th><th className="px-3 text-center font-semibold">Durum</th><th className="w-12" /></tr></thead>
            <tbody>{list.data!.map((w) => (
              <tr key={w.id} className="border-b border-line/70 last:border-0 hover:bg-primarysoft/60">
                <td className="h-9 px-3 font-medium">{w.code}</td>
                <td className="px-3">{w.name} {w.isDefault && <Badge tone="primary">Varsayılan</Badge>}</td>
                <td className="px-3 text-muted">{w.address}</td><td className="num px-3 text-right">{w.movementCount}</td>
                <td className="px-3 text-center"><Badge tone={w.active ? 'ok' : 'neutral'}>{w.active ? 'Aktif' : 'Pasif'}</Badge></td>
                <td className="px-2 text-right"><Button size="sm" variant="ghost" aria-label={`${w.name} düzenle`} onClick={() => setEditing(w)}><Pencil size={13} /></Button></td>
              </tr>))}</tbody>
          </table>)}
      </Card>
      <WarehouseDialog item={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload() }} />
    </>
  )
}

function WarehouseDialog({ item, onClose, onSaved }: { item: Warehouse | null | 'new'; onClose: () => void; onSaved: () => void }) {
  const open = item !== null
  const current = item && item !== 'new' ? item : null
  const [err, setErr] = useState<string | null>(null)
  const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm<WarehouseSaveInput>({
    resolver: zodResolver(WarehouseSaveSchema), defaultValues: { code: '', name: '', address: '', isDefault: false, active: true }
  })
  useEffect(() => {
    if (open) { setErr(null); reset(current ? { id: current.id, code: current.code, name: current.name, address: current.address, isDefault: current.isDefault, active: current.active } : { code: '', name: '', address: '', isDefault: false, active: true }) }
  }, [open, current, reset])

  async function submit(v: WarehouseSaveInput) {
    setErr(null)
    try {
      await call('warehouses.save', { ...v, id: current?.id })
      toast.success('Depo kaydedildi')
      onSaved()
    } catch (e) {
      if (e instanceof ApiError) { for (const [k, m] of Object.entries(e.fieldErrors)) setError(k as keyof WarehouseSaveInput, { message: m }); setErr(e.message) }
      else setErr('Kayıt sırasında hata oluştu')
    }
  }
  return (
    <Dialog open={open} title={current ? 'Depoyu düzenle' : 'Yeni depo'} onClose={onClose} width="max-w-md"
      footer={<><Button onClick={onClose} disabled={isSubmitting}>Vazgeç</Button><Button variant="primary" loading={isSubmitting} onClick={handleSubmit(submit)}>Kaydet</Button></>}>
      <form onSubmit={handleSubmit(submit)} noValidate className="space-y-3">
        {err && <Banner>{err}</Banner>}
        <Field label="Depo kodu" hint="Boşsa otomatik üretilir" error={errors.code?.message}>{(id, bad) => <Input id={id} aria-invalid={bad} {...register('code')} />}</Field>
        <Field label="Depo adı" required error={errors.name?.message}>{(id, bad) => <Input id={id} aria-invalid={bad} {...register('name')} />}</Field>
        <Field label="Adres" error={errors.address?.message}>{(id) => <Input id={id} {...register('address')} />}</Field>
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" {...register('isDefault')} /> Varsayılan depo</label>
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" {...register('active')} /> Aktif</label>
      </form>
    </Dialog>
  )
}
