import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AppContext } from '@services/app'
import { createHandlers, dispatch } from '@services/handlers'
import { AppError } from '@shared/errors'
import { calcSalesLine, sumSalesLines } from '@shared/sales'
import type { SalesCreateInput, SalesLineInput } from '@shared/schemas'
import type { ExportTable } from '@services/export'
import {
  accountInput,
  cleanupTempDirs,
  createTestContext,
  DEFAULT_WAREHOUSE,
  movementInput,
  productInput,
  UNIT_KG
} from './helpers'

let ctx: AppContext
beforeEach(() => {
  ctx = createTestContext()
})
afterEach(cleanupTempDirs)

const DATE = '2026-06-15T09:00:00.000Z'

const expectError = (fn: () => unknown, code: string): AppError => {
  try {
    fn()
  } catch (e) {
    expect(e).toBeInstanceOf(AppError)
    expect((e as AppError).code).toBe(code)
    return e as AppError
  }
  throw new Error('Hata bekleniyordu')
}

/** 10 adet × 10,00 TRY maliyetli ürün ve müşteri hazırlar. */
function setup(opts: { stock?: number; cost?: number; account?: Parameters<typeof accountInput>[0] } = {}) {
  const p = ctx.inventory.createProduct(productInput())
  if (opts.stock !== 0) {
    ctx.inventory.createMovement(movementInput(p.id, { quantityMilli: opts.stock ?? 10_000, unitCostMinor: opts.cost ?? 1000 }))
  }
  const a = ctx.accounts.create(accountInput({ title: 'Satış Müşterisi A.Ş.', ...opts.account }))
  return { p, a }
}

const line = (productId: string, over: Partial<SalesLineInput> = {}): SalesLineInput => ({
  productId, warehouseId: DEFAULT_WAREHOUSE, quantityMilli: 2_000, unitPriceMinor: 1500, discountBp: 0, vatRate: 20,
  description: '', ...over
})

const sale = (accountId: string, lines: SalesLineInput[], over: Partial<SalesCreateInput> = {}): SalesCreateInput => ({
  accountId, documentDate: DATE, dueDate: '', notes: '', lines, ...over
})

const count = (table: string) => ctx.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)?.n ?? 0

describe('satır hesabı (KDV hariç fiyat, satır bazında yuvarlama)', () => {
  it('brüt, iskonto, net, KDV ve toplamı kuruş hassasiyetinde hesaplar', () => {
    // 3 × 33,33 = 99,99; %2,5 iskonto = 2,49975 → 2,50; net 97,49; KDV %20 = 19,498 → 19,50
    expect(calcSalesLine({ quantityMilli: 3000, unitPriceMinor: 3333, discountBp: 250, vatRate: 20 })).toEqual({
      grossMinor: 9999, discountMinor: 250, netMinor: 9749, vatMinor: 1950, totalMinor: 11699
    })
    // ondalık miktar: 1,255 kg × 10,00 = 12,55
    expect(calcSalesLine({ quantityMilli: 1255, unitPriceMinor: 1000, discountBp: 0, vatRate: 10 })).toMatchObject({
      grossMinor: 1255, vatMinor: 126, totalMinor: 1381
    })
    // %100 iskonto → sıfır
    expect(calcSalesLine({ quantityMilli: 1000, unitPriceMinor: 999, discountBp: 10_000, vatRate: 20 }).totalMinor).toBe(0)
  })

  it('belge toplamı satır toplamlarının toplamıdır (kuruş farkı yok)', () => {
    const lines = [1, 2, 3].map(() => calcSalesLine({ quantityMilli: 1000, unitPriceMinor: 333, discountBp: 0, vatRate: 18 }))
    const t = sumSalesLines(lines)
    expect(t.vatMinor).toBe(lines.reduce((s, l) => s + l.vatMinor, 0))
    expect(t.totalMinor).toBe(t.netMinor + t.vatMinor)
  })
})

