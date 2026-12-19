import { afterEach, describe, expect, it } from 'vitest'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Db } from '@database/connection'
import { loadMigrations, migrate } from '@database/migrate'
import { createContext } from '@services/app'
import { Logger } from '@services/logger'
import { accountInput, cleanupTempDirs, createTestContext, MIGRATIONS_DIR, movementInput, openMigrated, productInput, tempDir } from './helpers'

afterEach(cleanupTempDirs)

describe('veritabanı ve migration', () => {
  it('veritabanını ve tüm tabloları oluşturur', () => {
    const db = openMigrated()
    const tables = db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`).map((t) => t.name)
    for (const t of ['companies', 'products', 'categories', 'brands', 'units', 'warehouses', 'stock_movements',
      'accounts', 'account_movements', 'settings', 'audit_logs', 'migrations']) {
      expect(tables).toContain(t)
    }
    expect(db.get<{ foreign_keys: number }>('PRAGMA foreign_keys')?.foreign_keys).toBe(1)
    // Sistem referans verisi: birimler ve varsayılan depo
    expect(db.all('SELECT * FROM units').length).toBeGreaterThanOrEqual(3)
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM warehouses WHERE is_default = 1')?.n).toBe(1)
  })

  it('migration tekrar çalıştırıldığında hiçbir şey uygulamaz', () => {
    const db = openMigrated()
    const again = migrate(db, loadMigrations(MIGRATIONS_DIR))
    expect(again.applied).toEqual([])
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM migrations')?.n).toBe(loadMigrations(MIGRATIONS_DIR).length)
  })

  it('uygulanmış migration dosyası değiştirilirse durur', () => {
    const dir = tempDir()
    for (const f of ['0001_core.sql']) copyFileSync(join(MIGRATIONS_DIR, f), join(dir, f))
    const db = Db.open(':memory:')
    migrate(db, loadMigrations(dir))
    writeFileSync(join(dir, '0001_core.sql'), readFileSync(join(dir, '0001_core.sql'), 'utf8') + '\n-- değişti')
    expect(() => migrate(db, loadMigrations(dir))).toThrow(/değiştirilmiş/)
  })

  it('hatalı migration geri alınır ve kayıt bırakmaz', () => {
    const dir = tempDir()
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, '0001_bad.sql'), 'CREATE TABLE ok_table (a TEXT); INSERT INTO yok_tablo VALUES (1);')
    const db = Db.open(':memory:')
    expect(() => migrate(db, loadMigrations(dir))).toThrow()
    expect(db.all(`SELECT name FROM sqlite_master WHERE name = 'ok_table'`)).toHaveLength(0)
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM migrations')?.n).toBe(0)
  })

  it('uygulama yeniden açıldığında veriler kalıcıdır', () => {
    const path = join(tempDir(), 'kalici.db')
    let ctx = createTestContext(path)
    const p = ctx.inventory.createProduct(productInput())
    ctx.inventory.createMovement(movementInput(p.id, { quantityMilli: 7000 }))
    const acc = ctx.accounts.create(accountInput({ title: 'Kalıcı Cari' }))
    ctx.db.close()

    const db = openMigrated(path) // yeniden aç + migration (no-op)
    ctx = createContext(db, new Logger(tempDir(), 'error'))
    const found = ctx.inventory.listProducts({ q: 'kablo' })
    expect(found.total).toBe(1)
    expect(found.items[0]?.stockMilli).toBe(7000)
    expect(ctx.accounts.get(acc.id).title).toBe('Kalıcı Cari')
    ctx.db.close()
  })

  it('transaction hata olursa geri alınır; iç içe savepoint çalışır', () => {
    const db = openMigrated()
    expect(() =>
      db.transaction(() => {
        db.run(`INSERT INTO settings (key, value, updated_at) VALUES ('a','1','x')`)
        db.transaction(() => db.run(`INSERT INTO settings (key, value, updated_at) VALUES ('b','2','x')`))
        throw new Error('patla')
      })
    ).toThrow('patla')
    expect(db.get('SELECT 1 FROM settings WHERE key IN (\'a\',\'b\')')).toBeUndefined()

    db.transaction(() => {
      db.run(`INSERT INTO settings (key, value, updated_at) VALUES ('c','1','x')`)
      expect(() => db.transaction(() => {
        db.run(`INSERT INTO settings (key, value, updated_at) VALUES ('d','1','x')`)
        throw new Error('iç hata')
      })).toThrow('iç hata')
    })
    expect(db.get('SELECT 1 FROM settings WHERE key = \'c\'')).toBeDefined()
    expect(db.get('SELECT 1 FROM settings WHERE key = \'d\'')).toBeUndefined()
  })

  it('SQL enjeksiyonu denemesi veri olarak saklanır', () => {
    const ctx = createTestContext()
    const evil = `x'); DROP TABLE products; --`
    ctx.inventory.createProduct(productInput({ code: 'EVIL-1', name: evil }))
    expect(ctx.inventory.listProducts({ q: evil }).total).toBe(1)
    expect(ctx.inventory.listProducts({}).total).toBe(1)
  })
})

