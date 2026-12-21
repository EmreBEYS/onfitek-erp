import { z } from 'zod'
import { CURRENCIES, MAX_MONEY_MINOR, MAX_QTY_MILLI } from './money'
import { isValidEmail, isValidIban, isValidTckn, isValidVkn } from './validators'

/**
 * Hem renderer formlarında hem main tarafındaki IPC doğrulamasında kullanılan şemalar.
 * Dönüştürme (transform) içermezler; girdi ve çıktı tipleri aynıdır. Boş seçenekler '' ile gösterilir.
 */

const text = (max: number) => z.string().trim().max(max, `En fazla ${max} karakter olabilir`)
const required = (max: number, label = 'Bu alan') =>
  z.string().trim().min(1, `${label} zorunludur`).max(max, `En fazla ${max} karakter olabilir`)
const money = z
  .number('Geçerli bir tutar girin')
  .int()
  .min(0, 'Tutar negatif olamaz')
  .max(MAX_MONEY_MINOR, 'Tutar çok büyük')
const qty = z
  .number('Geçerli bir miktar girin')
  .int()
  .min(0, 'Miktar negatif olamaz')
  .max(MAX_QTY_MILLI, 'Miktar çok büyük')
const currency = z.enum(CURRENCIES, 'Geçerli bir para birimi seçin')
const isoDate = z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Geçerli bir tarih girin')
const optionalIsoDate = z.string().refine((v) => v === '' || !Number.isNaN(Date.parse(v)), 'Geçerli bir tarih girin')

export const IdSchema = z.object({ id: z.string().min(1) })
export const EmptySchema = z.object({}).optional()

// ---------- Ayarlar / firma ----------
export const CompanySchema = z.object({
  name: required(200, 'Firma unvanı'),
  taxOffice: text(100),
  taxNumber: text(11).refine((v) => v === '' || /^\d{10,11}$/.test(v), 'Vergi numarası 10 ya da 11 haneli olmalıdır'),
  phone: text(40),
  email: text(120).refine((v) => v === '' || isValidEmail(v), 'Geçerli bir e-posta girin'),
  address: text(300),
  city: text(80),
  district: text(80),
  currency
})
export type CompanyInput = z.infer<typeof CompanySchema>

export const AppSettingsSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']),
  allowNegativeStock: z.boolean(),
  /** Açıkken risk limitini aşan satış engellenir; kapalıyken yalnızca uyarı verilir. */
  blockOnRiskLimit: z.boolean()
})
export type AppSettings = z.infer<typeof AppSettingsSchema>

// ---------- Sayfalama ----------
const paging = {
  page: z.number().int().min(1).max(100000).optional(),
  pageSize: z.number().int().min(1).max(500).optional()
}
const sortDir = z.enum(['asc', 'desc']).optional()
const activeFilter = z.enum(['all', 'active', 'passive']).optional()

// ---------- Tanımlar (kategori, marka, birim, depo) ----------
export const LOOKUP_KINDS = ['categories', 'brands', 'units'] as const
export type LookupKind = (typeof LOOKUP_KINDS)[number]

export const LookupListSchema = z.object({ kind: z.enum(LOOKUP_KINDS), includePassive: z.boolean().optional() })
export const LookupSaveSchema = z.object({
  kind: z.enum(LOOKUP_KINDS),
  id: z.string().optional(),
  name: required(80, 'Ad'),
  allowDecimal: z.boolean().optional(),
  active: z.boolean().optional()
})
export type LookupSaveInput = z.infer<typeof LookupSaveSchema>

export const WarehouseSaveSchema = z.object({
  id: z.string().optional(),
  code: text(20),
  name: required(80, 'Depo adı'),
  address: text(300),
  isDefault: z.boolean(),
  active: z.boolean()
})
export type WarehouseSaveInput = z.infer<typeof WarehouseSaveSchema>

// ---------- Stok kartı ----------
export const ProductSchema = z
  .object({
    code: text(40),
    barcode: text(64),
    name: required(200, 'Ürün adı'),
    categoryId: z.string(),
    brandId: z.string(),
    model: text(100),
    unitId: z.string().min(1, 'Birim seçin'),
    purchasePriceMinor: money,
    salePriceMinor: money,
    vatRate: z.number('KDV oranı girin').int().min(0, 'KDV 0-100 arasında olmalı').max(100, 'KDV 0-100 arasında olmalı'),
    currency,
    minStockMilli: qty,
    maxStockMilli: qty,
    description: text(1000),
    active: z.boolean()
  })
  .refine((v) => v.maxStockMilli === 0 || v.maxStockMilli >= v.minStockMilli, {
    path: ['maxStockMilli'],
    message: 'Maksimum stok, minimum stoktan küçük olamaz'
  })
