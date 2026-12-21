import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AppContext } from '@services/app'
import { AppError } from '@shared/errors'
import { cleanupTempDirs, createTestContext, DEFAULT_WAREHOUSE, movementInput, productInput, UNIT_ADET, UNIT_KG } from './helpers'

let ctx: AppContext
beforeEach(() => {
  ctx = createTestContext()
})
afterEach(cleanupTempDirs)

const inv = () => ctx.inventory
const stock = (id: string) => inv().getProduct(id).stockMilli
const expectError = (fn: () => unknown, code: string) => {
  try {
    fn()
  } catch (e) {
    expect(e).toBeInstanceOf(AppError)
    expect((e as AppError).code).toBe(code)
    return e as AppError
  }
  throw new Error('Hata bekleniyordu')
}

function secondWarehouse(): string {
  return inv().saveWarehouse({ code: '', name: 'Şube Depo', address: '', isDefault: false, active: true }).id
}

describe('stok kartı', () => {
  it('ürün ekler; kodu normalleştirir', () => {
    const p = inv().createProduct(productInput({ code: '  onf-001 ' }))
    expect(p.code).toBe('ONF-001')
    expect(p.unitName).toBe('Adet')
    expect(p.stockMilli).toBe(0)
    expect(p.active).toBe(true)
  })

  it('otomatik stok kodu üretir', () => {
    const a = inv().createProduct(productInput({ code: '', name: 'A' }))
    const b = inv().createProduct(productInput({ code: '', name: 'B' }))
    expect(a.code).toBe('STK-000001')
    expect(b.code).toBe('STK-000002')
  })

  it('tekrarlanan stok kodunu (boşluklu/küçük harfli dahil) reddeder', () => {
    inv().createProduct(productInput())
    const e = expectError(() => inv().createProduct(productInput({ code: ' onf-001 ', name: 'Başka' })), 'DUPLICATE')
    expect(e.fieldErrors?.code).toBeTruthy()
    expect(inv().listProducts({}).total).toBe(1)
  })

  it('barkod çakışmasını reddeder; boş barkodlar çakışmaz', () => {
    inv().createProduct(productInput({ barcode: '8690000000017' }))
    expectError(() => inv().createProduct(productInput({ code: 'B-2', barcode: '8690000000017' })), 'DUPLICATE')
    inv().createProduct(productInput({ code: 'B-3', barcode: '' }))
    inv().createProduct(productInput({ code: 'B-4', barcode: '' }))
    expect(inv().listProducts({}).total).toBe(3)
  })

  it('düzenler, pasife alır ve pasif ürüne hareket girişini engeller', () => {
    const p = inv().createProduct(productInput())
    const u = inv().updateProduct({ ...productInput({ name: 'USB-C Kablo', salePriceMinor: 2500 }), id: p.id })
    expect(u.name).toBe('USB-C Kablo')
    expect(u.salePriceMinor).toBe(2500)
    inv().setProductActive(p.id, false)
    expectError(() => inv().createMovement(movementInput(p.id)), 'VALIDATION')
    expect(inv().listProducts({ status: 'passive' }).total).toBe(1)
    expect(inv().listProducts({ status: 'active' }).total).toBe(0)
  })

  it('hareketi olan ürünün birimi değişmez; ürün fiziksel silinemez', () => {
    const p = inv().createProduct(productInput())
    inv().createMovement(movementInput(p.id))
    expectError(() => inv().updateProduct({ ...productInput({ unitId: UNIT_KG }), id: p.id }), 'CONFLICT')
    expect(() => ctx.db.run('DELETE FROM products WHERE id = ?', [p.id])).toThrow(/FOREIGN KEY/i)
  })

  it('kategori ve marka ile ilişkilendirir ve filtreler', () => {
    const cat = inv().saveLookup({ kind: 'categories', name: 'Kablolar' })
    const brand = inv().saveLookup({ kind: 'brands', name: 'Örnek Marka' })
    inv().createProduct(productInput({ categoryId: cat.id, brandId: brand.id }))
    inv().createProduct(productInput({ code: 'X-2', name: 'Diğer' }))
    expect(inv().listProducts({ categoryId: cat.id }).total).toBe(1)
    expect(inv().listProducts({ brandId: brand.id }).items[0]?.brandName).toBe('Örnek Marka')
    expect(inv().listProducts({ q: 'kablolar' }).total).toBe(1) // kategori adına göre de bulunur
    expectError(() => inv().saveLookup({ kind: 'categories', name: ' KABLOLAR ' }), 'DUPLICATE')
  })

  it('Türkçe karakterli aramada büyük/küçük harf ayrımı yapmaz', () => {
    inv().createProduct(productInput({ code: 'T-1', name: 'IŞIK Lambası' }))
    inv().createProduct(productInput({ code: 'T-2', name: 'İstanbul Haritası' }))
    inv().createProduct(productInput({ code: 'T-3', name: 'Çelik Şerit' }))
    expect(inv().listProducts({ q: 'ışık' }).total).toBe(1)
    expect(inv().listProducts({ q: 'ISIK' }).total).toBe(1)
    expect(inv().listProducts({ q: 'istanbul' }).total).toBe(1)
    expect(inv().listProducts({ q: 'İSTANBUL' }).total).toBe(1)
    expect(inv().listProducts({ q: 'celik serit' }).total).toBe(1)
    expect(inv().listProducts({ q: 't-' }).total).toBe(3) // kısmi kod araması
    expect(inv().listProducts({ q: '%' }).total).toBe(0) // joker karakter değil
  })

  it('sıralama ve sayfalama çalışır', () => {
    for (const n of ['C', 'A', 'B', 'D', 'E']) inv().createProduct(productInput({ code: `K-${n}`, name: `Ürün ${n}` }))
    const p1 = inv().listProducts({ sortBy: 'name', sortDir: 'desc', page: 1, pageSize: 2 })
    expect(p1.total).toBe(5)
    expect(p1.items.map((i) => i.name)).toEqual(['Ürün E', 'Ürün D'])
    const p3 = inv().listProducts({ sortBy: 'name', sortDir: 'desc', page: 3, pageSize: 2 })
    expect(p3.items.map((i) => i.name)).toEqual(['Ürün A'])
  })
})

