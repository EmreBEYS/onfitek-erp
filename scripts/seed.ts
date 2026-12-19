/**
 * İsteğe bağlı DEMO verisi. Uygulama bu komutu kendiliğinden çalıştırmaz.
 *
 *   npm run seed                 → kullanıcı veri klasöründeki onfitek.db
 *   npm run seed -- --db yol.db  → belirtilen veritabanı
 *
 * Tüm firma, kişi, vergi numarası ve IBAN değerleri uydurmadır; gerçek veri değildir.
 * Veritabanında zaten stok kartı varsa hiçbir şey eklenmez.
 */
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { Db } from '../src/database/connection'
import { loadMigrations, migrate } from '../src/database/migrate'
import { createContext } from '../src/services/app'
import { Logger } from '../src/services/logger'

function defaultDbPath(): string {
  const base =
    process.platform === 'win32'
      ? (process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'))
      : process.platform === 'darwin'
        ? join(homedir(), 'Library', 'Application Support')
        : (process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'))
  return join(process.env.ONFITEK_DATA_DIR ?? join(base, 'onfitek-erp'), 'onfitek.db')
}

const argIdx = process.argv.indexOf('--db')
const dbPath = argIdx > 0 ? resolve(process.argv[argIdx + 1] ?? '') : defaultDbPath()
mkdirSync(dirname(dbPath), { recursive: true })

const db = Db.open(dbPath)
migrate(db, loadMigrations(resolve(__dirname, '../migrations')))
const ctx = createContext(db, new Logger(join(dirname(dbPath), 'logs')))
const { inventory, accounts } = ctx

if (inventory.listProducts({}).total > 0) {
  console.log('Veritabanında stok kartı var; demo verisi eklenmedi.')
  db.close()
  process.exit(0)
}

const unit = (name: string) => inventory.listLookups('units').find((u) => u.name === name)!.id
const cat = (name: string) => inventory.saveLookup({ kind: 'categories', name }).id
const brand = (name: string) => inventory.saveLookup({ kind: 'brands', name }).id
const wh1 = inventory.listWarehouses()[0]!.id
const wh2 = inventory.saveWarehouse({ code: '', name: 'Şube Depo', address: 'Örnek Mah. Deneme Sok. No:1', isDefault: false, active: true }).id

const kablo = cat('Kablo ve Aksesuar')
const kirtasiye = cat('Kırtasiye')
const gida = cat('Gıda')
const ornekMarka = brand('Örnek Marka')
const denemeMarka = brand('Deneme Marka')

const base = { barcode: '', model: '', brandId: '', description: '', currency: 'TRY' as const, vatRate: 20, active: true, maxStockMilli: 0 }
const products = [
  { code: 'ONF-001', name: 'USB Kablosu', categoryId: kablo, brandId: ornekMarka, unitId: unit('Adet'), purchasePriceMinor: 4500, salePriceMinor: 8900, minStockMilli: 20_000, qty: 120_000, out: 15_000 },
  { code: 'ONF-002', name: 'HDMI Kablosu 2 m', categoryId: kablo, brandId: ornekMarka, unitId: unit('Adet'), purchasePriceMinor: 9500, salePriceMinor: 17_900, minStockMilli: 15_000, qty: 40_000, out: 28_000 },
  { code: 'ONF-003', name: 'Şarj Adaptörü 20W', categoryId: kablo, brandId: denemeMarka, unitId: unit('Adet'), purchasePriceMinor: 18_000, salePriceMinor: 32_900, minStockMilli: 10_000, qty: 25_000, out: 3000 },
  { code: 'KRT-001', name: 'A4 Fotokopi Kâğıdı (Koli)', categoryId: kirtasiye, brandId: '', unitId: unit('Koli'), purchasePriceMinor: 21_000, salePriceMinor: 27_500, minStockMilli: 5000, qty: 30_000, out: 4000 },
  { code: 'KRT-002', name: 'Tükenmez Kalem (Mavi)', categoryId: kirtasiye, brandId: denemeMarka, unitId: unit('Adet'), purchasePriceMinor: 450, salePriceMinor: 1200, minStockMilli: 100_000, qty: 80_000, out: 0 },
  { code: 'GDA-001', name: 'Ayçiçek Yağı', categoryId: gida, brandId: '', unitId: unit('Litre'), purchasePriceMinor: 7800, salePriceMinor: 9900, minStockMilli: 50_000, qty: 220_000, out: 35_500 },
  { code: 'GDA-002', name: 'Toz Şeker', categoryId: gida, brandId: '', unitId: unit('Kg'), purchasePriceMinor: 2900, salePriceMinor: 3900, minStockMilli: 100_000, qty: 480_000, out: 120_250 },
  { code: 'GDA-003', name: 'IŞIK Çay 500 g', categoryId: gida, brandId: '', unitId: unit('Adet'), purchasePriceMinor: 6000, salePriceMinor: 8500, minStockMilli: 20_000, qty: 12_000, out: 0 }
]

for (const p of products) {
  const { qty, out, ...fields } = p
  const created = inventory.createProduct({ ...base, ...fields })
  inventory.createMovement({ type: 'opening', productId: created.id, warehouseId: wh1, targetWarehouseId: '', quantityMilli: qty, unitCostMinor: p.purchasePriceMinor, movementDate: new Date(Date.now() - 20 * 86_400_000).toISOString(), description: 'Demo açılış stoğu' })
  if (out > 0) inventory.createMovement({ type: 'out', productId: created.id, warehouseId: wh1, targetWarehouseId: '', quantityMilli: out, movementDate: new Date(Date.now() - 5 * 86_400_000).toISOString(), description: 'Demo satış çıkışı' })
  if (p.code === 'ONF-003') inventory.createMovement({ type: 'transfer', productId: created.id, warehouseId: wh1, targetWarehouseId: wh2, quantityMilli: 5000, movementDate: new Date().toISOString(), description: 'Demo transfer' })
}

const acc = { partyType: 'corporate' as const, taxNumber: '', taxOffice: '', nationalId: '', contactPerson: '', phone: '', email: '', city: '', district: '', address: '', iban: '', currency: 'TRY' as const, riskLimitMinor: 0, paymentTermDays: 30, description: '', active: true, code: '', openingSide: '' as const, openingAmountMinor: 0 }
const m1 = accounts.create({ ...acc, kind: 'customer', title: 'Deneme Ticaret Ltd. Şti.', contactPerson: 'Ayşe Örnek', city: 'İstanbul', district: 'Kadıköy', phone: '0212 000 00 01', riskLimitMinor: 5_000_000 })
const m2 = accounts.create({ ...acc, kind: 'customer', title: 'Örnek Market A.Ş.', city: 'Ankara', district: 'Çankaya', riskLimitMinor: 1_000_000, openingSide: 'debit', openingAmountMinor: 250_000 })
accounts.create({ ...acc, kind: 'customer', partyType: 'individual', title: 'Mehmet Deneme', city: 'İzmir' })
const t1 = accounts.create({ ...acc, kind: 'supplier', title: 'Şahane Toptan Gıda San. Tic.', city: 'Bursa', paymentTermDays: 45 })
accounts.create({ ...acc, kind: 'both', title: 'Karma Dağıtım Ltd. Şti.', city: 'Şanlıurfa' })
const usd = accounts.create({ ...acc, kind: 'supplier', title: 'Sample Imports Co.', currency: 'USD', city: 'İstanbul' })

const d = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString()
const mv = (accountId: string, type: 'debit' | 'credit' | 'collection' | 'payment', amountMinor: number, daysAgo: number, description: string) =>
  accounts.addMovement({ accountId, type, side: '', amountMinor, movementDate: d(daysAgo), dueDate: '', description })
mv(m1.id, 'debit', 1_250_000, 12, 'Demo satış')
mv(m1.id, 'collection', 500_000, 4, 'Demo tahsilat')
mv(m2.id, 'debit', 900_000, 8, 'Demo satış')
mv(m2.id, 'collection', 100_000, 2, 'Demo tahsilat')
mv(t1.id, 'credit', 2_000_000, 15, 'Demo alış')
mv(t1.id, 'payment', 750_000, 3, 'Demo ödeme')
mv(usd.id, 'credit', 480_000, 10, 'Demo alış (USD)')

console.log(`Demo verisi eklendi: ${dbPath}`)
db.close()