export type ProductInput = z.infer<typeof ProductSchema>

export const ProductUpdateSchema = ProductSchema.safeExtend({ id: z.string().min(1) })
export type ProductUpdateInput = z.infer<typeof ProductUpdateSchema>

export const PRODUCT_SORT_FIELDS = ['code', 'name', 'category', 'brand', 'stock', 'salePrice', 'createdAt'] as const
export const ProductListSchema = z.object({
  q: z.string().max(100).optional(),
  categoryId: z.string().optional(),
  brandId: z.string().optional(),
  warehouseId: z.string().optional(),
  status: activeFilter,
  criticalOnly: z.boolean().optional(),
  sortBy: z.enum(PRODUCT_SORT_FIELDS).optional(),
  sortDir,
  ...paging
})
export type ProductListQuery = z.infer<typeof ProductListSchema>

// ---------- Stok hareketi ----------
export const MOVEMENT_INPUT_TYPES = ['opening', 'in', 'out', 'transfer', 'count'] as const
export type MovementInputType = (typeof MOVEMENT_INPUT_TYPES)[number]

export const MovementCreateSchema = z.object({
  type: z.enum(MOVEMENT_INPUT_TYPES, 'Hareket türü seçin'),
  productId: z.string().min(1, 'Ürün seçin'),
  /** Çıkış ve transferde kaynak; diğer türlerde işlem yapılan depo. */
  warehouseId: z.string().min(1, 'Depo seçin'),
  targetWarehouseId: z.string(),
  /** Sayım türünde sayılan (fiili) miktardır. */
  quantityMilli: qty,
  /** Girişlerde birim maliyet (kuruş). Boş bırakılırsa ürünün alış fiyatı kullanılır. */
  unitCostMinor: money.optional(),
  movementDate: isoDate,
  description: text(300)
})
export type MovementCreateInput = z.infer<typeof MovementCreateSchema>

export const MovementListSchema = z.object({
  q: z.string().max(100).optional(),
  productId: z.string().optional(),
  warehouseId: z.string().optional(),
  type: z.enum(['opening', 'in', 'out', 'transfer', 'count_in', 'count_out']).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  ...paging
})
export type MovementListQuery = z.infer<typeof MovementListSchema>

export const MovementCancelSchema = z.object({ id: z.string().min(1), description: text(300).optional() })

// ---------- Cari ----------
export const ACCOUNT_KINDS = ['customer', 'supplier', 'both'] as const
export type AccountKind = (typeof ACCOUNT_KINDS)[number]
export const PARTY_TYPES = ['individual', 'corporate'] as const

export const AccountSchema = z
  .object({
    code: text(30),
    kind: z.enum(ACCOUNT_KINDS, 'Cari türü seçin'),
    partyType: z.enum(PARTY_TYPES),
    title: required(200, 'Ad soyad / unvan'),
    taxNumber: text(11),
    taxOffice: text(100),
    nationalId: text(11),
    contactPerson: text(100),
    phone: text(40),
    email: text(120),
    city: text(80),
    district: text(80),
    address: text(300),
    iban: text(40),
    currency,
    riskLimitMinor: money,
    paymentTermDays: z.number('Vade gününü girin').int().min(0, 'Vade negatif olamaz').max(3650, 'Vade çok uzun'),
    description: text(1000),
    active: z.boolean(),
    /** Yalnızca oluşturmada: açılış bakiyesi. */
    openingSide: z.enum(['', 'debit', 'credit']),
    openingAmountMinor: money
  })
  .superRefine((v, ctx) => {
    const add = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })
    if (v.taxNumber !== '') {
      if (v.taxNumber.length === 10 ? !isValidVkn(v.taxNumber) : v.taxNumber.length === 11 ? !isValidTckn(v.taxNumber) : true)
        add('taxNumber', 'Geçerli bir vergi numarası (10 hane) ya da T.C. kimlik numarası (11 hane) girin')
    }
    if (v.nationalId !== '' && !isValidTckn(v.nationalId)) add('nationalId', 'Geçerli bir T.C. kimlik numarası girin')
    if (v.email !== '' && !isValidEmail(v.email)) add('email', 'Geçerli bir e-posta girin')
    if (v.iban !== '' && !isValidIban(v.iban)) add('iban', 'Geçerli bir IBAN girin (TR ile başlayan 26 hane)')
    if (v.openingSide === '' && v.openingAmountMinor > 0) add('openingSide', 'Açılış bakiyesi için borç ya da alacak seçin')
    if (v.openingSide !== '' && v.openingAmountMinor === 0) add('openingAmountMinor', 'Açılış tutarını girin')
  })