describe('satış fişi onayı', () => {
  it('tek işlemde stok çıkışı, cari borç ve maliyet kaydı oluşturur', () => {
    const { p, a } = setup({ account: { paymentTermDays: 30 } })
    const { document: d, warnings } = ctx.sales.create(sale(a.id, [line(p.id, { discountBp: 1000 })]))
    expect(warnings).toEqual([])
    expect(d.documentNo).toBe('SF-000001')
    expect(d.status).toBe('confirmed')
    // 2 × 15,00 = 30,00; %10 iskonto 3,00; net 27,00; KDV 5,40; toplam 32,40
    expect(d).toMatchObject({ grossMinor: 3000, discountMinor: 300, netMinor: 2700, vatMinor: 540, totalMinor: 3240 })
    expect(d.costMinor).toBe(2000)
    expect(d.profitMinor).toBe(700)
    expect(d.dueDate).toBe('2026-07-15T09:00:00.000Z')
    expect(d.lines).toHaveLength(1)
    expect(d.lines[0]).toMatchObject({ lineNo: 1, unitCostMinor: 1000, costMinor: 2000, productCode: 'ONF-001' })

    expect(ctx.inventory.getProduct(p.id).stockMilli).toBe(8_000)
    const acc = ctx.accounts.get(a.id)
    expect(acc.balanceMinor).toBe(3240)

    const sm = ctx.inventory.listMovements({ productId: p.id, type: 'out' }).items[0]!
    expect(sm).toMatchObject({ sourceType: 'sales', sourceId: d.id, sourceNo: 'SF-000001' })
    const am = ctx.accounts.listMovements(a.id, {}).items[0]!
    expect(am).toMatchObject({ type: 'debit', debitMinor: 3240, sourceNo: 'SF-000001', dueDate: d.dueDate })
    expect(d.accountMovementNo).toBe(am.movementNo)
  })

  it('belge numaraları sıralıdır; vade elle verilebilir', () => {
    const { p, a } = setup()
    const due = '2026-08-01T09:00:00.000Z'
    expect(ctx.sales.create(sale(a.id, [line(p.id, { quantityMilli: 1000 })], { dueDate: due })).document).toMatchObject({
      documentNo: 'SF-000001', dueDate: due
    })
    expect(ctx.sales.create(sale(a.id, [line(p.id, { quantityMilli: 1000 })])).document.documentNo).toBe('SF-000002')
    expectError(() => ctx.sales.create(sale(a.id, [line(p.id)], { dueDate: '2026-01-01T09:00:00.000Z' })), 'VALIDATION')
  })

  it('yetersiz stokta tüm belge geri alınır ve hata satırı belirtir', () => {
    const p2 = ctx.inventory.createProduct(productInput({ code: 'ONF-002', name: 'Adaptör' }))
    const { p, a } = setup()
    const before = { docs: count('sales_documents'), sm: count('stock_movements'), am: count('account_movements') }
    const err = expectError(
      () => ctx.sales.create(sale(a.id, [line(p.id), line(p2.id, { quantityMilli: 1000 })])),
      'INSUFFICIENT_STOCK'
    )
    expect(err.message).toMatch(/^2\. satır \(ONF-002\)/)
    expect(err.fieldErrors).toHaveProperty('lines.1.quantityMilli')
    expect({ docs: count('sales_documents'), sm: count('stock_movements'), am: count('account_movements') }).toEqual(before)
    expect(ctx.inventory.getProduct(p.id).stockMilli).toBe(10_000)
    // numara boşa harcanmaz (sayaç da geri alınır)
    expect(ctx.sales.create(sale(a.id, [line(p.id)])).document.documentNo).toBe('SF-000001')
  })

  it('aynı ürünün iki satırı birlikte stoğu aşarsa reddedilir', () => {
    const { p, a } = setup({ stock: 5_000 })
    const err = expectError(
      () => ctx.sales.create(sale(a.id, [line(p.id, { quantityMilli: 3_000 }), line(p.id, { quantityMilli: 3_000 })])),
      'INSUFFICIENT_STOCK'
    )
    expect(err.message).toMatch(/^2\. satır/)
    expect(ctx.inventory.getProduct(p.id).stockMilli).toBe(5_000)
  })

  it('tedarikçiye, pasif cariye, pasif ürüne ve ondalık olmayan birime ondalık satışı reddeder', () => {
    const { p, a } = setup()
    const sup = ctx.accounts.create(accountInput({ title: 'Tedarikçi', kind: 'supplier' }))
    expectError(() => ctx.sales.create(sale(sup.id, [line(p.id)])), 'VALIDATION')
    const passive = ctx.accounts.create(accountInput({ title: 'Pasif' }))
    ctx.accounts.setActive(passive.id, false)
    expectError(() => ctx.sales.create(sale(passive.id, [line(p.id)])), 'VALIDATION')
    expectError(() => ctx.sales.create(sale(a.id, [line(p.id, { quantityMilli: 1_500 })])), 'VALIDATION')
    ctx.inventory.setProductActive(p.id, false)
    expectError(() => ctx.sales.create(sale(a.id, [line(p.id)])), 'VALIDATION')
    expect(count('sales_documents')).toBe(0)
  })

  it('sıfır tutarlı belgeyi reddeder', () => {
    const { p, a } = setup()
    expectError(() => ctx.sales.create(sale(a.id, [line(p.id, { discountBp: 10_000 })])), 'VALIDATION')
  })

  it('ondalık birimde satış ve maliyet', () => {
    const kg = ctx.inventory.createProduct(productInput({ code: 'UN-1', name: 'Un', unitId: UNIT_KG }))
    ctx.inventory.createMovement(movementInput(kg.id, { quantityMilli: 10_000, unitCostMinor: 2000 }))
    const a = ctx.accounts.create(accountInput())
    const d = ctx.sales.create(sale(a.id, [line(kg.id, { quantityMilli: 1_250, unitPriceMinor: 3000, vatRate: 1 })])).document
    expect(d).toMatchObject({ netMinor: 3750, vatMinor: 38, totalMinor: 3788, costMinor: 2500 })
    expect(ctx.inventory.getProduct(kg.id).stockMilli).toBe(8_750)
  })

  it('farklı para birimli cari: belge cari para biriminde, kâr hesaplanmaz, ürün para birimi uyarısı', () => {
    const { p, a } = setup({ account: { currency: 'USD' } })
    const { document: d, warnings } = ctx.sales.create(sale(a.id, [line(p.id, { unitPriceMinor: 100 })]))
    expect(d.currency).toBe('USD')
    expect(d.profitMinor).toBeNull()
    expect(warnings.some((w) => w.includes('TRY'))).toBe(true)
    expect(ctx.accounts.get(a.id)).toMatchObject({ currency: 'USD', balanceMinor: d.totalMinor })
  })
})

