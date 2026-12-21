import { audit, newId, nextNumber, nowIso, type Db } from '@database/connection'
import { AppError } from '@shared/errors'
import { lineTotal, MAX_MONEY_MINOR, unitFromTotal } from '@shared/money'
import type {
  LookupKind,
  LookupSaveInput,
  MovementCreateInput,
  MovementListQuery,
  ProductInput,
  ProductListQuery,
  ProductUpdateInput,
  WarehouseSaveInput
} from '@shared/schemas'
import { emptyToNull, foldTr, normalizeCode } from '@shared/text'
import type {
  LookupItem,
  MovementResult,
  MovementRow,
  MovementType,
  Page,
  ProductDetail,
  ProductRow,
  Warehouse
} from '@shared/types'
import { bool, ensureExists, getSetting, SOURCE_LABEL, toPage, type SourceRef } from '../common'
import * as repo from './repository'

const INBOUND: MovementType[] = ['opening', 'in', 'count_in']

function productSearchText(code: string, barcode: string | null, name: string, model: string | null): string {
  return foldTr([code, barcode, name, model].filter(Boolean).join(' '))
}

export class InventoryService {
  constructor(private readonly db: Db) {}

  /* ------------------------------------------------------------ tanımlar */

  listLookups(kind: LookupKind, includePassive = true): LookupItem[] {
    return repo.listLookups(this.db, kind, includePassive)
  }

  saveLookup(input: LookupSaveInput): LookupItem {
    const { db } = this
    const table = input.kind // şemadan gelen sabit değerlerden biri (categories | brands | units)
    return db.transaction(() => {
      const name = input.name.trim()
      const key = foldTr(name)
      const clash = db.get<{ id: string }>(`SELECT id FROM ${table} WHERE name_key = ? AND id <> ?`, [key, input.id ?? ''])
      if (clash) throw new AppError('DUPLICATE', 'Bu ad zaten kayıtlı', { name: 'Bu ad zaten kayıtlı' })
      const now = nowIso()
      let id = input.id
      if (id) {
        ensureExists(db.get(`SELECT id FROM ${table} WHERE id = ?`, [id]), 'Kayıt')
        if (table === 'units') {
          const used = db.get('SELECT 1 FROM stock_movements m JOIN products p ON p.id = m.product_id WHERE p.unit_id = ? LIMIT 1', [id])
          const cur = db.get<{ allow_decimal: number }>('SELECT allow_decimal FROM units WHERE id = ?', [id])
          if (used && cur && bool(cur.allow_decimal) && !input.allowDecimal) {
            throw new AppError('CONFLICT', 'Hareketi bulunan birimde ondalık miktar kapatılamaz')
          }
          db.run('UPDATE units SET name = ?, name_key = ?, allow_decimal = ?, active = ?, updated_at = ? WHERE id = ?', [
            name, key, input.allowDecimal ? 1 : 0, input.active === false ? 0 : 1, now, id
          ])
        } else {
          db.run(`UPDATE ${table} SET name = ?, name_key = ?, active = ?, updated_at = ? WHERE id = ?`, [
            name, key, input.active === false ? 0 : 1, now, id
          ])
        }
        audit(db, table, id, 'update', { name })
      } else {
        id = newId()
        if (table === 'units') {
          db.run('INSERT INTO units (id, name, name_key, allow_decimal, created_at, updated_at) VALUES (?,?,?,?,?,?)', [
            id, name, key, input.allowDecimal ? 1 : 0, now, now
          ])
        } else {
          db.run(`INSERT INTO ${table} (id, name, name_key, created_at, updated_at) VALUES (?,?,?,?,?)`, [id, name, key, now, now])
        }
        audit(db, table, id, 'create', { name })
      }
      return ensureExists(repo.getLookup(db, input.kind, id), 'Kayıt')
    })
  }

  listWarehouses(): Warehouse[] {
    return repo.listWarehouses(this.db)
  }

