export { formatMoney, formatQty, formatDecimal } from '@shared/money'

const dateFmt = new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' })
const dateTimeFmt = new Intl.DateTimeFormat('tr-TR', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
})

export const formatDate = (iso: string): string => (iso ? dateFmt.format(new Date(iso)) : '')
export const formatDateTime = (iso: string): string => (iso ? dateTimeFmt.format(new Date(iso)) : '')

/** ISO anlık → <input type="datetime-local"> değeri (yerel saat). */
export function toLocalInput(iso: string): string {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

export const fromLocalInput = (v: string): string => (v ? new Date(v).toISOString() : '')

/** <input type="date"> değeri → yerel günün başı / sonu (ISO). */
export const dayStartIso = (d: string): string | undefined => (d ? new Date(`${d}T00:00:00`).toISOString() : undefined)
export const dayEndIso = (d: string): string | undefined => (d ? new Date(`${d}T23:59:59.999`).toISOString() : undefined)

export const movementTypeLabels: Record<string, string> = {
  opening: 'Açılış stoğu', in: 'Stok giriş', out: 'Stok çıkış', transfer: 'Transfer',
  count_in: 'Sayım fazlası', count_out: 'Sayım eksiği', count: 'Sayım düzeltme'
}

export const accountMovementLabels: Record<string, string> = {
  opening: 'Açılış bakiyesi', debit: 'Borç kaydı', credit: 'Alacak kaydı', collection: 'Tahsilat',
  payment: 'Ödeme', reversal: 'İptal'
}

export const kindLabels: Record<string, string> = {
  customer: 'Müşteri', supplier: 'Tedarikçi', both: 'Müşteri ve tedarikçi'
}

/** Bakiye yönü: pozitif → Borçlu (cari bize borçlu), negatif → Alacaklı (biz cariye borçluyuz). */
export function balanceLabel(minor: number): string {
  return minor > 0 ? 'Borçlu' : minor < 0 ? 'Alacaklı' : 'Kapalı'
}