describe('risk limiti', () => {
  it('varsayılan: limit aşımında satış yapılır, uyarı döner', () => {
    const { p, a } = setup({ account: { riskLimitMinor: 1000 } })
    const r = ctx.sales.create(sale(a.id, [line(p.id)]))
    expect(r.warnings.some((w) => w.startsWith('Risk limiti aşıldı'))).toBe(true)
    expect(ctx.accounts.get(a.id).riskExceeded).toBe(true)
  })

  it('engelleme açıkken limit aşan satış tamamen geri alınır', () => {
    const { p, a } = setup({ account: { riskLimitMinor: 1000 } })
    ctx.settings.saveSettings({ theme: 'system', allowNegativeStock: false, blockOnRiskLimit: true })
    expectError(() => ctx.sales.create(sale(a.id, [line(p.id)])), 'CONFLICT')
    expect(count('sales_documents')).toBe(0)
    expect(ctx.inventory.getProduct(p.id).stockMilli).toBe(10_000)
    expect(ctx.accounts.get(a.id).balanceMinor).toBe(0)
    // limit içinde kalan satış engellenmez; elle girilen cari hareket ise yalnızca uyarı verir
    expect(ctx.sales.create(sale(a.id, [line(p.id, { quantityMilli: 1000, unitPriceMinor: 500 })])).document.totalMinor).toBe(600)
    const manual = ctx.accounts.addMovement({
      accountId: a.id, type: 'debit', side: '', amountMinor: 5000, movementDate: DATE, dueDate: '', description: ''
    })
    expect(manual.warnings).toHaveLength(1)
  })
})

