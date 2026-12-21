import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { CompanySchema, type CompanyInput } from '@shared/schemas'
import { CURRENCIES } from '@shared/money'
import { ApiError, call, errorMessage } from '@/lib/api'
import { useAsync } from '@/lib/useAsync'
import { toast, useUi, type Theme } from '@/store/ui'
import { Banner, Button, Card, DescList, ErrorState, Field, Input, PageHeader, Select, Spinner } from '@/components/ui'

const SHORTCUTS = [
  ['Ctrl + K', 'Genel aramaya odaklan'], ['Ctrl + B', 'Menüyü daralt / genişlet'], ['Ctrl + N', 'Sayfada yeni kayıt oluştur'], ['Esc', 'Açık pencereyi kapat']
]

export function SettingsPage() {
  const company = useAsync(() => call('company.get'), [])
  const settings = useAsync(() => call('settings.get'), [])
  const info = useAsync(() => call('app.info'), [])
  const setTheme = useUi((s) => s.setTheme)
  const form = useForm<CompanyInput>({ resolver: zodResolver(CompanySchema), defaultValues: { name: '', taxOffice: '', taxNumber: '', phone: '', email: '', address: '', city: '', district: '', currency: 'TRY' } })
  const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting, isDirty } } = form

  useEffect(() => { if (company.data) { const { id: _id, ...rest } = company.data; reset(rest) } }, [company.data, reset])

  async function save(values: CompanyInput) {
    try {
      const saved = await call('company.save', values)
      const { id: _id, ...rest } = saved
      reset(rest)
      window.dispatchEvent(new Event('company:changed'))
      toast.success('Firma bilgileri kaydedildi')
    } catch (e) {
      if (e instanceof ApiError) for (const [k, m] of Object.entries(e.fieldErrors)) setError(k as keyof CompanyInput, { message: m })
      toast.error(errorMessage(e))
    }
  }

  async function savePrefs(patch: Partial<{ theme: Theme; allowNegativeStock: boolean; blockOnRiskLimit: boolean }>) {
    if (!settings.data) return
    try {
      const next = await call('settings.save', { ...settings.data, ...patch })
      if (patch.theme) setTheme(next.theme)
      settings.reload()
      toast.success('Ayar kaydedildi')
    } catch (e) { toast.error(errorMessage(e)) }
  }

  if (company.loading && !company.data) return <Spinner />
  if (company.error) return <ErrorState message={company.error} onRetry={company.reload} />

  return (
    <>
      <PageHeader title="Ayarlar" subtitle="Firma bilgileri, görünüm, stok ve satış kuralları" />
      <div className="grid gap-3 xl:grid-cols-3">
        <Card title="Firma bilgileri" className="xl:col-span-2">
          <form onSubmit={handleSubmit(save)} noValidate className="grid grid-cols-2 gap-3">
            <Field className="col-span-2" label="Firma unvanı" required error={errors.name?.message}>{(id, bad) => <Input id={id} aria-invalid={bad} {...register('name')} />}</Field>
            <Field label="Vergi dairesi" error={errors.taxOffice?.message}>{(id) => <Input id={id} {...register('taxOffice')} />}</Field>
            <Field label="Vergi numarası" error={errors.taxNumber?.message}>{(id, bad) => <Input id={id} aria-invalid={bad} inputMode="numeric" {...register('taxNumber')} />}</Field>
            <Field label="Telefon" error={errors.phone?.message}>{(id) => <Input id={id} {...register('phone')} />}</Field>
            <Field label="E-posta" error={errors.email?.message}>{(id, bad) => <Input id={id} aria-invalid={bad} {...register('email')} />}</Field>
            <Field label="İl" error={errors.city?.message}>{(id) => <Input id={id} {...register('city')} />}</Field>
            <Field label="İlçe" error={errors.district?.message}>{(id) => <Input id={id} {...register('district')} />}</Field>
            <Field className="col-span-2" label="Açık adres" error={errors.address?.message}>{(id) => <Input id={id} {...register('address')} />}</Field>
            <Field label="Ana para birimi" error={errors.currency?.message}>{(id) => <Select id={id} {...register('currency')}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select>}</Field>
            <div className="col-span-2 flex justify-end"><Button type="submit" variant="primary" loading={isSubmitting} disabled={!isDirty && !!company.data?.id}>Kaydet</Button></div>
          </form>
        </Card>

        <div className="space-y-3">
          <Card title="Görünüm, stok ve satış kuralları">
            {settings.data && (
              <div className="space-y-3">
                <Field label="Tema">{(id) => (
                  <Select id={id} value={settings.data!.theme} onChange={(e) => void savePrefs({ theme: e.target.value as Theme })}>
                    <option value="system">Sistem tercihi</option><option value="light">Açık</option><option value="dark">Koyu</option>
                  </Select>)}
                </Field>
                <label className="flex items-start gap-2 text-[13px]">
                  <input type="checkbox" className="mt-0.5" checked={settings.data.allowNegativeStock} onChange={(e) => void savePrefs({ allowNegativeStock: e.target.checked })} />
                  <span>Negatif stoka izin ver<span className="block text-xs text-muted">Varsayılan kapalıdır. Açıkken bakiyeden fazla çıkış yapılabilir.</span></span>
                </label>
                {settings.data.allowNegativeStock && <Banner tone="warn">Negatif stok açık: stok bakiyeleri eksiye düşebilir.</Banner>}
                <label className="flex items-start gap-2 text-[13px]">
                  <input type="checkbox" className="mt-0.5" checked={settings.data.blockOnRiskLimit} onChange={(e) => void savePrefs({ blockOnRiskLimit: e.target.checked })} />
                  <span>Risk limitini aşan satışı engelle<span className="block text-xs text-muted">Varsayılan kapalıdır: limit aşılırsa satış kaydedilir ve uyarı gösterilir. Elle girilen cari hareketler her zaman yalnızca uyarı verir.</span></span>
                </label>
              </div>
            )}
          </Card>
          <Card title="Klavye kısayolları">
            <ul className="space-y-1.5 text-[13px]">{SHORTCUTS.map(([k, d]) => <li key={k} className="flex justify-between"><kbd className="rounded border border-line bg-surface2 px-1.5 text-xs">{k}</kbd><span className="text-muted">{d}</span></li>)}</ul>
          </Card>
          <Card title="Uygulama bilgisi">
            {info.data && <DescList items={[
              { label: 'Sürüm', value: `v${info.data.version}` }, { label: 'Veritabanı şeması', value: `Migration ${String(info.data.schemaVersion).padStart(4, '0')}` },
              { label: 'Electron', value: info.data.electron }, { label: 'Node.js', value: info.data.node }, { label: 'Platform', value: info.data.platform },
              { label: 'Veri klasörü', value: <span className="text-xs">{info.data.dataDir}</span> }, { label: 'Günlük klasörü', value: <span className="text-xs">{info.data.logDir}</span> }
            ]} />}
          </Card>
        </div>
      </div>
    </>
  )
}
