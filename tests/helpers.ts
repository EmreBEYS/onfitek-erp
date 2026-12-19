import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Db } from '@database/connection'
import { loadMigrations, migrate } from '@database/migrate'
import { createContext, type AppContext } from '@services/app'
import { Logger } from '@services/logger'
import type { AccountInput, MovementCreateInput, ProductInput } from '@shared/schemas'

export const MIGRATIONS_DIR = resolve(__dirname, '../migrations')
export const DEFAULT_WAREHOUSE = '00000000-0000-4000-8000-000000000201'
export const UNIT_ADET = '00000000-0000-4000-8000-000000000101'
export const UNIT_KG = '00000000-0000-4000-8000-000000000102'

const tempDirs: string[] = []
export function tempDir(): string {
  const d = mkdtempSync(join(tmpdir(), 'onfitek-test-'))
  tempDirs.push(d)
  return d
}
export function cleanupTempDirs(): void {
  for (const d of tempDirs.splice(0)) rmSync(d, { recursive: true, force: true })
}

export function openMigrated(path = ':memory:'): Db {
  const db = Db.open(path)
  migrate(db, loadMigrations(MIGRATIONS_DIR))
  return db
}

export function createTestContext(path = ':memory:'): AppContext {
  return createContext(openMigrated(path), new Logger(tempDir(), 'error'))
}

export function productInput(over: Partial<ProductInput> = {}): ProductInput {
  return {
    code: 'ONF-001', barcode: '', name: 'USB Kablosu', categoryId: '', brandId: '', model: '', unitId: UNIT_ADET,
    purchasePriceMinor: 1000, salePriceMinor: 1500, vatRate: 20, currency: 'TRY', minStockMilli: 0, maxStockMilli: 0,
    description: '', active: true, ...over
  }
}

export function movementInput(productId: string, over: Partial<MovementCreateInput> = {}): MovementCreateInput {
  return {
    type: 'in', productId, warehouseId: DEFAULT_WAREHOUSE, targetWarehouseId: '', quantityMilli: 10_000,
    unitCostMinor: 1000, movementDate: new Date().toISOString(), description: '', ...over
  }
}

/** Resmi algoritmalarla geçerli test kimlik numaraları üretir (gerçek kişi/firma değildir). */
export function makeVkn(first9: string): string {
  let sum = 0
  for (let i = 0; i < 9; i++) {
    const tmp = (Number(first9[i]) + (9 - i)) % 10
    const p = (tmp * 2 ** (9 - i)) % 9
    sum += tmp !== 0 && p === 0 ? 9 : p
  }
  return first9 + String((10 - (sum % 10)) % 10)
}

export function makeTckn(first9: string): string {
  const d = first9.split('').map(Number)
  const d10 = (((d[0]! + d[2]! + d[4]! + d[6]! + d[8]!) * 7 - (d[1]! + d[3]! + d[5]! + d[7]!)) % 10 + 10) % 10
  const d11 = (d.reduce((a, b) => a + b, 0) + d10) % 10
  return first9 + String(d10) + String(d11)
}

export function makeIban(bban22: string): string {
  const digits = (bban22 + '2927' + '00').replace(/\D/g, '')
  let rem = 0
  for (const ch of digits) rem = (rem * 10 + Number(ch)) % 97
  return 'TR' + String(98 - rem).padStart(2, '0') + bban22
}

export function accountInput(over: Partial<AccountInput> = {}): AccountInput {
  return {
    code: '', kind: 'customer', partyType: 'corporate', title: 'Örnek Ticaret Ltd. Şti.', taxNumber: '', taxOffice: '',
    nationalId: '', contactPerson: '', phone: '', email: '', city: '', district: '', address: '', iban: '', currency: 'TRY',
    riskLimitMinor: 0, paymentTermDays: 0, description: '', active: true, openingSide: '', openingAmountMinor: 0, ...over
  }
}
