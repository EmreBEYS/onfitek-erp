import { audit, newId, nextNumber, nowIso, type Db } from '@database/connection'
import { AppError } from '@shared/errors'
import { MAX_MONEY_MINOR } from '@shared/money'
import { addDaysIso, calcSalesLine, sumSalesLines } from '@shared/sales'
import type { SalesCreateInput, SalesListQuery } from '@shared/schemas'
import { emptyToNull, foldTr } from '@shared/text'
import type { Page, SalesDocument, SalesDocumentRow, SalesResult } from '@shared/types'
import type { AccountService } from '../accounts/service'
import { ensureExists, toPage, type SourceRef } from '../common'
import type { InventoryService } from '../inventory/service'
import * as repo from './repository'

/**
 * Satış fişi kuralları (Sprint 00-04).
 *
 * - Taslak yoktur: fiş kaydedildiği anda onaylanır.
 * - Onay tek transaction'dır: fiş + satırlar → her satır için stok çıkışı (ağırlıklı ortalama maliyetle)
 *   → belge toplamı kadar cari BORÇ (vade = belge tarihi + carinin vade günü, elle değiştirilebilir).
 *   Herhangi bir adım hata verirse (yetersiz stok, pasif ürün, risk limiti engeli…) hiçbir kayıt kalmaz.
 * - Belge para birimi carinin para birimidir; kur dönüşümü yoktur. Fiyatlar KDV hariçtir.
 * - İptal: fiş silinmez; bağlı tüm stok ve cari hareketleri ters kayıtla iptal edilir, durum 'cancelled' olur.
 * - Fiş mali belge (fatura) değildir.
 */
export class SalesService {
  constructor(
    private readonly db: Db,
    private readonly inventory: InventoryService,
    private readonly accounts: AccountService
  ) {}

  list(q: SalesListQuery, all = false): Page<SalesDocumentRow> {
    const { rows, total } = repo.listDocuments(this.db, q, all)
    return toPage(rows, total, q, all)
  }

  get(id: string): SalesDocument {
    const doc = ensureExists(repo.getDocument(this.db, id), 'Satış fişi')
    return { ...doc, lines: repo.listLines(this.db, id) }
  }