describe('stok hareketleri', () => {
  it('giriş ve çıkış bakiyeyi hareketlerden hesaplar', () => {
    const p = inv().createProduct(productInput())
    inv().createMovement(movementInput(p.id, { type: 'opening', quantityMilli: 5000 }))
    inv().createMovement(movementInput(p.id, { type: 'in', quantityMilli: 3000 }))
    inv().createMovement(movementInput(p.id, { type: 'out', quantityMilli: 2000 }))
    expect(stock(p.id)).toBe(6000)
    expect(inv().getProduct(p.id).balances.find((b) => b.warehouseId === DEFAULT_WAREHOUSE)?.quantityMilli).toBe(6000)
    expect(inv().listMovements({ productId: p.id }).total).toBe(3)
  })

  it('yetersiz stokta çıkışı engeller ve kayıt bırakmaz', () => {
    const p = inv().createProduct(productInput())
    inv().createMovement(movementInput(p.id, { quantityMilli: 2000 }))
    const e = expectError(() => inv().createMovement(movementInput(p.id, { type: 'out', quantityMilli: 3000 })), 'INSUFFICIENT_STOCK')
    expect(e.message).toContain('Yetersiz stok')
    expect(stock(p.id)).toBe(2000)
    expect(inv().listMovements({}).total).toBe(1)
  })

  it('ayar açıksa negatif stoğa izin verir', () => {
    const p = inv().createProduct(productInput())
    ctx.settings.saveSettings({ theme: 'system', allowNegativeStock: true, blockOnRiskLimit: false })
    inv().createMovement(movementInput(p.id, { type: 'out', quantityMilli: 1000 }))
    expect(stock(p.id)).toBe(-1000)
  })

  it('depolar arası transfer toplamı değiştirmez ve depo bakiyelerini günceller', () => {
    const p = inv().createProduct(productInput())
    const w2 = secondWarehouse()
    inv().createMovement(movementInput(p.id, { quantityMilli: 10_000 }))
    inv().createMovement(movementInput(p.id, { type: 'transfer', quantityMilli: 4000, targetWarehouseId: w2 }))
    const bal = inv().getProduct(p.id).balances
    expect(bal.find((b) => b.warehouseId === DEFAULT_WAREHOUSE)?.quantityMilli).toBe(6000)
    expect(bal.find((b) => b.warehouseId === w2)?.quantityMilli).toBe(4000)
    expect(stock(p.id)).toBe(10_000)
    expect(inv().listProducts({ warehouseId: w2 }).items[0]?.stockMilli).toBe(4000)
  })

  it('transfer yetersiz stokta tümüyle geri alınır (atomik)', () => {
    const p = inv().createProduct(productInput())
    const w2 = secondWarehouse()
    inv().createMovement(movementInput(p.id, { quantityMilli: 1000 }))
    const before = inv().listMovements({}).total
    expectError(() => inv().createMovement(movementInput(p.id, { type: 'transfer', quantityMilli: 5000, targetWarehouseId: w2 })), 'INSUFFICIENT_STOCK')
    expect(inv().listMovements({}).total).toBe(before)
    expectError(() => inv().createMovement(movementInput(p.id, { type: 'transfer', quantityMilli: 100, targetWarehouseId: DEFAULT_WAREHOUSE })), 'VALIDATION')
  })

  it('transaction ortasında hata olursa sayaç dahil hiçbir şey kalmaz (rollback)', () => {
    const p = inv().createProduct(productInput())
    const seqBefore = ctx.db.get<{ value: number }>(`SELECT value FROM sequences WHERE name = 'stock_movement'`)
    expect(() =>
      ctx.db.transaction(() => {
        inv().createMovement(movementInput(p.id, { quantityMilli: 4000 }))
        inv().createMovement(movementInput(p.id, { quantityMilli: 1000 }))
        throw new Error('dış işlem başarısız')
      })
    ).toThrow('dış işlem başarısız')
    expect(stock(p.id)).toBe(0)
    expect(inv().listMovements({}).total).toBe(0)
    expect(ctx.db.get<{ value: number }>(`SELECT value FROM sequences WHERE name = 'stock_movement'`)).toEqual(seqBefore)
  })

  it('hareket iptali ters hareket oluşturur; iki kez iptal edilemez; fiziksel silme yok', () => {
    const p = inv().createProduct(productInput())
    const { movement: inMove } = inv().createMovement(movementInput(p.id, { quantityMilli: 5000 }))
    const rev = inv().cancelMovement(inMove!.id, 'Hatalı giriş')
    expect(rev.type).toBe('out')
    expect(rev.reversalOf).toBe(inMove!.id)
    expect(rev.description).toContain('İptal:')
    expect(stock(p.id)).toBe(0)
    expectError(() => inv().cancelMovement(inMove!.id), 'CONFLICT') // ikinci iptal
    expectError(() => inv().cancelMovement(rev.id), 'CONFLICT') // iptalin iptali
    expect(inv().listMovements({}).total).toBe(2)
    expect(inv().listMovements({}).items.find((m) => m.id === inMove!.id)?.reversedByNo).toBe(rev.movementNo)
    expect(() => ctx.db.run('DELETE FROM stock_movements WHERE id = ?', [inMove!.id])).toThrow(/silinemez/)
    expect(() => ctx.db.run('UPDATE stock_movements SET quantity_milli = 1 WHERE id = ?', [inMove!.id])).toThrow(/değiştirilemez/)
  })

  it('yetersiz stok nedeniyle girişin iptali engellenir; çıkış iptali stoğu geri verir', () => {
    const p = inv().createProduct(productInput())
    const { movement: inMove } = inv().createMovement(movementInput(p.id, { quantityMilli: 5000 }))
    const { movement: outMove } = inv().createMovement(movementInput(p.id, { type: 'out', quantityMilli: 4000 }))
    expectError(() => inv().cancelMovement(inMove!.id), 'INSUFFICIENT_STOCK')
    inv().cancelMovement(outMove!.id)
    expect(stock(p.id)).toBe(5000)
    inv().cancelMovement(inMove!.id)
    expect(stock(p.id)).toBe(0)
  })

  it('transfer iptali stoğu kaynak depoya geri taşır', () => {
    const p = inv().createProduct(productInput())
    const w2 = secondWarehouse()
    inv().createMovement(movementInput(p.id, { quantityMilli: 5000 }))
    const { movement: t } = inv().createMovement(movementInput(p.id, { type: 'transfer', quantityMilli: 2000, targetWarehouseId: w2 }))
    inv().cancelMovement(t!.id)
    const bal = inv().getProduct(p.id).balances
    expect(bal.find((b) => b.warehouseId === DEFAULT_WAREHOUSE)?.quantityMilli).toBe(5000)
    expect(bal.find((b) => b.warehouseId === w2)?.quantityMilli).toBe(0)
  })

  it('sayım düzeltmesi farkı hareket olarak yazar; fark yoksa hareket oluşturmaz', () => {
    const p = inv().createProduct(productInput())
    inv().createMovement(movementInput(p.id, { quantityMilli: 10_000 }))
    const down = inv().createMovement(movementInput(p.id, { type: 'count', quantityMilli: 8000 }))
    expect(down.movement?.type).toBe('count_out')
    expect(down.movement?.quantityMilli).toBe(2000)
    const up = inv().createMovement(movementInput(p.id, { type: 'count', quantityMilli: 9000 }))
    expect(up.movement?.type).toBe('count_in')
    expect(stock(p.id)).toBe(9000)
    const same = inv().createMovement(movementInput(p.id, { type: 'count', quantityMilli: 9000 }))
    expect(same.movement).toBeNull()
    expect(same.warnings).toHaveLength(1)
  })

  it('ondalıksız birimde kesirli miktarı reddeder; Kg birimde kabul eder', () => {
    const adet = inv().createProduct(productInput())
    const kg = inv().createProduct(productInput({ code: 'KG-1', name: 'Un', unitId: UNIT_KG }))
    expectError(() => inv().createMovement(movementInput(adet.id, { quantityMilli: 1500 })), 'VALIDATION')
    inv().createMovement(movementInput(kg.id, { quantityMilli: 1500 }))
    expect(stock(kg.id)).toBe(1500)
    expect(UNIT_ADET).toBeTruthy()
  })

  it('tarih ve ürün filtreleriyle hareket geçmişini listeler', () => {
    const p = inv().createProduct(productInput())
    inv().createMovement(movementInput(p.id, { movementDate: '2026-01-10T10:00:00.000Z' }))
    inv().createMovement(movementInput(p.id, { movementDate: '2026-02-10T10:00:00.000Z' }))
    expect(inv().listMovements({ from: '2026-02-01T00:00:00.000Z' }).total).toBe(1)
    expect(inv().listMovements({ to: '2026-01-31T23:59:59.999Z' }).total).toBe(1)
    expect(inv().listMovements({ productId: p.id, type: 'in' }).total).toBe(2)
    expect(inv().listMovements({ q: 'kablo' }).total).toBe(2)
  })
})

