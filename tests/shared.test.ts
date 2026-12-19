import { describe, expect, it } from 'vitest'
import { formatDecimal, formatMoney, formatQty, lineTotal, parseMoney, parseQty, roundDiv, unitFromTotal } from '@shared/money'
import { escapeLike, foldTr, normalizeCode } from '@shared/text'
import { isValidIban, isValidTckn, isValidVkn } from '@shared/validators'
import { AccountSchema, ProductSchema } from '@shared/schemas'
import { toCsv, toSpreadsheetXml } from '@services/export'
import { accountInput, makeIban, makeTckn, makeVkn, productInput } from './helpers'

describe('para ve miktar (floating point yok)', () => {
  it('Türkçe girişleri kuruşa çevirir', () => {
    expect(parseMoney('1.234,56')).toBe(123456)
    expect(parseMoney('1234,5')).toBe(123450)
    expect(parseMoney('0,1')).toBe(10)
    expect(parseMoney('1.234')).toBe(123400)
    expect(parseMoney('12.5')).toBe(1250)
    expect(parseMoney('1,234')).toBeNull() // üçüncü ondalık reddedilir
    expect(parseMoney('abc')).toBeNull()
    expect(parseQty('1,5')).toBe(1500)
    expect(parseQty('0,001')).toBe(1)
  })
  it('0,1 + 0,2 tam olarak 0,3 eder', () => {
    expect(parseMoney('0,1')! + parseMoney('0,2')!).toBe(parseMoney('0,3'))
  })
  it('biçimlendirir', () => {
    expect(formatMoney(123456)).toBe('1.234,56 ₺')
    expect(formatMoney(5, 'USD')).toBe('0,05 $')
    expect(formatMoney(-250000)).toBe('-2.500,00 ₺')
    expect(formatDecimal(100)).toBe('1,00')
    expect(formatQty(1500)).toBe('1,5')
    expect(formatQty(2000)).toBe('2')
  })
  it('yarıdan yukarı yuvarlar ve büyük değerlerde taşmaz', () => {
    expect(roundDiv(5, 2)).toBe(3)
    expect(roundDiv(-5, 2)).toBe(-3)
    expect(lineTotal(1500, 333)).toBe(500) // 1,5 × 3,33 = 4,995 → 5,00
    expect(unitFromTotal(1000, 3000)).toBe(333)
    expect(lineTotal(999_999_999_999, 99_999_999_999)).toBeGreaterThan(0)
  })
})

describe('Türkçe metin', () => {
  it('büyük/küçük harf ve Türkçe karakterleri katlar', () => {
    expect(foldTr('KABLO')).toBe('kablo')
    expect(foldTr('IŞIK')).toBe('isik')
    expect(foldTr('İstanbul ŞİŞE ÇÖĞÜ')).toBe('istanbul sise cogu')
    expect(foldTr('ışık')).toBe(foldTr('ISIK'))
  })
  it('kodu normalleştirir', () => {
    expect(normalizeCode('  onf-001 ')).toBe('ONF-001')
  })
  it('LIKE özel karakterlerini kaçırır', () => {
    expect(escapeLike('50%_a\\')).toBe('50\\%\\_a\\\\')
  })
})

describe('kimlik doğrulayıcılar', () => {
  it('VKN, TCKN ve IBAN sağlama basamaklarını denetler', () => {
    expect(isValidVkn(makeVkn('123456789'))).toBe(true)
    expect(isValidVkn('1234567891')).toBe(false)
    expect(isValidTckn(makeTckn('123456789'))).toBe(true)
    expect(isValidTckn('12345678901')).toBe(false)
    expect(isValidTckn('01234567890')).toBe(false)
    const iban = makeIban('0006100519786457841326')
    expect(isValidIban(iban)).toBe(true)
    expect(isValidIban(iban.replace(/(.{4})/g, '$1 '))).toBe(true)
    expect(isValidIban('TR000006100519786457841326')).toBe(false)
  })
})

describe('şemalar', () => {
  it('ürün şeması zorunlu alanları ve KDV aralığını denetler', () => {
    expect(ProductSchema.safeParse(productInput()).success).toBe(true)
    expect(ProductSchema.safeParse(productInput({ name: '  ' })).success).toBe(false)
    expect(ProductSchema.safeParse(productInput({ unitId: '' })).success).toBe(false)
    expect(ProductSchema.safeParse(productInput({ vatRate: 120 })).success).toBe(false)
    expect(ProductSchema.safeParse(productInput({ minStockMilli: 5000, maxStockMilli: 1000 })).success).toBe(false)
  })
  it('cari şeması vergi no, e-posta ve açılış tutarını denetler', () => {
    expect(AccountSchema.safeParse(accountInput()).success).toBe(true)
    expect(AccountSchema.safeParse(accountInput({ taxNumber: '1234567891' })).success).toBe(false)
    expect(AccountSchema.safeParse(accountInput({ taxNumber: makeVkn('987654321') })).success).toBe(true)
    expect(AccountSchema.safeParse(accountInput({ email: 'yanlis' })).success).toBe(false)
    expect(AccountSchema.safeParse(accountInput({ openingAmountMinor: 100 })).success).toBe(false)
  })
})

describe('dışa aktarma', () => {
  const table = { name: 'T', fileBase: 't', headers: ['A', 'B'], rows: [['=1+1', 12.5], ['a;b "c"', null]] as (string | number | null)[][] }
  it('CSV: BOM, noktalı virgül, ondalık virgül ve formül koruması', () => {
    const csv = toCsv(table)
    expect(csv.startsWith('﻿')).toBe(true)
    expect(csv).toContain("'=1+1;12,5")
    expect(csv).toContain('"a;b ""c"""')
  })
  it('Excel XML: sayı ve metin hücreleri', () => {
    const xml = toSpreadsheetXml(table)
    expect(xml).toContain('<Data ss:Type="Number">12.5</Data>')
    expect(xml).toContain('Excel.Sheet')
  })
})