export type AccountInput = z.infer<typeof AccountSchema>

export const AccountUpdateSchema = AccountSchema.safeExtend({ id: z.string().min(1) })
export type AccountUpdateInput = z.infer<typeof AccountUpdateSchema>

export const ACCOUNT_SORT_FIELDS = ['code', 'title', 'balance', 'city', 'createdAt'] as const
export const AccountListSchema = z.object({
  q: z.string().max(100).optional(),
  /** 'customer' → müşteri + ikisi; 'supplier' → tedarikçi + ikisi */
  kind: z.enum(['all', 'customer', 'supplier', 'both']).optional(),
  status: activeFilter,
  city: z.string().max(80).optional(),
  riskExceededOnly: z.boolean().optional(),
  sortBy: z.enum(ACCOUNT_SORT_FIELDS).optional(),
  sortDir,
  ...paging
})
export type AccountListQuery = z.infer<typeof AccountListSchema>

export const ACCOUNT_MOVEMENT_INPUT_TYPES = ['opening', 'debit', 'credit', 'collection', 'payment'] as const
export const AccountMovementCreateSchema = z.object({
  accountId: z.string().min(1),
  type: z.enum(ACCOUNT_MOVEMENT_INPUT_TYPES, 'İşlem türü seçin'),
  /** Yalnızca açılış bakiyesi için. */
  side: z.enum(['', 'debit', 'credit']),
  amountMinor: money.refine((v) => v > 0, 'Tutar sıfırdan büyük olmalıdır'),
  movementDate: isoDate,
  dueDate: optionalIsoDate,
  description: text(300)
})
export type AccountMovementCreateInput = z.infer<typeof AccountMovementCreateSchema>

export const AccountStatementSchema = z.object({
  accountId: z.string().min(1),
  from: z.string().optional(),
  to: z.string().optional()
})
export type AccountStatementQuery = z.infer<typeof AccountStatementSchema>

export const AccountMovementListSchema = z.object({ accountId: z.string().min(1), ...paging })

// ---------- Satış ----------
export const SalesLineSchema = z.object({
  productId: z.string().min(1, 'Ürün seçin'),
  warehouseId: z.string().min(1, 'Depo seçin'),
  quantityMilli: qty.refine((v) => v > 0, 'Miktar sıfırdan büyük olmalıdır'),
  /** KDV hariç birim fiyat (belge para biriminde, kuruş). */
  unitPriceMinor: money,
  /** İskonto oranı, baz puan: %2,5 = 250. */
  discountBp: z
    .number('Geçerli bir iskonto oranı girin')
    .int('İskonto en fazla iki ondalık olabilir')
    .min(0, 'İskonto %0-100 arasında olmalı')
    .max(10_000, 'İskonto %0-100 arasında olmalı'),
  vatRate: z.number('KDV oranı girin').int().min(0, 'KDV 0-100 arasında olmalı').max(100, 'KDV 0-100 arasında olmalı'),
  description: text(200)
})
export type SalesLineInput = z.infer<typeof SalesLineSchema>

export const SalesCreateSchema = z.object({
  accountId: z.string().min(1, 'Müşteri seçin'),
  documentDate: isoDate,
  /** Boşsa belge tarihi + carinin vade günü. */
  dueDate: optionalIsoDate,
  notes: text(500),
  lines: z.array(SalesLineSchema).min(1, 'En az bir satır girin').max(200, 'En fazla 200 satır girilebilir')
})
export type SalesCreateInput = z.infer<typeof SalesCreateSchema>

export const SalesListSchema = z.object({
  q: z.string().max(100).optional(),
  status: z.enum(['all', 'confirmed', 'cancelled']).optional(),
  accountId: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  ...paging
})
export type SalesListQuery = z.infer<typeof SalesListSchema>

export const SalesCancelSchema = z.object({ id: z.string().min(1), reason: text(300).optional() })

// ---------- Dışa aktarma / genel ----------
export const ExportSchema = z.object({
  dataset: z.enum(['products', 'movements', 'accounts', 'statement', 'sales']),
  format: z.enum(['csv', 'xml']),
  products: ProductListSchema.optional(),
  movements: MovementListSchema.optional(),
  accounts: AccountListSchema.optional(),
  statement: AccountStatementSchema.optional(),
  sales: SalesListSchema.optional()
})
export type ExportInput = z.infer<typeof ExportSchema>

export const GlobalSearchSchema = z.object({ q: z.string().trim().min(1).max(100) })