describe('hareketli ağırlıklı ortalama maliyet', () => {
  it('girişlerde ortalamayı hesaplar', () => {
    const p = inv().createProduct(productInput())
    inv().createMovement(movementInput(p.id, { quantityMilli: 10_000, unitCostMinor: 1000 })) // 10 × 10,00
    inv().createMovement(movementInput(p.id, { quantityMilli: 10_000, unitCostMinor: 2000 })) // 10 × 20,00
    const d = inv().getProduct(p.id)
    expect(d.avgCostMinor).toBe(1500)
    expect(d.stockValueMinor).toBe(30_000)
  })

  it('çıkış ortalama maliyetle değerlenir ve ortalamayı değiştirmez', () => {
    const p = inv().createProduct(productInput())
    inv().createMovement(movementInput(p.id, { quantityMilli: 10_000, unitCostMinor: 1000 }))
    inv().createMovement(movementInput(p.id, { quantityMilli: 10_000, unitCostMinor: 2000 }))
    const { movement } = inv().createMovement(movementInput(p.id, { type: 'out', quantityMilli: 5000 }))
    expect(movement?.unitCostMinor).toBe(1500)
    expect(movement?.totalCostMinor).toBe(7500)
    const d = inv().getProduct(p.id)
    expect(d.avgCostMinor).toBe(1500)
    expect(d.stockValueMinor).toBe(22_500)
    // yeni giriş: 15 × 15,00 + 5 × 30,00 = 375,00 / 20 = 18,75
    inv().createMovement(movementInput(p.id, { quantityMilli: 5000, unitCostMinor: 3000 }))
    expect(inv().getProduct(p.id).avgCostMinor).toBe(1875)
  })

  it('kuruş yuvarlama artığı bırakmadan tüm stoğu çıkarır', () => {
    const p = inv().createProduct(productInput())
    inv().createMovement(movementInput(p.id, { quantityMilli: 3000, unitCostMinor: 333 })) // 9,99
    inv().createMovement(movementInput(p.id, { type: 'out', quantityMilli: 1000 }))
    inv().createMovement(movementInput(p.id, { type: 'out', quantityMilli: 2000 }))
    const d = inv().getProduct(p.id)
    expect(d.stockMilli).toBe(0)
    expect(d.stockValueMinor).toBe(0)
  })

  it('iptal, değeri orijinal maliyetle geri alır', () => {
    const p = inv().createProduct(productInput())
    inv().createMovement(movementInput(p.id, { quantityMilli: 10_000, unitCostMinor: 1000 }))
    const { movement: second } = inv().createMovement(movementInput(p.id, { quantityMilli: 10_000, unitCostMinor: 2000 }))
    inv().cancelMovement(second!.id)
    const d = inv().getProduct(p.id)
    expect(d.stockMilli).toBe(10_000)
    expect(d.avgCostMinor).toBe(1000)
  })

  it('ondalık miktarlarda float hatası oluşmaz', () => {
    const p = inv().createProduct(productInput({ code: 'F-1', name: 'Kumaş', unitId: UNIT_KG }))
    for (let i = 0; i < 10; i++) inv().createMovement(movementInput(p.id, { quantityMilli: 100, unitCostMinor: 1010 })) // 10 × 0,1 kg × 10,10
    const d = inv().getProduct(p.id)
    expect(d.stockMilli).toBe(1000)
    expect(d.stockValueMinor).toBe(1010)
  })

  it('taşma riski olan çok büyük hareket tutarını reddeder', () => {
    const p = inv().createProduct(productInput())
    expectError(() => inv().createMovement(movementInput(p.id, { quantityMilli: 1_000_000_000_000, unitCostMinor: 99_999_999_999 })), 'VALIDATION')
    expect(stock(p.id)).toBe(0)
  })

  it('para birimi TRY olmayan üründe maliyet belirtilmelidir', () => {
    const p = inv().createProduct(productInput({ currency: 'USD' }))
    expectError(() => inv().createMovement({ ...movementInput(p.id), unitCostMinor: undefined }), 'VALIDATION')
  })
})

