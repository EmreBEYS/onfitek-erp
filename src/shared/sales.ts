import { lineTotal, roundDiv } from './money'

/**
 * Satış satırı hesabı. Renderer (önizleme) ve main (kayıt) aynı fonksiyonu kullanır; ekranda görülen
 * tutar ile kaydedilen tutar arasında kuruş farkı oluşmaz.
 *
 * - Fiyatlar KDV hariçtir.
 * - İskonto oranı baz puandır (on binde bir): %2,5 = 250, %100 = 10000.
 * - Yuvarlama satır bazında, yarıdan yukarı; belge toplamı satır toplamlarının toplamıdır.
 */
export interface SalesLineAmounts {
  grossMinor: number
  discountMinor: number
  netMinor: number
  vatMinor: number
  totalMinor: number
}

export const MAX_DISCOUNT_BP = 10_000

export function calcSalesLine(line: {
  quantityMilli: number
  unitPriceMinor: number
  discountBp: number
  vatRate: number
}): SalesLineAmounts {
  const grossMinor = lineTotal(line.quantityMilli, line.unitPriceMinor)
  const discountMinor = roundDiv(BigInt(grossMinor) * BigInt(line.discountBp), BigInt(MAX_DISCOUNT_BP))
  const netMinor = grossMinor - discountMinor
  const vatMinor = roundDiv(BigInt(netMinor) * BigInt(line.vatRate), 100n)
  return { grossMinor, discountMinor, netMinor, vatMinor, totalMinor: netMinor + vatMinor }
}

export function sumSalesLines(lines: SalesLineAmounts[]): SalesLineAmounts {
  return lines.reduce<SalesLineAmounts>(
    (a, l) => ({
      grossMinor: a.grossMinor + l.grossMinor,
      discountMinor: a.discountMinor + l.discountMinor,
      netMinor: a.netMinor + l.netMinor,
      vatMinor: a.vatMinor + l.vatMinor,
      totalMinor: a.totalMinor + l.totalMinor
    }),
    { grossMinor: 0, discountMinor: 0, netMinor: 0, vatMinor: 0, totalMinor: 0 }
  )
}

/** Vade: belge tarihi + gün (UTC gün aritmetiği). */
export function addDaysIso(iso: string, days: number): string {
  const d = new Date(iso)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString()
}