  saveWarehouse(input: WarehouseSaveInput): Warehouse {
    const { db } = this
    return db.transaction(() => {
      const name = input.name.trim()
      const key = foldTr(name)
      const now = nowIso()
      let id = input.id
      let code = normalizeCode(input.code)
      if (!code) code = nextNumber(db, 'warehouse', 'DEP')
      if (db.get('SELECT 1 FROM warehouses WHERE code = ? AND id <> ?', [code, id ?? ''])) {
        throw new AppError('DUPLICATE', 'Bu depo kodu zaten kullanılıyor', { code: 'Bu depo kodu zaten kullanılıyor' })
      }
      if (db.get('SELECT 1 FROM warehouses WHERE name_key = ? AND id <> ?', [key, id ?? ''])) {
        throw new AppError('DUPLICATE', 'Bu depo adı zaten kayıtlı', { name: 'Bu depo adı zaten kayıtlı' })
      }
      if (id) {
        const cur = ensureExists(db.get<{ is_default: number }>('SELECT is_default FROM warehouses WHERE id = ?', [id]), 'Depo')
        if (!input.active && bool(cur.is_default) && !input.isDefault) {
          throw new AppError('CONFLICT', 'Varsayılan depo pasife alınamaz; önce başka bir depoyu varsayılan yapın')
        }
        db.run('UPDATE warehouses SET code=?, name=?, name_key=?, address=?, active=?, updated_at=? WHERE id=?', [
          code, name, key, emptyToNull(input.address), input.active ? 1 : 0, now, id
        ])
        audit(db, 'warehouses', id, 'update', { name })
      } else {
        id = newId()
        db.run(
          'INSERT INTO warehouses (id, code, name, name_key, address, is_default, active, created_at, updated_at) VALUES (?,?,?,?,?,0,?,?,?)',
          [id, code, name, key, emptyToNull(input.address), input.active ? 1 : 0, now, now]
        )
        audit(db, 'warehouses', id, 'create', { name })
      }
      if (input.isDefault) {
        db.run('UPDATE warehouses SET is_default = CASE WHEN id = ? THEN 1 ELSE 0 END, active = CASE WHEN id = ? THEN 1 ELSE active END', [id, id])
      }
      return ensureExists(repo.listWarehouses(db).find((w) => w.id === id), 'Depo')
    })
  }

  /* ---------------------------------------------------------- stok kartı */

  listProducts(q: ProductListQuery, all = false): Page<ProductRow> {
    const { rows, total } = repo.listProducts(this.db, q, all)
    return toPage(rows, total, q, all)
  }

  getProduct(id: string): ProductDetail {
    const p = ensureExists(repo.getProduct(this.db, id), 'Stok kartı')
    return {
      ...p,
      balances: repo.productBalances(this.db, id),
      movementCount: this.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM stock_movements WHERE product_id = ?', [id])?.n ?? 0
    }
  }

