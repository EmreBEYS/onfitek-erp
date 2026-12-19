import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { MovementCreateSchema, type MovementCreateInput, type MovementInputType } from '@shared/schemas'
import type { ProductRow } from '@shared/types'
import { ApiError, call } from '@/lib/api'
import { formatQty } from '@/lib/format'
import { useLookups } from '@/lib/lookups'
import { toast } from '@/store/ui'
import { DateTimeInput, ScaledInput } from './Fields'
import { ProductPicker } from './ProductPicker'
import { Banner, Button, Dialog, Field, Input, Select } from './ui'

const TYPES: { value: MovementInputType; label: string; hint: string }[] = [
  { value: 'opening', label: 'Açılış stoğu', hint: 'Devreden stok miktarını ve maliyetini girin.' },
  { value: 'in', label: 'Stok giriş', hint: 'Alış, iade veya üretimden gelen stok.' },
  { value: 'out', label: 'Stok çıkış', hint: 'Maliyet, hareketli ağırlıklı ortalamayla otomatik hesaplanır.' },
  { value: 'transfer', label: 'Depolar arası transfer', hint: 'Tek işlemde kaynaktan düşer, hedefe eklenir.' },
  { value: 'count', label: 'Sayım düzeltme', hint: 'Sayılan gerçek miktarı girin; fark otomatik hareket olur.' }
]

export function MovementFormDialog({ open, product, defaultType = 'in', onClose, onSaved }: {
  open: boolean; product?: ProductRow | null; defaultType?: MovementInputType; onClose: () => void; onSaved: () => void
}) {
  const { warehouses } = useLookups()
  const [picked, setPicked] = useState<ProductRow | null>(product ?? null)
  const [serverError, setServerError] = useState<string | null>(null)
  const { register, control, handleSubmit, reset, setValue, setError, formState: { errors, isSubmitting } } = useForm<MovementCreateInput>({
    resolver: zodResolver(MovementCreateSchema),
    defaultValues: { type: defaultType, productId: '', warehouseId: '', targetWarehouseId: '', quantityMilli: 0, unitCostMinor: undefined, movementDate: new Date().toISOString(), description: '' }
  })
  const type = useWatch({ control, name: 'type' })
  const whs = warehouses.filter((w) => w.active)

  useEffect(() => {
    if (!open) return
    setServerError(null)
    setPicked(product ?? null)
    reset({
      type: defaultType, productId: product?.id ?? '', warehouseId: whs.find((w) => w.isDefault)?.id ?? whs[0]?.id ?? '', targetWarehouseId: '',
      quantityMilli: 0, unitCostMinor: undefined, movementDate: new Date().toISOString(), description: ''
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, product, defaultType, warehouses.length])

  async function submit(values: MovementCreateInput) {
    setServerError(null)
    try {
      const res = await call('movements.create', values)
      res.warnings.forEach((w) => toast.warning(w))
      if (res.movement) toast.success(`Hareket kaydedildi: ${res.movement.movementNo}`)
      onSaved()
    } catch (e) {
      if (e instanceof ApiError) {
        for (const [k, m] of Object.entries(e.fieldErrors)) setError(k as keyof MovementCreateInput, { message: m })
        setServerError(e.message)
      } else setServerError('Kayıt sırasında beklenmeyen bir hata oluştu')
    }
  }

  const showCost = type === 'opening' || type === 'in'
  const info = TYPES.find((t) => t.value === type)

  return (
    <Dialog open={open} onClose={onClose} title="Yeni stok hareketi" width="max-w-xl"
      footer={<><Button onClick={onClose} disabled={isSubmitting}>Vazgeç</Button><Button variant="primary" loading={isSubmitting} onClick={handleSubmit(submit)}>Kaydet</Button></>}>
      <form onSubmit={handleSubmit(submit)} noValidate className="grid grid-cols-2 gap-3">
        {serverError && <div className="col-span-2"><Banner>{serverError}</Banner></div>}
        <Field className="col-span-2" label="Hareket türü" hint={info?.hint}>{(id) => <Select id={id} {...register('type')}>{TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</Select>}</Field>
        <Field className="col-span-2" label="Ürün" required error={errors.productId?.message}>{(id, bad) => (
          <ProductPicker id={id} invalid={bad} value={picked} disabled={!!product} onSelect={(p) => { setPicked(p); setValue('productId', p.id, { shouldValidate: true }) }} />)}
        </Field>
        <Field label={type === 'transfer' ? 'Kaynak depo' : 'Depo'} required error={errors.warehouseId?.message}>{(id, bad) => (
          <Select id={id} aria-invalid={bad} {...register('warehouseId')}><option value="">Seçin…</option>{whs.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</Select>)}
        </Field>
        {type === 'transfer' && (
          <Field label="Hedef depo" required error={errors.targetWarehouseId?.message}>{(id, bad) => (
            <Select id={id} aria-invalid={bad} {...register('targetWarehouseId')}><option value="">Seçin…</option>{whs.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</Select>)}
          </Field>
        )}
        <Field label={type === 'count' ? `Sayılan miktar${picked ? ` (${picked.unitName})` : ''}` : `Miktar${picked ? ` (${picked.unitName})` : ''}`}
          hint={picked ? `Mevcut toplam stok: ${formatQty(picked.stockMilli)} ${picked.unitName}` : undefined} error={errors.quantityMilli?.message}>{(id, bad) => (
          <Controller control={control} name="quantityMilli" render={({ field }) => <ScaledInput id={id} invalid={bad} decimals={3} value={field.value} onChange={field.onChange} />} />)}
        </Field>
        {showCost && (
          <Field label="Birim maliyet (₺)" hint="Boşsa ürünün alış fiyatı kullanılır" error={errors.unitCostMinor?.message}>{(id, bad) => (
            <Controller control={control} name="unitCostMinor" render={({ field }) => <ScaledInput id={id} invalid={bad} decimals={2} emptyValue={undefined} value={field.value} onChange={field.onChange} />} />)}
          </Field>
        )}
        <Field label="Tarih" required error={errors.movementDate?.message}>{(id, bad) => (
          <Controller control={control} name="movementDate" render={({ field }) => <DateTimeInput id={id} invalid={bad} value={field.value} onChange={field.onChange} />} />)}
        </Field>
        <Field className="col-span-2" label="Açıklama" error={errors.description?.message}>{(id) => <Input id={id} {...register('description')} />}</Field>
      </form>
    </Dialog>
  )
}
