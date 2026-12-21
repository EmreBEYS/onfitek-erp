import type { Db } from '@database/connection'
import type { Currency } from '@shared/money'
import type { SalesListQuery } from '@shared/schemas'
import type { SalesDocumentRow, SalesLineRow, SalesStatus } from '@shared/types'
import { addDateRange, likePattern, pageParams } from '../common'

const DOC_SELECT = `
  SELECT d.id, d.document_no AS documentNo, d.account_id AS accountId, a.code AS accountCode, a.title AS accountTitle,
         d.status AS status, d.document_date AS documentDate, COALESCE(d.due_date, '') AS dueDate,
         d.currency AS currency, d.gross_minor AS grossMinor, d.discount_minor AS discountMinor,
         d.net_minor AS netMinor, d.vat_minor AS vatMinor, d.total_minor AS totalMinor, d.cost_minor AS costMinor,
         (SELECT COUNT(*) FROM sales_lines l WHERE l.document_id = d.id) AS lineCount,
         COALESCE(d.notes, '') AS notes, COALESCE(d.account_movement_id, '') AS accountMovementId,
         COALESCE(am.movement_no, '') AS accountMovementNo, COALESCE(d.cancelled_at, '') AS cancelledAt,
         COALESCE(d.cancel_reason, '') AS cancelReason, d.created_at AS createdAt
    FROM sales_documents d
    JOIN accounts a ON a.id = d.account_id
    LEFT JOIN account_movements am ON am.id = d.account_movement_id
`

type DocRaw = Omit<SalesDocumentRow, 'status' | 'currency' | 'profitMinor'> & { status: string; currency: string }

/** Kâr yalnızca belge ana para biriminde ise anlamlıdır (stok maliyeti TRY tutulur, kur yok). */
function mapDoc(r: DocRaw): SalesDocumentRow {
  return {
    ...r,
    status: r.status as SalesStatus,
    currency: r.currency as Currency,
    profitMinor: r.currency === 'TRY' ? r.netMinor - r.costMinor : null
  }
}

export function getDocument(db: Db, id: string): SalesDocumentRow | undefined {
  const r = db.get<DocRaw>(`${DOC_SELECT} WHERE d.id = ?`, [id])
  return r ? mapDoc(r) : undefined
}

export function listDocuments(db: Db, q: SalesListQuery, all = false): { rows: SalesDocumentRow[]; total: number } {
  const where: string[] = []
  const params: (string | number)[] = []
  if (q.q?.trim()) {
    where.push(`d.search_text LIKE ? ESCAPE '\\'`)
    params.push(likePattern(q.q))
  }
  if (q.status === 'confirmed' || q.status === 'cancelled') {
    where.push('d.status = ?')
    params.push(q.status)
  }
  if (q.accountId) {
    where.push('d.account_id = ?')
    params.push(q.accountId)
  }
  addDateRange(where, params, 'd.document_date', q.from, q.to)
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
  const total = db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sales_documents d ${whereSql}`, params)?.n ?? 0
  const { limit, offset } = pageParams(q, all)
  const rows = db
    .all<DocRaw>(`${DOC_SELECT} ${whereSql} ORDER BY d.document_date DESC, d.document_no DESC LIMIT ? OFFSET ?`, [
      ...params,
      limit,
      offset
    ])
    .map(mapDoc)
  return { rows, total }
}

export function listLines(db: Db, documentId: string): SalesLineRow[] {
  return db.all<SalesLineRow>(
    `SELECT l.id, l.line_no AS lineNo, l.product_id AS productId, p.code AS productCode, p.name AS productName,
            u.name AS unitName, l.warehouse_id AS warehouseId, w.name AS warehouseName,
            l.quantity_milli AS quantityMilli, l.unit_price_minor AS unitPriceMinor, l.discount_bp AS discountBp,
            l.vat_rate AS vatRate, l.gross_minor AS grossMinor, l.discount_minor AS discountMinor,
            l.net_minor AS netMinor, l.vat_minor AS vatMinor, l.total_minor AS totalMinor,
            l.unit_cost_minor AS unitCostMinor, l.cost_minor AS costMinor,
            l.stock_movement_id AS stockMovementId, m.movement_no AS stockMovementNo,
            COALESCE(l.description, '') AS description
       FROM sales_lines l
       JOIN products p ON p.id = l.product_id
       JOIN units u ON u.id = p.unit_id
       JOIN warehouses w ON w.id = l.warehouse_id
       JOIN stock_movements m ON m.id = l.stock_movement_id
      WHERE l.document_id = ?
      ORDER BY l.line_no`,
    [documentId]
  )
}