  create(input: SalesCreateInput): SalesResult {
    const { db } = this
    return db.transaction(() => {
      const account = this.accounts.get(input.accountId)
      if (!account.active) throw new AppError('VALIDATION', 'Pasif cariye satış yapılamaz', { accountId: 'Cari pasif' })
      if (account.kind === 'supplier') {
        throw new AppError('VALIDATION', 'Satış yalnızca müşteri carilerine yapılabilir', { accountId: 'Tedarikçiye satış yapılamaz' })
      }

      const amounts = input.lines.map(calcSalesLine)
      const totals = sumSalesLines(amounts)
      if (totals.totalMinor <= 0) {
        throw new AppError('VALIDATION', 'Belge toplamı sıfırdan büyük olmalıdır', { lines: 'Belge toplamı sıfır' })
      }
      if (totals.totalMinor > MAX_MONEY_MINOR) {
        throw new AppError('VALIDATION', 'Belge toplamı çok büyük', { lines: 'Belge toplamı çok büyük' })
      }

      const id = newId()
      const ref: SourceRef = { type: 'sales', id }
      const documentNo = nextNumber(db, 'sales_document', 'SF')
      const documentDate = new Date(input.documentDate).toISOString()
      const dueDate = input.dueDate ? new Date(input.dueDate).toISOString() : addDaysIso(documentDate, account.paymentTermDays)
      if (dueDate.slice(0, 10) < documentDate.slice(0, 10)) {
        throw new AppError('VALIDATION', 'Vade tarihi belge tarihinden önce olamaz', { dueDate: 'Vade belge tarihinden önce' })
      }
      const now = nowIso()
      db.run(
        `INSERT INTO sales_documents (id, document_no, account_id, status, document_date, due_date, currency,
           gross_minor, discount_minor, net_minor, vat_minor, total_minor, notes, search_text, created_at, updated_at)
         VALUES (?,?,?,'confirmed',?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          id, documentNo, account.id, documentDate, dueDate, account.currency, totals.grossMinor, totals.discountMinor,
          totals.netMinor, totals.vatMinor, totals.totalMinor, emptyToNull(input.notes),
          foldTr([documentNo, account.code, account.title, input.notes].join(' ')), now, now
        ]
      )

      const warnings: string[] = []
      let costMinor = 0
      input.lines.forEach((line, i) => {
        const lineNo = i + 1
        const product = this.inventory.getProduct(line.productId)
        if (product.currency !== account.currency) {
          warnings.push(
            `${lineNo}. satır (${product.code}): ürün fiyat para birimi ${product.currency}, belge ${account.currency}; fiyat belge para biriminde kabul edildi`
          )
        }
        let movement
        try {
          movement = this.inventory.createMovement(
            {
              type: 'out', productId: line.productId, warehouseId: line.warehouseId, targetWarehouseId: '',
              quantityMilli: line.quantityMilli, movementDate: documentDate,
              description: `Satış fişi ${documentNo} · ${account.title}`.slice(0, 300)
            },
            ref
          ).movement
        } catch (e) {
          if (e instanceof AppError) {
            const fieldErrors = Object.fromEntries(
              Object.entries(e.fieldErrors ?? {}).map(([k, v]) => [`lines.${i}.${k}`, v])
            )
            throw new AppError(e.code, `${lineNo}. satır (${product.code}): ${e.message}`, fieldErrors)
          }
          throw e
        }
        const m = ensureExists(movement ?? undefined, 'Stok hareketi')
        const a = amounts[i]!
        costMinor += m.totalCostMinor
        db.run(
          `INSERT INTO sales_lines (id, document_id, line_no, product_id, warehouse_id, quantity_milli, unit_price_minor,
             discount_bp, vat_rate, gross_minor, discount_minor, net_minor, vat_minor, total_minor, unit_cost_minor,
             cost_minor, stock_movement_id, description)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [
            newId(), id, lineNo, line.productId, line.warehouseId, line.quantityMilli, line.unitPriceMinor, line.discountBp,
            line.vatRate, a.grossMinor, a.discountMinor, a.netMinor, a.vatMinor, a.totalMinor, m.unitCostMinor,
            m.totalCostMinor, m.id, emptyToNull(line.description)
          ]
        )
      })

      const debit = this.accounts.addMovement(
        {
          accountId: account.id, type: 'debit', side: '', amountMinor: totals.totalMinor, movementDate: documentDate,
          dueDate, description: `Satış fişi ${documentNo}`
        },
        ref
      )
      warnings.push(...debit.warnings)

      db.run('UPDATE sales_documents SET account_movement_id = ?, cost_minor = ?, updated_at = ? WHERE id = ?', [
        debit.movement.id, costMinor, nowIso(), id
      ])
      audit(db, 'sales_documents', id, 'confirm', { documentNo, totalMinor: totals.totalMinor, lines: input.lines.length })
      return { document: this.get(id), warnings }
    })
  }

  /** Fişi iptal eder: tüm stok çıkışları ve cari borç ters kayıtla geri alınır. Fiş silinmez. */
  cancel(id: string, reason?: string): SalesDocument {
    const { db } = this
    return db.transaction(() => {
      const doc = this.get(id)
      if (doc.status === 'cancelled') throw new AppError('CONFLICT', `${doc.documentNo} zaten iptal edilmiş`)
      const ref: SourceRef = { type: 'sales', id }
      const note = [`Satış fişi ${doc.documentNo} iptali`, reason?.trim()].filter(Boolean).join(' - ').slice(0, 300)
      for (const line of doc.lines) this.inventory.cancelMovement(line.stockMovementId, note, ref)
      if (doc.accountMovementId) this.accounts.cancelMovement(doc.accountMovementId, note, ref)
      const now = nowIso()
      db.run(
        `UPDATE sales_documents SET status = 'cancelled', cancelled_at = ?, cancel_reason = ?, updated_at = ? WHERE id = ?`,
        [now, emptyToNull(reason), now, id]
      )
      audit(db, 'sales_documents', id, 'cancel', { documentNo: doc.documentNo, reason: emptyToNull(reason) })
      return this.get(id)
    })
  }
}
