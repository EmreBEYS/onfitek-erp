import type { Currency } from './money'
import type { AccountKind } from './schemas'

export interface Page<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export interface Company {
  id: string
  name: string
  taxOffice: string
  taxNumber: string
  phone: string
  email: string
  address: string
  city: string
  district: string
  currency: Currency
}

export interface AppInfo {
  name: string
  version: string
  electron: string
  node: string
  chrome: string
  platform: string
  dataDir: string
  dbPath: string
  logDir: string
  schemaVersion: number
}

export interface LookupItem {
  id: string
  name: string
  allowDecimal: boolean
  active: boolean
  usageCount: number
}

export interface Warehouse {
  id: string
  code: string
  name: string
  address: string
  isDefault: boolean
  active: boolean
  movementCount: number
}

export interface ProductRow {
  id: string
  code: string
  barcode: string
  name: string
  categoryId: string
  categoryName: string
  brandId: string
  brandName: string
  model: string
  unitId: string
  unitName: string
  allowDecimal: boolean
  purchasePriceMinor: number
  salePriceMinor: number
  vatRate: number
  currency: Currency
  minStockMilli: number
  maxStockMilli: number
  description: string
  active: boolean
  createdAt: string
  updatedAt: string
  /** Hareketlerden hesaplanan toplam bakiye. */
  stockMilli: number
  /** Hareketli ağırlıklı ortalama birim maliyet (kuruş). */
  avgCostMinor: number
  stockValueMinor: number
  critical: boolean
}

export interface WarehouseBalance {
  warehouseId: string
  warehouseName: string
  quantityMilli: number
}

export interface ProductDetail extends ProductRow {
  balances: WarehouseBalance[]
  movementCount: number
}

export type MovementType = 'opening' | 'in' | 'out' | 'transfer' | 'count_in' | 'count_out'

export interface MovementRow {
  id: string
  movementNo: string
  productId: string
  productCode: string
  productName: string
  unitName: string
  type: MovementType
  sourceWarehouseId: string
  sourceWarehouseName: string
  targetWarehouseId: string
  targetWarehouseName: string
  quantityMilli: number
  unitCostMinor: number
  totalCostMinor: number
  movementDate: string
  description: string
  reversalOf: string
  reversalOfNo: string
  reversedById: string
  reversedByNo: string
  createdAt: string
}

export interface MovementResult {
  movement: MovementRow | null
  /** Sayım türünde fark yoksa hareket oluşmaz. */
  warnings: string[]
}

export interface DashboardData {
  productCount: number
  customerCount: number
  supplierCount: number
  criticalCount: number
  stockCostMinor: number
  currency: Currency
  recentMovements: MovementRow[]
  criticalProducts: ProductRow[]
  flow: { day: string; inMinor: number; outMinor: number }[]
}

export interface AccountRow {
  id: string
  code: string
  kind: AccountKind
  partyType: 'individual' | 'corporate'
  title: string
  taxNumber: string
  taxOffice: string
  nationalId: string
  contactPerson: string
  phone: string
  email: string
  city: string
  district: string
  address: string
  iban: string
  currency: Currency
  riskLimitMinor: number
  paymentTermDays: number
  description: string
  active: boolean
  createdAt: string
  updatedAt: string
  debitMinor: number
  creditMinor: number
  /** Borç − alacak. Pozitif: cari bize borçlu. Negatif: biz cariye borçluyuz. */
  balanceMinor: number
  riskExceeded: boolean
}

export type AccountMovementType = 'opening' | 'debit' | 'credit' | 'collection' | 'payment' | 'reversal'

export interface AccountMovementRow {
  id: string
  movementNo: string
  accountId: string
  type: AccountMovementType
  debitMinor: number
  creditMinor: number
  currency: Currency
  movementDate: string
  dueDate: string
  description: string
  reversalOf: string
  reversalOfNo: string
  reversedById: string
  reversedByNo: string
  createdAt: string
}

export interface AccountMovementResult {
  movement: AccountMovementRow
  warnings: string[]
}

export interface StatementRow extends AccountMovementRow {
  balanceMinor: number
}

export interface AccountStatement {
  account: AccountRow
  from: string
  to: string
  /** Başlangıç tarihinden önceki devir bakiyesi. */
  carriedBalanceMinor: number
  rows: StatementRow[]
  totalDebitMinor: number
  totalCreditMinor: number
  closingBalanceMinor: number
}

export interface GlobalSearchResult {
  products: ProductRow[]
  accounts: AccountRow[]
}

export interface ExportResult {
  saved: boolean
  path?: string
  rowCount?: number
}