describe('kritik stok ve gösterge paneli', () => {
  it('minimum seviyenin altındaki ürünleri kritik işaretler', () => {
    const a = inv().createProduct(productInput({ code: 'A', name: 'A', minStockMilli: 5000 }))
    const b = inv().createProduct(productInput({ code: 'B', name: 'B', minStockMilli: 5000 }))
    inv().createMovement(movementInput(a.id, { quantityMilli: 2000 }))
    inv().createMovement(movementInput(b.id, { quantityMilli: 9000 }))
    inv().createProduct(productInput({ code: 'C', name: 'C' })) // min 0 → kritik değil
    const crit = inv().listProducts({ criticalOnly: true })
    expect(crit.items.map((p) => p.code)).toEqual(['A'])
    const d = ctx.dashboard.get()
    expect(d.productCount).toBe(3)
    expect(d.criticalCount).toBe(1)
    expect(d.stockCostMinor).toBe(2000 * 1 + 9000 * 1) // (2 + 9 adet) × 10,00 = 110,00
    expect(d.recentMovements).toHaveLength(2)
    expect(d.flow).toHaveLength(14)
    expect(d.flow.reduce((s, f) => s + f.inMinor, 0)).toBe(11_000)
  })

  it('veri yokken gösterge paneli sıfır döner (sahte veri yok)', () => {
    const d = ctx.dashboard.get()
    expect([d.productCount, d.customerCount, d.supplierCount, d.criticalCount, d.stockCostMinor]).toEqual([0, 0, 0, 0, 0])
    expect(d.recentMovements).toEqual([])
    expect(d.flow.every((f) => f.inMinor === 0 && f.outMinor === 0)).toBe(true)
  })

  it('iptal edilen hareketler grafiğe girmez', () => {
    const p = inv().createProduct(productInput())
    const { movement } = inv().createMovement(movementInput(p.id, { quantityMilli: 2000 }))
    inv().cancelMovement(movement!.id)
    const d = ctx.dashboard.get()
    expect(d.flow.reduce((s, f) => s + f.inMinor + f.outMinor, 0)).toBe(0)
  })
})
