import type { Db } from '@database/connection'
import type { LookupKind, MovementListQuery, ProductListQuery } from '@shared/schemas'
import type { Currency } from '@shared/money'
import { unitFromTotal } from '@shared/money'
import type {
  LookupItem,
  MovementRow,
  ProductRow,
  Warehouse,
  WarehouseBalance
} from '@shared/types'
import { addDateRange, bool, likePattern, pageParams } from '../common'

/* ------------------------------------------------------------------ ürünler */

interface ProductRaw extends Omit<ProductRow, 'allowDecimal' | 'active' | 'critical' | 'avgCostMinor' | 'currency'> {
  allowDecimal: number
  active: number
  critical: number
  currency: string
}

const PRODUCT_SELECT = `
  SELECT p.id, p.code, COALESCE(p.barcode, '') AS barcode, p.name,
         COALESCE(p.category_id, '') AS categoryId, COALESCE(c.name, '') AS categoryName,
         COALESCE(p.brand_id, '') AS brandId, COALESCE(b.name, '') AS brandName,
         COALESCE(p.model, '') AS model, p.unit_id AS unitId, u.name AS unitName, u.allow_decimal AS allowDecimal,
         p.purchase_price_minor AS purchasePriceMinor, p.sale_price_minor AS salePriceMinor,
         p.vat_rate AS vatRate, p.currency AS currency,
         p.min_stock_milli AS minStockMilli, p.max_stock_milli AS maxStockMilli,
         COALESCE(p.description, '') AS description, p.active AS active,
         p.created_at AS createdAt, p.updated_at AS updatedAt,
         COALESCE(s.qty, 0) AS stockMilli, COALESCE(t.val, 0) AS stockValueMinor,
         CASE WHEN p.active = 1 AND p.min_stock_milli > 0 AND COALESCE(t.qty, 0) <= p.min_stock_milli
              THEN 1 ELSE 0 END AS critical,
         COALESCE(t.qty, 0) AS totalQty
    FROM products p
    JOIN units u ON u.id = p.unit_id
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN brands b ON b.id = p.brand_id
    LEFT JOIN (SELECT product_id, SUM(delta_milli) AS qty, SUM(delta_value_minor) AS val
                 FROM v_stock_effects GROUP BY product_id) t ON t.product_id = p.id
`

function mapProduct(r: ProductRaw & { totalQty: number }): ProductRow {
  const { totalQty, ...rest } = r
  return {
    ...rest,
    currency: r.currency as Currency,
    allowDecimal: bool(r.allowDecimal),
    active: bool(r.active),
    critical: bool(r.critical),
    // Ortalama maliyet her zaman toplam bakiye üzerinden hesaplanır.
    avgCostMinor: totalQty > 0 ? unitFromTotal(r.stockValueMinor, totalQty) : 0
  }
}

const PRODUCT_SORT: Record<string, string> = {
  code: 'p.code COLLATE NOCASE',
  name: 'p.name COLLATE NOCASE',
  category: 'c.name COLLATE NOCASE',
  brand: 'b.name COLLATE NOCASE',
  stock: 's.qty',
  salePrice: 'p.sale_price_minor',
  createdAt: 'p.created_at'
}