  createProduct(input: ProductInput): ProductRow {
    const { db } = this
    return db.transaction(() => {
      let code = normalizeCode(input.code)
      if (!code) {
        do code = nextNumber(db, 'product', 'STK')
        while (db.get('SELECT 1 FROM products WHERE code = ?', [code]))
      }
      const id = newId()
      this.assertProductRules(input, code, id)
      const now = nowIso()
      const barcode = emptyToNull(input.barcode)
      const model = emptyToNull(input.model)
      db.run(
        `INSERT INTO products (id, code, barcode, name, category_id, brand_id, model, unit_id,
           purchase_price_minor, sale_price_minor, vat_rate, currency, min_stock_milli, max_stock_milli,
           description, active, search_text, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          id, code, barcode, input.name.trim(), emptyToNull(input.categoryId), emptyToNull(input.brandId), model,
          input.unitId, input.purchasePriceMinor, input.salePriceMinor, input.vatRate, input.currency,
          input.minStockMilli, input.maxStockMilli, emptyToNull(input.description), input.active ? 1 : 0,
          productSearchText(code, barcode, input.name, model), now, now
        ]
      )
      audit(db, 'products', id, 'create', { code })
      return ensureExists(repo.getProduct(db, id), 'Stok kartı')
    })
  }

  updateProduct(input: ProductUpdateInput): ProductRow {
    const { db } = this
    return db.transaction(() => {
      const cur = ensureExists(
        db.get<{ code: string; unit_id: string }>('SELECT code, unit_id FROM products WHERE id = ?', [input.id]),
        'Stok kartı'
      )
      const code = normalizeCode(input.code) || cur.code
      this.assertProductRules(input, code, input.id)
      if (input.unitId !== cur.unit_id && repo.productHasMovements(db, input.id)) {
        throw new AppError('CONFLICT', 'Hareketi bulunan ürünün birimi değiştirilemez', {
          unitId: 'Hareketi bulunan ürünün birimi değiştirilemez'
        })
      }
      const barcode = emptyToNull(input.barcode)
      const model = emptyToNull(input.model)
      db.run(
        `UPDATE products SET code=?, barcode=?, name=?, category_id=?, brand_id=?, model=?, unit_id=?,
           purchase_price_minor=?, sale_price_minor=?, vat_rate=?, currency=?, min_stock_milli=?, max_stock_milli=?,
           description=?, active=?, search_text=?, updated_at=? WHERE id=?`,
        [
          code, barcode, input.name.trim(), emptyToNull(input.categoryId), emptyToNull(input.brandId), model,
          input.unitId, input.purchasePriceMinor, input.salePriceMinor, input.vatRate, input.currency,
          input.minStockMilli, input.maxStockMilli, emptyToNull(input.description), input.active ? 1 : 0,
          productSearchText(code, barcode, input.name, model), nowIso(), input.id
        ]
      )
      audit(db, 'products', input.id, 'update', { code })
      return ensureExists(repo.getProduct(db, input.id), 'Stok kartı')
    })
  }

  /** Ürünler fiziksel olarak silinmez; pasife alınır. */
  setProductActive(id: string, active: boolean): ProductRow {
    const { db } = this
    return db.transaction(() => {
      ensureExists(db.get('SELECT id FROM products WHERE id = ?', [id]), 'Stok kartı')
      db.run('UPDATE products SET active = ?, updated_at = ? WHERE id = ?', [active ? 1 : 0, nowIso(), id])
      audit(db, 'products', id, active ? 'activate' : 'deactivate')
      return ensureExists(repo.getProduct(db, id), 'Stok kartı')
    })
  }

  private assertProductRules(input: ProductInput, code: string, selfId: string): void {
    const { db } = this
    if (db.get('SELECT 1 FROM products WHERE code = ? AND id <> ?', [code, selfId])) {
      throw new AppError('DUPLICATE', `${code} stok kodu zaten kullanılıyor`, { code: 'Bu stok kodu zaten kullanılıyor' })
    }
    const barcode = emptyToNull(input.barcode)
    if (barcode && db.get('SELECT 1 FROM products WHERE barcode = ? AND id <> ?', [barcode, selfId])) {
      throw new AppError('DUPLICATE', 'Bu barkod başka bir üründe kayıtlı', { barcode: 'Bu barkod başka bir üründe kayıtlı' })
    }
    const unit = db.get<{ active: number }>('SELECT active FROM units WHERE id = ?', [input.unitId])
    if (!unit) throw new AppError('VALIDATION', 'Birim bulunamadı', { unitId: 'Birim bulunamadı' })
    if (input.categoryId && !db.get('SELECT 1 FROM categories WHERE id = ?', [input.categoryId])) {
      throw new AppError('VALIDATION', 'Kategori bulunamadı', { categoryId: 'Kategori bulunamadı' })
    }
    if (input.brandId && !db.get('SELECT 1 FROM brands WHERE id = ?', [input.brandId])) {
      throw new AppError('VALIDATION', 'Marka bulunamadı', { brandId: 'Marka bulunamadı' })
    }
  }

  /* ------------------------------------------------------------ hareketler */

  listMovements(q: MovementListQuery, all = false): Page<MovementRow> {
    const { rows, total } = repo.listMovements(this.db, q, all)
    return toPage(rows, total, q, all)
  }

  private allowNegative(): boolean {
    return getSetting(this.db, 'allow_negative_stock', '0') === '1'
  }

  private requireWarehouse(id: string, field: string): void {
    const w = this.db.get<{ active: number }>('SELECT active FROM warehouses WHERE id = ?', [id])
    if (!w) throw new AppError('VALIDATION', 'Depo bulunamadı', { [field]: 'Depo bulunamadı' })
    if (!bool(w.active)) throw new AppError('VALIDATION', 'Pasif depoya hareket girilemez', { [field]: 'Depo pasif' })
  }

  private assertStock(productId: string, warehouseId: string, needed: number, unitName: string): void {
    if (this.allowNegative()) return
    const have = repo.warehouseBalance(this.db, productId, warehouseId)
    if (have < needed) {
      const wh = this.db.get<{ name: string }>('SELECT name FROM warehouses WHERE id = ?', [warehouseId])?.name ?? ''
      throw new AppError(
        'INSUFFICIENT_STOCK',
        `Yetersiz stok: ${wh} deposunda ${fmt(have)} ${unitName} var, ${fmt(needed)} ${unitName} gerekiyor`,
        { quantityMilli: 'Yetersiz stok' }
      )
    }
  }

  /**
   * Stok hareketi oluşturur. Tüm işlem tek transaction'da yapılır; hata olursa hiçbir kayıt kalmaz.
   * Giriş maliyeti verilen birim maliyettir; çıkış, transfer ve sayım eksiği hareketli ağırlıklı
   * ortalama maliyetle değerlenir.
   */
  createMovement(input: MovementCreateInput, sourceDoc?: SourceRef): MovementResult {
    const { db } = this
    return db.transaction(() => {
      const product = ensureExists(repo.getProduct(db, input.productId), 'Stok kartı')
      if (!product.active) throw new AppError('VALIDATION', 'Pasif stok kartına hareket girilemez', { productId: 'Ürün pasif' })
      this.requireWarehouse(input.warehouseId, 'warehouseId')
      const date = new Date(input.movementDate).toISOString()
      const warnings: string[] = []
      const basis = repo.costBasis(db, product.id)
      const avg = basis.qty > 0 ? unitFromTotal(basis.value, basis.qty) : 0

      let type: MovementType
      let qty = input.quantityMilli
      let source: string | null = null
      let target: string | null = null
      let unitCost: number
      let total: number

      if (input.type === 'count') {
        const current = repo.warehouseBalance(db, product.id, input.warehouseId)
        const diff = qty - current
        this.assertDecimal(product, qty)
        if (diff === 0) return { movement: null, warnings: ['Sayım miktarı mevcut bakiyeyle aynı; hareket oluşturulmadı.'] }
        qty = Math.abs(diff)
        if (diff > 0) {
          type = 'count_in'
          target = input.warehouseId
          unitCost = avg || product.purchasePriceMinor
          total = lineTotal(qty, unitCost)
        } else {
          type = 'count_out'
          source = input.warehouseId
          ;({ unitCost, total } = this.outCost(basis, avg, qty))
        }
      } else {
        if (qty <= 0) throw new AppError('VALIDATION', 'Miktar sıfırdan büyük olmalıdır', { quantityMilli: 'Miktar sıfırdan büyük olmalıdır' })
        this.assertDecimal(product, qty)
        if (input.type === 'opening' || input.type === 'in') {
          type = input.type
          target = input.warehouseId
          if (input.unitCostMinor === undefined && product.currency !== 'TRY') {
            throw new AppError('VALIDATION', 'Ürünün para birimi TRY değil; birim maliyeti (TRY) girin', {
              unitCostMinor: 'Birim maliyet girin'
            })
          }
          unitCost = input.unitCostMinor ?? product.purchasePriceMinor
          total = lineTotal(qty, unitCost)
        } else if (input.type === 'out') {
          type = 'out'
          source = input.warehouseId
          this.assertStock(product.id, source, qty, product.unitName)
          ;({ unitCost, total } = this.outCost(basis, avg, qty))
        } else {
          type = 'transfer'
          source = input.warehouseId
          if (!input.targetWarehouseId) {
            throw new AppError('VALIDATION', 'Hedef depoyu seçin', { targetWarehouseId: 'Hedef depoyu seçin' })
          }
          if (input.targetWarehouseId === source) {
            throw new AppError('VALIDATION', 'Kaynak ve hedef depo aynı olamaz', { targetWarehouseId: 'Kaynak ve hedef depo aynı olamaz' })
          }
          this.requireWarehouse(input.targetWarehouseId, 'targetWarehouseId')
          target = input.targetWarehouseId
          this.assertStock(product.id, source, qty, product.unitName)
          unitCost = avg
          total = lineTotal(qty, avg)
        }
      }
      if (type === 'count_out' && source) this.assertStock(product.id, source, qty, product.unitName)

      const id = this.insertMovement({
        type, productId: product.id, source, target, qty, unitCost, total, date,
        description: emptyToNull(input.description), reversalOf: null, ref: sourceDoc ?? null
      })
      return { movement: ensureExists(repo.getMovement(db, id), 'Hareket'), warnings }
    })
  }

  /** Çıkış maliyeti: son parça çıkarken artık değer kalmaması için toplam değer tamamen tüketilir. */
  private outCost(basis: { qty: number; value: number }, avg: number, qty: number) {
    if (basis.qty > 0 && qty === basis.qty) return { unitCost: unitFromTotal(basis.value, qty), total: basis.value }
    return { unitCost: avg, total: lineTotal(qty, avg) }
  }

  private assertDecimal(product: ProductRow, qty: number): void {
    if (!product.allowDecimal && qty % 1000 !== 0) {
      throw new AppError('VALIDATION', `${product.unitName} birimi ondalıklı miktar kabul etmez`, {
        quantityMilli: 'Tam sayı girin'
      })
    }
  }

  private insertMovement(m: {
    type: MovementType
    productId: string
    source: string | null
    target: string | null
    qty: number
    unitCost: number
    total: number
    date: string
    description: string | null
    reversalOf: string | null
    ref: SourceRef | null
  }): string {
    const { db } = this
    if (!Number.isSafeInteger(m.total) || m.total > MAX_MONEY_MINOR * 100) {
      throw new AppError('VALIDATION', 'Hareket tutarı çok büyük; miktarı veya birim maliyeti küçültün', { quantityMilli: 'Tutar çok büyük' })
    }
    const id = newId()
    const no = nextNumber(db, 'stock_movement', 'SH')
    try {
      db.run(
        `INSERT INTO stock_movements (id, movement_no, product_id, source_warehouse_id, target_warehouse_id, type,
           quantity_milli, unit_cost_minor, total_cost_minor, movement_date, description, reversal_of, source_type,
           source_id, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [id, no, m.productId, m.source, m.target, m.type, m.qty, m.unitCost, m.total, m.date, m.description, m.reversalOf,
          m.ref?.type ?? null, m.ref?.id ?? null, nowIso()]
      )
    } catch (e) {
      if (m.reversalOf && String(e).includes('UNIQUE')) throw new AppError('CONFLICT', 'Bu hareket zaten iptal edilmiş')
      throw e
    }
    audit(db, 'stock_movements', id, m.reversalOf ? 'reverse' : 'create', { no, type: m.type })
    return id
  }

  /**
   * İptal: fiziksel silme yok; ters yönde yeni bir hareket oluşturulur. Aynı hareket iki kez iptal edilemez.
   * Bir belgeye (ör. satış fişi) bağlı hareket yalnızca o belgenin iptaliyle (`bySource`) iptal edilebilir.
   */
  cancelMovement(id: string, description?: string, bySource?: SourceRef): MovementRow {
    const { db } = this
    return db.transaction(() => {
      const orig = ensureExists(repo.getMovement(db, id), 'Hareket')
      if (orig.sourceType && (orig.sourceType !== bySource?.type || orig.sourceId !== bySource.id)) {
        throw new AppError(
          'CONFLICT',
          `Bu hareket ${orig.sourceNo || 'bir belge'} numaralı ${SOURCE_LABEL[orig.sourceType] ?? 'belgeye'} bağlı; iptal için belgeyi iptal edin`
        )
      }
      if (orig.reversalOf) throw new AppError('CONFLICT', 'İptal hareketi tekrar iptal edilemez')
      if (orig.reversedById) throw new AppError('CONFLICT', `Bu hareket zaten iptal edilmiş (${orig.reversedByNo})`)
      const product = ensureExists(repo.getProduct(db, orig.productId), 'Stok kartı')

      let type: MovementType
      let source: string | null = null
      let target: string | null = null
      if (INBOUND.includes(orig.type)) {
        type = 'out'
        source = orig.targetWarehouseId
        this.assertStock(orig.productId, source, orig.quantityMilli, product.unitName)
      } else if (orig.type === 'out' || orig.type === 'count_out') {
        type = 'in'
        target = orig.sourceWarehouseId
      } else {
        type = 'transfer'
        source = orig.targetWarehouseId
        target = orig.sourceWarehouseId
        this.assertStock(orig.productId, source, orig.quantityMilli, product.unitName)
      }
      const note = [`İptal: ${orig.movementNo}`, description?.trim()].filter(Boolean).join(' - ')
      const newIdValue = this.insertMovement({
        type, productId: orig.productId, source, target, qty: orig.quantityMilli,
        unitCost: orig.unitCostMinor, total: orig.totalCostMinor, date: nowIso(), description: note, reversalOf: orig.id,
        ref: orig.sourceType ? { type: orig.sourceType as SourceRef['type'], id: orig.sourceId } : null
      })
      return ensureExists(repo.getMovement(db, newIdValue), 'Hareket')
    })
  }
}

function fmt(milli: number): string {
  return (milli / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 3 })
}
