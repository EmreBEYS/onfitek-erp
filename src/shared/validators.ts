/** Türkiye'ye özgü kimlik doğrulayıcıları. */

/** T.C. kimlik numarası: 11 hane, ilk hane 0 değil, sağlama basamakları. */
export function isValidTckn(value: string): boolean {
  if (!/^[1-9]\d{10}$/.test(value)) return false
  const d = value.split('').map(Number) as number[]
  const odd = d[0]! + d[2]! + d[4]! + d[6]! + d[8]!
  const even = d[1]! + d[3]! + d[5]! + d[7]!
  const d10 = (((odd * 7 - even) % 10) + 10) % 10
  if (d10 !== d[9]) return false
  const sum10 = d.slice(0, 10).reduce((a, b) => a + b, 0)
  return sum10 % 10 === d[10]
}

/** Vergi kimlik numarası (VKN): 10 hane, resmi sağlama algoritması. */
export function isValidVkn(value: string): boolean {
  if (!/^\d{10}$/.test(value)) return false
  const d = value.split('').map(Number) as number[]
  let sum = 0
  for (let i = 0; i < 9; i++) {
    const tmp = (d[i]! + (9 - i)) % 10
    const p = (tmp * 2 ** (9 - i)) % 9
    sum += tmp !== 0 && p === 0 ? 9 : p
  }
  return (10 - (sum % 10)) % 10 === d[9]
}

/** IBAN (mod-97). Türkiye için 26 hane zorunlu. Boşluklar yok sayılır. */
export function normalizeIban(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase()
}

export function isValidIban(value: string): boolean {
  const iban = normalizeIban(value)
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false
  if (iban.startsWith('TR') && iban.length !== 26) return false
  const rearranged = iban.slice(4) + iban.slice(0, 4)
  let remainder = 0
  for (const ch of rearranged) {
    const v = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55)
    for (const digit of v) remainder = (remainder * 10 + Number(digit)) % 97
  }
  return remainder === 1
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}