describe('satış fişi iptali', () => {
  it('stok ve cari ters kayıtlarla geri alınır; fiş silinmez; ikinci iptal reddedilir', () => {
    const { p, a } = setup()
    const d = ctx.sales.create(sale(a.id, [line(p.id), line(p.id, { quantityMilli: 1000 })])).document
    expect(ctx.inventory.getProduct(p.id).stockMilli).toBe(7_000)
    const c = ctx.sales.cancel(d.id, 'Müşteri vazgeçti')
    expect(c).toMatchObject({ status: 'cancelled', cancelReason: 'Müşteri vazgeçti', totalMinor: d.totalMinor })
    expect(c.cancelledAt).not.toBe('')
    expect(ctx.inventory.getProduct(p.id).stockMilli).toBe(10_000)
    expect(ctx.inventory.getProduct(p.id).avgCostMinor).toBe(1000)
    expect(ctx.accounts.get(a.id).balanceMinor).toBe(0)
    const reversals = ctx.inventory.listMovements({ productId: p.id, type: 'in' }).items.filter((m) => m.reversalOf)
    expect(reversals).toHaveLength(2)
    expect(reversals.every((m) => m.sourceNo === d.documentNo)).toBe(true)
    expectError(() => ctx.sales.cancel(d.id), 'CONFLICT')
    expect(ctx.sales.list({}).items[0]).toMatchObject({ documentNo: d.documentNo, status: 'cancelled' })
  })

  it('belgeye bağlı hareketler tek başına iptal edilemez', () => {
    const { p, a } = setup()
    const d = ctx.sales.create(sale(a.id, [line(p.id)])).document
    expect(expectError(() => ctx.inventory.cancelMovement(d.lines[0]!.stockMovementId), 'CONFLICT').message).toContain(d.documentNo)
    expectError(() => ctx.accounts.cancelMovement(d.accountMovementId), 'CONFLICT')
    expect(ctx.inventory.getProduct(p.id).stockMilli).toBe(8_000)
  })

  it('veritabanı satış fişi ve satırlarının silinmesini/değiştirilmesini engeller', () => {
    const { p, a } = setup()
    const d = ctx.sales.create(sale(a.id, [line(p.id)])).document
    expect(() => ctx.db.run('DELETE FROM sales_documents WHERE id = ?', [d.id])).toThrow(/silinemez/)
    expect(() => ctx.db.run('DELETE FROM sales_lines WHERE document_id = ?', [d.id])).toThrow(/silinemez/)
    expect(() => ctx.db.run('UPDATE sales_lines SET quantity_milli = 1 WHERE document_id = ?', [d.id])).toThrow(/değiştirilemez/)
    expect(() => ctx.db.run('UPDATE sales_documents SET total_minor = 1 WHERE id = ?', [d.id])).toThrow(/değiştirilemez/)
    ctx.sales.cancel(d.id)
    expect(() => ctx.db.run(`UPDATE sales_documents SET notes = 'x' WHERE id = ?`, [d.id])).toThrow(/değiştirilemez/)
  })
})

describe('satış listesi, arama ve dışa aktarma', () => {
  it('Türkçe arama, durum ve cari filtresi', () => {
    const { p, a } = setup({ account: { title: 'ÇAĞLAR Gıda' } })
    const other = ctx.accounts.create(accountInput({ title: 'Diğer Müşteri' }))
    const d1 = ctx.sales.create(sale(a.id, [line(p.id, { quantityMilli: 1000 })])).document
    ctx.sales.create(sale(other.id, [line(p.id, { quantityMilli: 1000 })]))
    ctx.sales.cancel(d1.id)
    for (const q of ['caglar', 'ÇAĞLAR', 'sf-000001']) expect(ctx.sales.list({ q }).total, q).toBe(1)
    expect(ctx.sales.list({ status: 'cancelled' }).total).toBe(1)
    expect(ctx.sales.list({ status: 'confirmed' }).items[0]!.accountTitle).toBe('Diğer Müşteri')
    expect(ctx.sales.list({ accountId: other.id }).total).toBe(1)
    expect(ctx.sales.list({}).items.map((d) => d.lineCount)).toEqual([1, 1])
  })

  it('IPC: geçersiz satış girdisi reddedilir, dışa aktarma çalışır', async () => {
    const { p, a } = setup()
    let saved: ExportTable | null = null
    const handlers = createHandlers(ctx, {
      appInfo: () => ({ name: '', version: '', electron: '', node: '', chrome: '', platform: '', dataDir: '', dbPath: '', logDir: '', schemaVersion: 4 }),
      saveFile: async (table) => {
        saved = table
        return { saved: true, path: 'x' }
      }
    })
    const empty = await dispatch(ctx, handlers, 'sales.create', sale(a.id, []))
    expect(empty.ok).toBe(false)
    const badQty = await dispatch(ctx, handlers, 'sales.create', sale(a.id, [line(p.id, { quantityMilli: 0 })]))
    expect(badQty.ok === false && badQty.error.fieldErrors).toHaveProperty(['lines.0.quantityMilli'])
    const ok = await dispatch(ctx, handlers, 'sales.create', sale(a.id, [line(p.id)]))
    expect(ok.ok).toBe(true)
    const exp = await dispatch(ctx, handlers, 'export.save', { dataset: 'sales', format: 'csv' })
    expect(exp).toMatchObject({ ok: true, data: { rowCount: 1 } })
    expect(saved!.rows[0]![0]).toBe('SF-000001')
    expect(saved!.rows[0]![10]).toBe(36)
  })
})