export function listProducts(db: Db, q: ProductListQuery, all = false): { rows: ProductRow[]; total: number } {
  const where: string[] = []
  const params: (string | number)[] = []
  // Depo filtresi varsa stok o depodaki bakiyedir; kritik durum her zaman toplam stoğa bakar.
  const join = q.warehouseId
    ? `LEFT JOIN (SELECT product_id, SUM(delta_milli) AS qty FROM v_stock_effects
                   WHERE warehouse_id = ? GROUP BY product_id) s ON s.product_id = p.id`
    : `LEFT JOIN (SELECT product_id, SUM(delta_milli) AS qty FROM v_stock_effects
                   GROUP BY product_id) s ON s.product_id = p.id`
  const joinParams: string[] = q.warehouseId ? [q.warehouseId] : []

  if (q.q?.trim()) {
    const like = likePattern(q.q)
    where.push(`(p.search_text LIKE ? ESCAPE '\\' OR c.name_key LIKE ? ESCAPE '\\' OR b.name_key LIKE ? ESCAPE '\\')`)
    params.push(like, like, like)
  }
  if (q.categoryId) {
    where.push('p.category_id = ?')
    params.push(q.categoryId)
  }
  if (q.brandId) {
    where.push('p.brand_id = ?')
    params.push(q.brandId)
  }
  if (q.status === 'active') where.push('p.active = 1')
  if (q.status === 'passive') where.push('p.active = 0')
  if (q.criticalOnly) where.push('p.active = 1 AND p.min_stock_milli > 0 AND COALESCE(t.qty, 0) <= p.min_stock_milli')

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
  const base = `${PRODUCT_SELECT} ${join} ${whereSql}`

  const total =
    db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM (${base})`, [...joinParams, ...params])?.n ?? 0

  const sortCol = PRODUCT_SORT[q.sortBy ?? 'code'] ?? PRODUCT_SORT.code
  const dir = q.sortDir === 'desc' ? 'DESC' : 'ASC'
  const { limit, offset } = pageParams(q, all)
  const rows = db
    .all<ProductRaw & { totalQty: number }>(`${base} ORDER BY ${sortCol} ${dir}, p.code ASC LIMIT ? OFFSET ?`, [
      ...joinParams,
      ...params,
      limit,
      offset
    ])
    .map(mapProduct)
  return { rows, total }
}

export function getProduct(db: Db, id: string): ProductRow | undefined {
  const raw = db.get<ProductRaw & { totalQty: number }>(
    `${PRODUCT_SELECT}
     LEFT JOIN (SELECT product_id, SUM(delta_milli) AS qty FROM v_stock_effects GROUP BY product_id) s
       ON s.product_id = p.id
     WHERE p.id = ?`,
    [id]
  )
  return raw ? mapProduct(raw) : undefined
}

export function productBalances(db: Db, productId: string): WarehouseBalance[] {
  return db.all<WarehouseBalance>(
    `SELECT w.id AS warehouseId, w.name AS warehouseName, COALESCE(SUM(e.delta_milli), 0) AS quantityMilli
       FROM warehouses w
       LEFT JOIN v_stock_effects e ON e.warehouse_id = w.id AND e.product_id = ?
      WHERE w.active = 1 OR e.movement_id IS NOT NULL
      GROUP BY w.id, w.name
      ORDER BY w.is_default DESC, w.name`,
    [productId]
  )
}

/** Toplam bakiye ve maliyet temeli (tüm depolar). Transferler birbirini götürür. */
export function costBasis(db: Db, productId: string): { qty: number; value: number } {
  const r = db.get<{ qty: number | null; val: number | null }>(
    'SELECT SUM(delta_milli) AS qty, SUM(delta_value_minor) AS val FROM v_stock_effects WHERE product_id = ?',
    [productId]
  )
  return { qty: r?.qty ?? 0, value: r?.val ?? 0 }
}

export function warehouseBalance(db: Db, productId: string, warehouseId: string): number {
  return (
    db.get<{ q: number | null }>(
      'SELECT SUM(delta_milli) AS q FROM v_stock_effects WHERE product_id = ? AND warehouse_id = ?',
      [productId, warehouseId]
    )?.q ?? 0
  )
}

export function productHasMovements(db: Db, productId: string): boolean {
  return !!db.get('SELECT 1 FROM stock_movements WHERE product_id = ? LIMIT 1', [productId])
}

/* --------------------------------------------------------------- hareketler */

const MOVEMENT_SELECT = `
  SELECT m.id, m.movement_no AS movementNo, m.product_id AS productId, p.code AS productCode, p.name AS productName,
         u.name AS unitName, m.type AS type,
         COALESCE(m.source_warehouse_id, '') AS sourceWarehouseId, COALESCE(sw.name, '') AS sourceWarehouseName,
         COALESCE(m.target_warehouse_id, '') AS targetWarehouseId, COALESCE(tw.name, '') AS targetWarehouseName,
         m.quantity_milli AS quantityMilli, m.unit_cost_minor AS unitCostMinor, m.total_cost_minor AS totalCostMinor,
         m.movement_date AS movementDate, COALESCE(m.description, '') AS description,
         COALESCE(m.reversal_of, '') AS reversalOf, COALESCE(orig.movement_no, '') AS reversalOfNo,
         COALESCE(rev.id, '') AS reversedById, COALESCE(rev.movement_no, '') AS reversedByNo,
         COALESCE(m.source_type, '') AS sourceType, COALESCE(m.source_id, '') AS sourceId,
         COALESCE(sd.document_no, '') AS sourceNo,
         m.created_at AS createdAt
    FROM stock_movements m
    JOIN products p ON p.id = m.product_id
    JOIN units u ON u.id = p.unit_id
    LEFT JOIN warehouses sw ON sw.id = m.source_warehouse_id
    LEFT JOIN warehouses tw ON tw.id = m.target_warehouse_id
    LEFT JOIN stock_movements orig ON orig.id = m.reversal_of
    LEFT JOIN stock_movements rev ON rev.reversal_of = m.id
    LEFT JOIN sales_documents sd ON m.source_type = 'sales' AND sd.id = m.source_id
`

export function getMovement(db: Db, id: string): MovementRow | undefined {
  return db.get<MovementRow>(`${MOVEMENT_SELECT} WHERE m.id = ?`, [id])
}

export function listMovements(db: Db, q: MovementListQuery, all = false): { rows: MovementRow[]; total: number } {
  const where: string[] = []
  const params: (string | number)[] = []
  if (q.q?.trim()) {
    const like = likePattern(q.q)
    where.push(
      `(p.search_text LIKE ? ESCAPE '\\' OR LOWER(m.movement_no) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(m.description,'')) LIKE ? ESCAPE '\\')`
    )
    params.push(like, like, like)
  }
  if (q.productId) {
    where.push('m.product_id = ?')
    params.push(q.productId)
  }
  if (q.warehouseId) {
    where.push('(m.source_warehouse_id = ? OR m.target_warehouse_id = ?)')
    params.push(q.warehouseId, q.warehouseId)
  }
  if (q.type) {
    where.push('m.type = ?')
    params.push(q.type)
  }
  addDateRange(where, params, 'm.movement_date', q.from, q.to)
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
  const total =
    db.get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM stock_movements m JOIN products p ON p.id = m.product_id ${whereSql}`,
      params
    )?.n ?? 0
  const { limit, offset } = pageParams(q, all)
  const rows = db.all<MovementRow>(
    `${MOVEMENT_SELECT} ${whereSql} ORDER BY m.movement_date DESC, m.created_at DESC, m.movement_no DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  )
  return { rows, total }
}

/* ------------------------------------------------------------------ tanımlar */

const LOOKUP_USAGE: Record<LookupKind, string> = {
  categories: 'SELECT COUNT(*) FROM products WHERE category_id = x.id',
  brands: 'SELECT COUNT(*) FROM products WHERE brand_id = x.id',
  units: 'SELECT COUNT(*) FROM products WHERE unit_id = x.id'
}

export function listLookups(db: Db, kind: LookupKind, includePassive: boolean): LookupItem[] {
  const decimal = kind === 'units' ? 'x.allow_decimal' : '0'
  const rows = db.all<{ id: string; name: string; allowDecimal: number; active: number; usageCount: number }>(
    `SELECT x.id, x.name, ${decimal} AS allowDecimal, x.active, (${LOOKUP_USAGE[kind]}) AS usageCount
       FROM ${kind} x ${includePassive ? '' : 'WHERE x.active = 1'}
      ORDER BY x.name_key`
  )
  return rows.map((r) => ({ ...r, allowDecimal: bool(r.allowDecimal), active: bool(r.active) }))
}

export function getLookup(db: Db, kind: LookupKind, id: string): LookupItem | undefined {
  return listLookups(db, kind, true).find((i) => i.id === id)
}

export function listWarehouses(db: Db): Warehouse[] {
  const rows = db.all<Omit<Warehouse, 'isDefault' | 'active'> & { isDefault: number; active: number }>(
    `SELECT w.id, w.code, w.name, COALESCE(w.address, '') AS address, w.is_default AS isDefault, w.active,
            (SELECT COUNT(*) FROM stock_movements m
              WHERE m.source_warehouse_id = w.id OR m.target_warehouse_id = w.id) AS movementCount
       FROM warehouses w ORDER BY w.is_default DESC, w.name_key`
  )
  return rows.map((r) => ({ ...r, isDefault: bool(r.isDefault), active: bool(r.active) }))
}
