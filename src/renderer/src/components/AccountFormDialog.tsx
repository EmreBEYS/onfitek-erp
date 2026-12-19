import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { CURRENCIES } from '@shared/money'
import { AccountSchema, type AccountInput, type AccountKind } from '@shared/schemas'
import type { AccountRow } from '@shared/types'
import { ApiError, call } from '@/lib/api'
import { toast } from '@/store/ui'
import { ScaledInput } from './Fields'
import { Banner, Button, Dialog, Field, Input, Select, Textarea } from './ui'

const toForm = (a: AccountRow): AccountInput => ({
  code: a.code, kind: a.kind, partyType: a.partyType, title: a.title, taxNumber: a.taxNumber, taxOffice: a.taxOffice, nationalId: a.nationalId,
  contactPerson: a.contactPerson, phone: a.phone, email: a.email, city: a.city, district: a.district, address: a.address, iban: a.iban,
  currency: a.currency, riskLimitMinor: a.riskLimitMinor, paymentTermDays: a.paymentTermDays, description: a.description, active: a.active,
  openingSide: '', openingAmountMinor: 0
})

const blank = (kind: AccountKind): AccountInput => ({
  code: '', kind, partyType: 'corporate', title: '', taxNumber: '', taxOffice: '', nationalId: '', contactPerson: '', phone: '', email: '', city: '',
  district: '', address: '', iban: '', currency: 'TRY', riskLimitMinor: 0, paymentTermDays: 0, description: '', active: true, openingSide: '', openingAmountMinor: 0
})

