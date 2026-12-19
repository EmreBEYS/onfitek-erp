import { zodResolver } from '@hookform/resolvers/zod'
import { Pencil, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import type { LookupKind } from '@shared/schemas'
import type { LookupItem } from '@shared/types'
import { Badge, Banner, Button, Card, Dialog, EmptyState, ErrorState, Field, Input, PageHeader, Spinner } from '@/components/ui'
import { ApiError, call } from '@/lib/api'
import { useNewShortcut } from '@/lib/hooks'
import { useAsync } from '@/lib/useAsync'
import { toast } from '@/store/ui'

const TEXT: Record<LookupKind, { title: string; singular: string; empty: string }> = {
  categories: { title: 'Kategoriler', singular: 'kategori', empty: 'Ürünlerinizi gruplamak için kategori ekleyin.' },
  brands: { title: 'Markalar', singular: 'marka', empty: 'Ürünlerinizin markalarını burada tanımlayın.' },
  units: { title: 'Birimler', singular: 'birim', empty: 'Birim bulunamadı.' }
}

const FormSchema = z.object({ name: z.string().trim().min(1, 'Ad zorunludur').max(80, 'En fazla 80 karakter'), allowDecimal: z.boolean(), active: z.boolean() })
type FormValues = z.infer<typeof FormSchema>

export function LookupPage({ kind }: { kind: LookupKind }) {
  const t = TEXT[kind]
  const list = useAsync(() => call('lookups.list', { kind, includePassive: true }), [kind])
  const [editing, setEditing] = useState<LookupItem | null | 'new'>(null)
  useNewShortcut(() => setEditing('new'))

  return (
    <>
      <PageHeader title={t.title} actions={<Button variant="primary" onClick={() => setEditing('new')} title="Ctrl+N"><Plus size={14} /> Yeni {t.singular}</Button>} />
      <Card flush className="max-w-3xl">
        {list.loading && !list.data ? <Spinner /> : list.error ? <ErrorState message={list.error} onRetry={list.reload} /> :
          list.data!.length === 0 ? <EmptyState title={`Henüz ${t.singular} yok`} text={t.empty} action={<Button variant="primary" onClick={() => setEditing('new')}><Plus size={14} /> Yeni {t.singular}</Button>} /> : (
          <table className="w-full text-[13px]">
            <thead><tr className="border-b border-line bg-surface2 text-xs text-muted">
              <th className="h-8 px-3 text-left font-semibold">Ad</th>{kind === 'units' && <th className="px-3 text-left font-semibold">Ondalık miktar</th>}
              <th className="px-3 text-right font-semibold">Kullanan ürün</th><th className="px-3 text-center font-semibold">Durum</th><th className="w-12" /></tr></thead>
            <tbody>{list.data!.map((i) => (
              <tr key={i.id} className="border-b border-line/70 last:border-0 hover:bg-primarysoft/60">
                <td className="h-9 px-3 font-medium">{i.name}</td>
                {kind === 'units' && <td className="px-3 text-muted">{i.allowDecimal ? 'Evet' : 'Hayır'}</td>}
                <td className="num px-3 text-right">{i.usageCount}</td>
                <td className="px-3 text-center"><Badge tone={i.active ? 'ok' : 'neutral'}>{i.active ? 'Aktif' : 'Pasif'}</Badge></td>
                <td className="px-2 text-right"><Button size="sm" variant="ghost" aria-label={`${i.name} düzenle`} onClick={() => setEditing(i)}><Pencil size={13} /></Button></td>
              </tr>))}</tbody>
          </table>)}
      </Card>
      <LookupDialog kind={kind} item={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload() }} />
    </>
  )
}

function LookupDialog({ kind, item, onClose, onSaved }: { kind: LookupKind; item: LookupItem | null | 'new'; onClose: () => void; onSaved: () => void }) {
  const open = item !== null
  const current = item && item !== 'new' ? item : null
  const [err, setErr] = useState<string | null>(null)
  const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(FormSchema), defaultValues: { name: '', allowDecimal: false, active: true }
  })
  useEffect(() => {
    if (open) { setErr(null); reset(current ? { name: current.name, allowDecimal: current.allowDecimal, active: current.active } : { name: '', allowDecimal: false, active: true }) }
  }, [open, current, reset])

  async function submit(v: FormValues) {
    setErr(null)
    try {
      await call('lookups.save', { kind, id: current?.id, name: v.name, allowDecimal: v.allowDecimal, active: v.active })
      toast.success('Kayıt kaydedildi')
      onSaved()
    } catch (e) {
      if (e instanceof ApiError) { for (const [k, m] of Object.entries(e.fieldErrors)) setError(k as keyof FormValues, { message: m }); setErr(e.message) }
      else setErr('Kayıt sırasında hata oluştu')
    }
  }

  return (
    <Dialog open={open} title={current ? `${TEXT[kind].singular} düzenle` : `Yeni ${TEXT[kind].singular}`} onClose={onClose} width="max-w-md"
      footer={<><Button onClick={onClose} disabled={isSubmitting}>Vazgeç</Button><Button variant="primary" loading={isSubmitting} onClick={handleSubmit(submit)}>Kaydet</Button></>}>
      <form onSubmit={handleSubmit(submit)} noValidate className="space-y-3">
        {err && <Banner>{err}</Banner>}
        <Field label="Ad" required error={errors.name?.message}>{(id, bad) => <Input id={id} aria-invalid={bad} {...register('name')} />}</Field>
        {kind === 'units' && <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" {...register('allowDecimal')} /> Ondalıklı miktar kabul eder (ör. Kg, Metre)</label>}
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" {...register('active')} /> Aktif</label>
      </form>
    </Dialog>
  )
}
