import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { CURRENCIES } from '@shared/money'
import { ProductSchema, type ProductInput } from '@shared/schemas'
import type { ProductRow } from '@shared/types'
import { ApiError, call } from '@/lib/api'
import { useLookups } from '@/lib/lookups'
import { toast } from '@/store/ui'
import { ScaledInput } from './Fields'
import { Banner, Button, Dialog, Field, Input, Select, Textarea } from './ui'

const toForm = (p: ProductRow): ProductInput => ({
  code: p.code, barcode: p.barcode, name: p.name, categoryId: p.categoryId, brandId: p.brandId, model: p.model, unitId: p.unitId,
  purchasePriceMinor: p.purchasePriceMinor, salePriceMinor: p.salePriceMinor, vatRate: p.vatRate, currency: p.currency,
  minStockMilli: p.minStockMilli, maxStockMilli: p.maxStockMilli, description: p.description, active: p.active
})

export function ProductFormDialog({ open, product, onClose, onSaved }: {
  open: boolean; product: ProductRow | null; onClose: () => void; onSaved: (p: ProductRow) => void
}) {
  const lookups = useLookups()
  const [serverError, setServerError] = useState<string | null>(null)
  const empty: ProductInput = {
    code: '', barcode: '', name: '', categoryId: '', brandId: '', model: '', unitId: '', purchasePriceMinor: 0, salePriceMinor: 0,
    vatRate: 20, currency: 'TRY', minStockMilli: 0, maxStockMilli: 0, description: '', active: true
  }
  const { register, control, handleSubmit, reset, setError, formState: { errors, isSubmitting } } =
    useForm<ProductInput>({ resolver: zodResolver(ProductSchema), defaultValues: empty })

  useEffect(() => {
    if (!open) return
    setServerError(null)
    reset(product ? toForm(product) : { ...empty, unitId: lookups.units.find((u) => u.name === 'Adet')?.id ?? lookups.units[0]?.id ?? '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, product, lookups.units.length])

  async function submit(values: ProductInput) {
    setServerError(null)
    try {
      const saved = product ? await call('products.update', { ...values, id: product.id }) : await call('products.create', values)
      toast.success(product ? 'Stok kartı güncellendi' : `Stok kartı oluşturuldu: ${saved.code}`)
      onSaved(saved)
    } catch (e) {
      if (e instanceof ApiError) {
        for (const [k, m] of Object.entries(e.fieldErrors)) setError(k as keyof ProductInput, { message: m })
        setServerError(e.message)
      } else setServerError('Kayıt sırasında beklenmeyen bir hata oluştu')
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={product ? `Stok kartını düzenle — ${product.code}` : 'Yeni stok kartı'} width="max-w-3xl"
      footer={<>
        <Button onClick={onClose} disabled={isSubmitting}>Vazgeç</Button>
        <Button variant="primary" loading={isSubmitting} onClick={handleSubmit(submit)}>Kaydet</Button>
      </>}>
      <form onSubmit={handleSubmit(submit)} noValidate className="grid grid-cols-3 gap-3">
        {serverError && <div className="col-span-3"><Banner>{serverError}</Banner></div>}
        <Field label="Stok kodu" hint="Boş bırakılırsa otomatik üretilir" error={errors.code?.message}>{(id, bad) => <Input id={id} aria-invalid={bad} {...register('code')} />}</Field>
        <Field label="Barkod" error={errors.barcode?.message}>{(id, bad) => <Input id={id} aria-invalid={bad} {...register('barcode')} />}</Field>
        <Field label="Birim" required error={errors.unitId?.message}>{(id, bad) => (
          <Select id={id} aria-invalid={bad} {...register('unitId')}>
            <option value="">Seçin…</option>{lookups.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Select>)}
        </Field>
        <Field className="col-span-2" label="Ürün adı" required error={errors.name?.message}>{(id, bad) => <Input id={id} aria-invalid={bad} {...register('name')} />}</Field>
        <Field label="Model" error={errors.model?.message}>{(id) => <Input id={id} {...register('model')} />}</Field>
        <Field label="Kategori" error={errors.categoryId?.message}>{(id) => (
          <Select id={id} {...register('categoryId')}><option value="">—</option>{lookups.categories.filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>)}
        </Field>
        <Field label="Marka" error={errors.brandId?.message}>{(id) => (
          <Select id={id} {...register('brandId')}><option value="">—</option>{lookups.brands.filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>)}
        </Field>
        <Field label="Para birimi" error={errors.currency?.message}>{(id) => <Select id={id} {...register('currency')}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select>}</Field>
        <Field label="Alış fiyatı" error={errors.purchasePriceMinor?.message}>{(id, bad) => (
          <Controller control={control} name="purchasePriceMinor" render={({ field }) => <ScaledInput id={id} invalid={bad} decimals={2} value={field.value} onChange={field.onChange} />} />)}
        </Field>
        <Field label="Satış fiyatı" error={errors.salePriceMinor?.message}>{(id, bad) => (
          <Controller control={control} name="salePriceMinor" render={({ field }) => <ScaledInput id={id} invalid={bad} decimals={2} value={field.value} onChange={field.onChange} />} />)}
        </Field>
        <Field label="KDV oranı (%)" error={errors.vatRate?.message}>{(id, bad) => <Input id={id} aria-invalid={bad} type="number" min={0} max={100} {...register('vatRate', { valueAsNumber: true })} />}</Field>
        <Field label="Minimum stok" hint="Kritik stok uyarısı için" error={errors.minStockMilli?.message}>{(id, bad) => (
          <Controller control={control} name="minStockMilli" render={({ field }) => <ScaledInput id={id} invalid={bad} decimals={3} value={field.value} onChange={field.onChange} />} />)}
        </Field>
        <Field label="Maksimum stok" error={errors.maxStockMilli?.message}>{(id, bad) => (
          <Controller control={control} name="maxStockMilli" render={({ field }) => <ScaledInput id={id} invalid={bad} decimals={3} value={field.value} onChange={field.onChange} />} />)}
        </Field>
        <label className="flex items-center gap-2 self-end pb-1.5 text-[13px]"><input type="checkbox" {...register('active')} /> Aktif</label>
        <Field className="col-span-3" label="Açıklama" error={errors.description?.message}>{(id) => <Textarea id={id} rows={2} {...register('description')} />}</Field>
      </form>
    </Dialog>
  )
}
