import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { AccountMovementCreateSchema, type AccountMovementCreateInput } from '@shared/schemas'
import type { AccountRow } from '@shared/types'
import { ApiError, call } from '@/lib/api'
import { accountMovementLabels, formatMoney } from '@/lib/format'
import { toast } from '@/store/ui'
import { DateInput, DateTimeInput, ScaledInput } from './Fields'
import { Banner, Button, Dialog, Field, Input, Select } from './ui'

type T = AccountMovementCreateInput['type']
const HINT: Record<T, string> = {
  collection: 'Müşteriden alınan ödeme. Alacak yazılır; cari bakiyesi azalır.',
  payment: 'Tedarikçiye yapılan ödeme. Borç yazılır; bakiye tedarikçi lehine azalır.',
  debit: 'Cari bize borçlanır (ör. satış). Bakiye artar.',
  credit: 'Cari alacaklanır (ör. alış). Bakiye azalır.',
  opening: 'Devreden bakiye; yönü borç ya da alacak olarak seçin.'
}

export function AccountMovementDialog({ open, account, defaultType, onClose, onSaved }: {
  open: boolean; account: AccountRow; defaultType: T; onClose: () => void; onSaved: () => void
}) {
  const [serverError, setServerError] = useState<string | null>(null)
  const blank = (): AccountMovementCreateInput => ({
    accountId: account.id, type: defaultType, side: defaultType === 'opening' ? 'debit' : '', amountMinor: 0,
    movementDate: new Date().toISOString(), dueDate: '', description: ''
  })
  const { register, control, handleSubmit, reset, watch, setError, formState: { errors, isSubmitting } } =
    useForm<AccountMovementCreateInput>({ resolver: zodResolver(AccountMovementCreateSchema), defaultValues: blank() })
  const type = watch('type')

  useEffect(() => {
    if (open) { setServerError(null); reset(blank()) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultType, account.id])

  const allowed: T[] = [
    ...(account.kind !== 'supplier' ? (['collection'] as T[]) : []),
    ...(account.kind !== 'customer' ? (['payment'] as T[]) : []), 'debit', 'credit', 'opening'
  ]

  async function submit(values: AccountMovementCreateInput) {
    setServerError(null)
    try {
      const res = await call('accounts.addMovement', { ...values, side: values.type === 'opening' ? values.side : '' })
      res.warnings.forEach((w) => toast.warning(w))
      toast.success(`${accountMovementLabels[res.movement.type]} kaydedildi: ${res.movement.movementNo}`)
      onSaved()
    } catch (e) {
      if (e instanceof ApiError) {
        for (const [k, m] of Object.entries(e.fieldErrors)) setError(k as keyof AccountMovementCreateInput, { message: m })
        setServerError(e.message)
      } else setServerError('Kayıt sırasında beklenmeyen bir hata oluştu')
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={`Cari hareket — ${account.title}`} width="max-w-lg"
      footer={<><Button onClick={onClose} disabled={isSubmitting}>Vazgeç</Button><Button variant="primary" loading={isSubmitting} onClick={handleSubmit(submit)}>Kaydet</Button></>}>
      <form onSubmit={handleSubmit(submit)} noValidate className="grid grid-cols-2 gap-3">
        {serverError && <div className="col-span-2"><Banner>{serverError}</Banner></div>}
        <p className="col-span-2 text-xs text-muted">Mevcut bakiye: <b className="text-fg">{formatMoney(Math.abs(account.balanceMinor), account.currency)}</b> {account.balanceMinor > 0 ? '(Borçlu)' : account.balanceMinor < 0 ? '(Alacaklı)' : ''}</p>
        <Field className="col-span-2" label="İşlem türü" hint={HINT[type]} error={errors.type?.message}>{(id) => (
          <Select id={id} {...register('type')}>{allowed.map((t) => <option key={t} value={t}>{accountMovementLabels[t]}</option>)}</Select>)}
        </Field>
        {type === 'opening' && (
          <Field label="Yön" error={errors.side?.message}>{(id) => <Select id={id} {...register('side')}><option value="debit">Borç</option><option value="credit">Alacak</option></Select>}</Field>
        )}
        <Field label={`Tutar (${account.currency})`} required error={errors.amountMinor?.message}>{(id, bad) => (
          <Controller control={control} name="amountMinor" render={({ field }) => <ScaledInput id={id} invalid={bad} decimals={2} value={field.value} onChange={field.onChange} />} />)}
        </Field>
        <Field label="Tarih" required error={errors.movementDate?.message}>{(id, bad) => (
          <Controller control={control} name="movementDate" render={({ field }) => <DateTimeInput id={id} invalid={bad} value={field.value} onChange={field.onChange} />} />)}
        </Field>
        {(type === 'debit' || type === 'credit') && (
          <Field label="Vade tarihi" error={errors.dueDate?.message}>{(id, bad) => (
            <Controller control={control} name="dueDate" render={({ field }) => <DateInput id={id} invalid={bad} value={field.value} onChange={field.onChange} />} />)}
          </Field>
        )}
        <Field className="col-span-2" label="Açıklama" error={errors.description?.message}>{(id) => <Input id={id} {...register('description')} />}</Field>
      </form>
    </Dialog>
  )
}
