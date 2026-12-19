/**
 * Para ve miktar yardımcıları.
 *
 * - Para tutarları en küçük birimin (kuruş) tam sayısı olarak tutulur: 12,50 ₺ = 1250.
 * - Miktarlar binde bir (milli) tam sayı olarak tutulur: 1,5 kg = 1500.
 * Böylece floating point hataları oluşmaz. Ondalık dönüşümler string üzerinden yapılır.
 */

export const CURRENCIES = ['TRY', 'USD', 'EUR', 'GBP'] as const
export type Currency = (typeof CURRENCIES)[number]

export const CURRENCY_SYMBOL: Record<Currency, string> = { TRY: '₺', USD: '$', EUR: '€', GBP: '£' }

export const MAX_MONEY_MINOR = 100_000_000_000 // 1 milyar birim
export const MAX_QTY_MILLI = 1_000_000_000_000 // 1 milyar birim

/** "1.234,56" / "1234,5" / "1234.56" → 123456. Geçersizse null. En fazla `decimals` ondalık. */
function parseScaled(input: string | number, decimals: number): number | null {
  let s = String(input).trim().replace(/\s/g, '')
  if (!s) return null
  let negative = false
  if (s.startsWith('-')) {
    negative = true
    s = s.slice(1)
  }
  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.')
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '')
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return null
  const [intPart = '0', frac = ''] = s.split('.')
  if (frac.length > decimals) return null
  const scaled = Number(intPart + frac.padEnd(decimals, '0'))
  if (!Number.isSafeInteger(scaled)) return null
  return negative ? -scaled : scaled
}

export function parseMoney(input: string | number): number | null {
  return parseScaled(input, 2)
}

export function parseQty(input: string | number): number | null {
  return parseScaled(input, 3)
}

function groupInt(n: bigint): string {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

function formatScaled(value: number, decimals: number, trim: boolean): string {
  const negative = value < 0
  const abs = BigInt(Math.abs(Math.round(value)))
  const base = 10n ** BigInt(decimals)
  const intPart = abs / base
  let frac = (abs % base).toString().padStart(decimals, '0')
  if (trim) frac = frac.replace(/0+$/, '')
  return `${negative ? '-' : ''}${groupInt(intPart)}${frac ? ',' + frac : ''}`
}

/** 123456 → "1.234,56" */
export function formatDecimal(minor: number): string {
  return formatScaled(minor, 2, false)
}

/** 123456 → "1.234,56 ₺" */
export function formatMoney(minor: number, currency: Currency | string = 'TRY'): string {
  const symbol = CURRENCY_SYMBOL[currency as Currency] ?? currency
  return `${formatScaled(minor, 2, false)} ${symbol}`
}

/** 1500 → "1,5" ; 2000 → "2" */
export function formatQty(milli: number): string {
  return formatScaled(milli, 3, true)
}

/** Binde bir miktarı ya da kuruşu string alanına çevirir (form girişi için, binlik ayracı olmadan). */
export function toInputDecimal(scaled: number, decimals: 2 | 3): string {
  return formatScaled(scaled, decimals, decimals === 3).replace(/\./g, '')
}

/** Yarıdan yukarı (sıfırdan uzağa) yuvarlayan tam sayı bölmesi; BigInt ile taşma yok. */
export function roundDiv(numerator: number | bigint, denominator: number | bigint): number {
  const n = BigInt(numerator)
  const d = BigInt(denominator)
  const neg = n < 0n !== d < 0n
  const an = n < 0n ? -n : n
  const ad = d < 0n ? -d : d
  const q = (an * 2n + ad) / (ad * 2n)
  return Number(neg ? -q : q)
}

/** Miktar (milli) × birim maliyet (kuruş) → tutar (kuruş). */
export function lineTotal(quantityMilli: number, unitCostMinor: number): number {
  return roundDiv(BigInt(quantityMilli) * BigInt(unitCostMinor), 1000n)
}

/** Tutar (kuruş) / miktar (milli) → birim maliyet (kuruş). */
export function unitFromTotal(totalMinor: number, quantityMilli: number): number {
  if (quantityMilli === 0) return 0
  return roundDiv(BigInt(totalMinor) * 1000n, BigInt(quantityMilli))
}