export function AccountFormDialog({ open, account, defaultKind = 'customer', onClose, onSaved }: {
  open: boolean; account: AccountRow | null; defaultKind?: AccountKind; onClose: () => void; onSaved: (a: AccountRow) => void
}) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { register, control, handleSubmit, reset, setError, formState: { errors, isSubmitting } } =
    useForm<AccountInput>({ resolver: zodResolver(AccountSchema), defaultValues: blank(defaultKind) })
  const partyType = useWatch({ control, name: 'partyType' })

  useEffect(() => {
    if (!open) return
    setServerError(null)
    reset(account ? toForm(account) : blank(defaultKind))
  }, [open, account, defaultKind, reset])

  async function submit(values: AccountInput) {
    setServerError(null)
    try {
      const saved = account ? await call('accounts.update', { ...values, id: account.id }) : await call('accounts.create', values)
      toast.success(account ? 'Cari kart güncellendi' : `Cari kart oluşturuldu: ${saved.code}`)
      onSaved(saved)
    } catch (e) {
      if (e instanceof ApiError) {
        for (const [k, m] of Object.entries(e.fieldErrors)) setError(k as keyof AccountInput, { message: m })
        setServerError(e.message)
      } else setServerError('Kayıt sırasında beklenmeyen bir hata oluştu')
    }
  }

  return (
    <Dialog open={open} onClose={onClose} width="max-w-4xl" title={account ? `Cari kartı düzenle — ${account.code}` : 'Yeni cari kart'}
      footer={<><Button onClick={onClose} disabled={isSubmitting}>Vazgeç</Button><Button variant="primary" loading={isSubmitting} onClick={handleSubmit(submit)}>Kaydet</Button></>}>
      <form onSubmit={handleSubmit(submit)} noValidate className="grid grid-cols-4 gap-3">
        {serverError && <div className="col-span-4"><Banner>{serverError}</Banner></div>}
        <Field label="Cari kodu" hint="Boşsa otomatik" error={errors.code?.message}>{(id, bad) => <Input id={id} aria-invalid={bad} {...register('code')} />}</Field>
        <Field label="Cari türü" required error={errors.kind?.message}>{(id) => (
          <Select id={id} {...register('kind')}><option value="customer">Müşteri</option><option value="supplier">Tedarikçi</option><option value="both">Müşteri ve tedarikçi</option></Select>)}
        </Field>
        <Field label="Kişi tipi" error={errors.partyType?.message}>{(id) => <Select id={id} {...register('partyType')}><option value="corporate">Kurumsal</option><option value="individual">Bireysel</option></Select>}</Field>
        <Field label="Para birimi" error={errors.currency?.message}>{(id) => <Select id={id} {...register('currency')}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select>}</Field>
        <Field className="col-span-4" label={partyType === 'corporate' ? 'Firma unvanı' : 'Ad soyad'} required error={errors.title?.message}>{(id, bad) => <Input id={id} aria-invalid={bad} {...register('title')} />}</Field>
        <Field label="Vergi numarası" error={errors.taxNumber?.message}>{(id, bad) => <Input id={id} aria-invalid={bad} inputMode="numeric" {...register('taxNumber')} />}</Field>
        <Field label="Vergi dairesi" error={errors.taxOffice?.message}>{(id) => <Input id={id} {...register('taxOffice')} />}</Field>
        <Field label="T.C. kimlik no (isteğe bağlı)" error={errors.nationalId?.message}>{(id, bad) => <Input id={id} aria-invalid={bad} inputMode="numeric" {...register('nationalId')} />}</Field>
        <Field label="Yetkili kişi" error={errors.contactPerson?.message}>{(id) => <Input id={id} {...register('contactPerson')} />}</Field>
        <Field label="Telefon" error={errors.phone?.message}>{(id) => <Input id={id} {...register('phone')} />}</Field>
        <Field label="E-posta" error={errors.email?.message}>{(id, bad) => <Input id={id} aria-invalid={bad} {...register('email')} />}</Field>
        <Field label="İl" error={errors.city?.message}>{(id) => <Input id={id} {...register('city')} />}</Field>
        <Field label="İlçe" error={errors.district?.message}>{(id) => <Input id={id} {...register('district')} />}</Field>
        <Field className="col-span-4" label="Açık adres" error={errors.address?.message}>{(id) => <Input id={id} {...register('address')} />}</Field>
        <Field className="col-span-2" label="IBAN" error={errors.iban?.message}>{(id, bad) => <Input id={id} aria-invalid={bad} placeholder="TR00 0000 0000 0000 0000 0000 00" {...register('iban')} />}</Field>
        <Field label="Risk limiti" hint="0 = limitsiz" error={errors.riskLimitMinor?.message}>{(id, bad) => (
          <Controller control={control} name="riskLimitMinor" render={({ field }) => <ScaledInput id={id} invalid={bad} decimals={2} value={field.value} onChange={field.onChange} />} />)}
        </Field>
        <Field label="Vade (gün)" error={errors.paymentTermDays?.message}>{(id, bad) => <Input id={id} aria-invalid={bad} type="number" min={0} {...register('paymentTermDays', { valueAsNumber: true })} />}</Field>
        {!account && (
          <>
            <Field label="Açılış bakiyesi yönü" error={errors.openingSide?.message} hint="Borç: cari bize borçlu. Alacak: biz cariye borçluyuz.">{(id, bad) => (
              <Select id={id} aria-invalid={bad} {...register('openingSide')}><option value="">Açılış bakiyesi yok</option><option value="debit">Borç</option><option value="credit">Alacak</option></Select>)}
            </Field>
            <Field label="Açılış tutarı" error={errors.openingAmountMinor?.message}>{(id, bad) => (
              <Controller control={control} name="openingAmountMinor" render={({ field }) => <ScaledInput id={id} invalid={bad} decimals={2} value={field.value} onChange={field.onChange} />} />)}
            </Field>
          </>
        )}
        <Field className="col-span-2" label="Açıklama" error={errors.description?.message}>{(id) => <Textarea id={id} rows={2} {...register('description')} />}</Field>
        <label className="flex items-center gap-2 self-end pb-1.5 text-[13px]"><input type="checkbox" {...register('active')} /> Aktif</label>
      </form>
    </Dialog>
  )
}
