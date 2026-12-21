import { ArrowLeft, Plus, Save, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { addDaysIso, calcSalesLine, sumSalesLines } from '@shared/sales'
import type { SalesCreateInput } from '@shared/schemas'
import type { AccountRow, ProductRow } from '@shared/types'
import { AccountPicker } from '@/components/AccountPicker'
import { DateInput, DateTimeInput, ScaledInput } from '@/components/Fields'
import { ProductPicker } from '@/components/ProductPicker'
import { Banner, Button, Card, Field, Input, PageHeader, Select } from '@/components/ui'
import { ApiError, call } from '@/lib/api'
import { balanceLabel, formatDate, formatMoney, formatQty } from '@/lib/format'
import { useLookups } from '@/lib/lookups'
import { toast } from '@/store/ui'

interface LineState {
  key: number
  product: ProductRow | null
  warehouseId: string
  quantityMilli: number
  unitPriceMinor: number
  discountBp: number
  vatRate: number
  description: string
}

const valid = (n: number) => Number.isFinite(n) && n >= 0

/** Yeni satış fişi: cari seçimi + satır düzenleyici + canlı toplamlar. Kaydet = onay (taslak yok). */
export function SalesFormPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { warehouses } = useLookups()
  const defaultWarehouse = warehouses.find((w) => w.isDefault && w.active)?.id ?? warehouses.find((w) => w.active)?.id ?? ''
  const keySeq = useRef(1)
  const blankLine = (): LineState => ({
    key: keySeq.current++, product: null, warehouseId: defaultWarehouse, quantityMilli: 1000, unitPriceMinor: 0,
    discountBp: 0, vatRate: 20, description: ''
  })

  const [account, setAccount] = useState<AccountRow | null>(null)
  const [documentDate, setDocumentDate] = useState(() => new Date().toISOString())
  const [dueDate, setDueDate] = useState('')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<LineState[]>(() => [blankLine()])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Cari detayından gelindiyse (?cari=<id>) cariyi önceden seç.
  const preset = params.get('cari')
  useEffect(() => {
    if (!preset) return
    call('accounts.get', { id: preset }).then((a) => a.active && a.kind !== 'supplier' && setAccount(a)).catch(() => undefined)
  }, [preset])

  // Depolar yüklendiğinde boş depolu satırlara varsayılan depoyu ata.
  useEffect(() => {
    if (defaultWarehouse) setLines((ls) => ls.map((l) => (l.warehouseId ? l : { ...l, warehouseId: defaultWarehouse })))
  }, [defaultWarehouse])

  const update = (key: number, patch: Partial<LineState>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))

  function pickProduct(key: number, p: ProductRow) {
    const samePrice = !account || p.currency === account.currency
    update(key, { product: p, unitPriceMinor: samePrice ? p.salePriceMinor : 0, vatRate: p.vatRate })
    if (!samePrice) toast.warning(`${p.code} fiyatı ${p.currency}; belge ${account!.currency}. Birim fiyatı elle girin.`)
  }

  const computed = useMemo(() => lines.map((l) =>
    l.product && valid(l.quantityMilli) && valid(l.unitPriceMinor) && valid(l.discountBp) && valid(l.vatRate)
      ? calcSalesLine(l) : null), [lines])
  const totals = sumSalesLines(computed.filter((c): c is NonNullable<typeof c> => c !== null))
  const currency = account?.currency ?? 'TRY'
  const autoDue = account ? addDaysIso(documentDate, account.paymentTermDays) : ''
  const err = (k: string) => errors[k]

  async function submit() {
    setServerError(null)
    setErrors({})
    const input: SalesCreateInput = {
      accountId: account?.id ?? '', documentDate, dueDate, notes,
      lines: lines.map((l) => ({
        productId: l.product?.id ?? '', warehouseId: l.warehouseId, quantityMilli: l.quantityMilli,
        unitPriceMinor: l.unitPriceMinor, discountBp: l.discountBp, vatRate: l.vatRate, description: l.description
      }))
    }
    setBusy(true)
    try {
      const res = await call('sales.create', input)
      res.warnings.forEach((w) => toast.warning(w))
      toast.success(`Satış fişi kaydedildi: ${res.document.documentNo}`)
      navigate(`/satis/fisler/${res.document.id}`)
    } catch (e) {
      if (e instanceof ApiError) {
        setErrors(e.fieldErrors)
        setServerError(e.message)
      } else setServerError('Kayıt sırasında beklenmeyen bir hata oluştu')
    } finally { setBusy(false) }
  }

  return (
    <>
      <PageHeader title="Yeni Satış Fişi" subtitle="Kaydedildiğinde stok çıkışı ve cari borç kaydı birlikte oluşur. Satış fişi mali belge (fatura) değildir."
        actions={<>
          <Link to="/satis/fisler"><Button><ArrowLeft size={14} /> Satış fişleri</Button></Link>
          <Button variant="primary" loading={busy} onClick={() => void submit()}><Save size={14} /> Kaydet ve onayla</Button>
        </>} />
      {serverError && <div className="mb-3"><Banner>{serverError}</Banner></div>}

      <div className="mb-3 grid gap-3 xl:grid-cols-3">
        <Card title="Belge bilgileri" className="xl:col-span-2">
          <div className="grid grid-cols-2 gap-3">
            <Field className="col-span-2" label="Müşteri" required error={err('accountId')}
              hint={account ? `Bakiye: ${formatMoney(Math.abs(account.balanceMinor), account.currency)} ${account.balanceMinor ? balanceLabel(account.balanceMinor) : ''}${account.riskLimitMinor ? ` · Risk limiti: ${formatMoney(account.riskLimitMinor, account.currency)}` : ''} · Para birimi: ${account.currency}` : 'Belge para birimi carinin para birimidir.'}>
              {(id, bad) => <AccountPicker id={id} invalid={bad} kind="customer" value={account} onSelect={setAccount} />}
            </Field>
            <Field label="Belge tarihi" required error={err('documentDate')}>{(id, bad) => <DateTimeInput id={id} invalid={bad} value={documentDate} onChange={setDocumentDate} />}</Field>
            <Field label="Vade tarihi" error={err('dueDate')} hint={dueDate ? 'Elle girildi' : autoDue ? `Boş bırakılırsa ${formatDate(autoDue)} (${account?.paymentTermDays ?? 0} gün)` : 'Boş bırakılırsa carinin vade gününe göre hesaplanır'}>
              {(id, bad) => <DateInput id={id} invalid={bad} value={dueDate} onChange={setDueDate} />}
            </Field>
            <Field className="col-span-2" label="Açıklama" error={err('notes')}>{(id) => <Input id={id} value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} />}</Field>
          </div>
        </Card>
        <Card title={`Toplamlar (${currency})`}>
          <dl className="space-y-1.5 text-[13px]">
            <div className="flex justify-between"><dt className="text-muted">Brüt tutar</dt><dd className="num">{formatMoney(totals.grossMinor, currency)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">İskonto</dt><dd className="num">{totals.discountMinor ? '−' : ''}{formatMoney(totals.discountMinor, currency)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Net (KDV hariç)</dt><dd className="num">{formatMoney(totals.netMinor, currency)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">KDV</dt><dd className="num">{formatMoney(totals.vatMinor, currency)}</dd></div>
            <div className="flex justify-between border-t border-line pt-1.5 text-base font-semibold"><dt>Genel toplam</dt><dd className="num" data-testid="sales-total">{formatMoney(totals.totalMinor, currency)}</dd></div>
          </dl>
          {err('lines') && <p role="alert" className="mt-2 text-xs text-danger">{err('lines')}</p>}
        </Card>
      </div>

      <Card flush title="Satırlar" actions={<Button size="sm" onClick={() => setLines((ls) => [...ls, blankLine()])}><Plus size={13} /> Satır ekle</Button>}>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line bg-surface2 text-left text-xs text-muted">
                <th className="h-8 px-2 font-semibold">#</th>
                <th className="min-w-64 px-2 font-semibold">Ürün</th>
                <th className="min-w-32 px-2 font-semibold">Depo</th>
                <th className="w-28 px-2 text-right font-semibold">Miktar</th>
                <th className="w-32 px-2 text-right font-semibold whitespace-nowrap" title="KDV hariç birim fiyat">Fiyat (KDV hariç)</th>
                <th className="w-20 px-2 text-right font-semibold">İsk. %</th>
                <th className="w-20 px-2 text-right font-semibold">KDV %</th>
                <th className="w-32 px-2 text-right font-semibold">Satır toplamı</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {lines.map((l, i) => {
                const c = computed[i]
                const e = (f: string) => err(`lines.${i}.${f}`)
                return (
                  <tr key={l.key} className="border-b border-line align-top">
                    <td className="px-2 py-2 text-muted">{i + 1}</td>
                    <td className="px-2 py-1.5">
                      <ProductPicker showStock value={l.product} invalid={!!e('productId')} onSelect={(p) => pickProduct(l.key, p)} />
                      {l.product && <p className="mt-0.5 text-xs text-muted">Toplam stok: {formatQty(l.product.stockMilli)} {l.product.unitName}</p>}
                      {e('productId') && <p role="alert" className="text-xs text-danger">{e('productId')}</p>}
                    </td>
                    <td className="px-2 py-1.5">
                      <Select aria-label={`${i + 1}. satır depo`} aria-invalid={!!e('warehouseId')} value={l.warehouseId} onChange={(ev) => update(l.key, { warehouseId: ev.target.value })}>
                        <option value="">Depo seçin</option>
                        {warehouses.filter((w) => w.active).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                      </Select>
                      {e('warehouseId') && <p role="alert" className="text-xs text-danger">{e('warehouseId')}</p>}
                    </td>
                    <td className="px-2 py-1.5">
                      <ScaledInput decimals={3} value={l.quantityMilli} invalid={!!e('quantityMilli')} onChange={(v) => update(l.key, { quantityMilli: v ?? 0 })} />
                      {l.product && <p className="text-right text-xs text-muted">{l.product.unitName}</p>}
                      {e('quantityMilli') && <p role="alert" className="text-xs text-danger">{e('quantityMilli')}</p>}
                    </td>
                    <td className="px-2 py-1.5">
                      <ScaledInput decimals={2} value={l.unitPriceMinor} invalid={!!e('unitPriceMinor')} onChange={(v) => update(l.key, { unitPriceMinor: v ?? 0 })} />
                      {e('unitPriceMinor') && <p role="alert" className="text-xs text-danger">{e('unitPriceMinor')}</p>}
                    </td>
                    <td className="px-2 py-1.5">
                      <ScaledInput decimals={2} value={l.discountBp} invalid={!!e('discountBp')} onChange={(v) => update(l.key, { discountBp: v ?? 0 })} />
                      {e('discountBp') && <p role="alert" className="text-xs text-danger">{e('discountBp')}</p>}
                    </td>
                    <td className="px-2 py-1.5">
                      <Input className="num text-right" inputMode="numeric" aria-label={`${i + 1}. satır KDV`} aria-invalid={!!e('vatRate')} value={Number.isNaN(l.vatRate) ? '' : String(l.vatRate)}
                        onChange={(ev) => update(l.key, { vatRate: ev.target.value.trim() === '' ? 0 : /^\d+$/.test(ev.target.value.trim()) ? Number(ev.target.value) : Number.NaN })} />
                      {e('vatRate') && <p role="alert" className="text-xs text-danger">{e('vatRate')}</p>}
                    </td>
                    <td className="num px-2 py-2 text-right font-medium">
                      {c ? formatMoney(c.totalMinor, currency) : <span className="text-muted">—</span>}
                      {c && c.discountMinor > 0 && <p className="text-xs font-normal text-muted">İsk. −{formatMoney(c.discountMinor, currency)}</p>}
                    </td>
                    <td className="px-1 py-1.5 text-right">
                      <Button size="sm" variant="ghost" aria-label={`${i + 1}. satırı sil`} disabled={lines.length === 1}
                        onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}><Trash2 size={13} /></Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-3.5 py-2 text-xs text-muted">
          Fiyatlar KDV hariçtir; iskonto ve KDV satır bazında kuruşa yuvarlanır. Stok çıkışı hareketli ağırlıklı ortalama maliyetle değerlenir.
        </p>
      </Card>
    </>
  )
}
