import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ipcChannelNames } from '@shared/channels'
import { ipcChannels, ipcSchemas } from '@shared/contract'
import type { AppContext } from '@services/app'
import type { ExportTable } from '@services/export'
import { createHandlers, dispatch } from '@services/handlers'
import { cleanupTempDirs, createTestContext, DEFAULT_WAREHOUSE, movementInput, productInput } from './helpers'

let ctx: AppContext
let saved: { table: ExportTable; content: string } | null
let handlers: ReturnType<typeof createHandlers>

beforeEach(() => {
  ctx = createTestContext()
  saved = null
  handlers = createHandlers(ctx, {
    appInfo: () => ({ name: 't', version: '0', electron: '', node: '', chrome: '', platform: '', dataDir: '', dbPath: '', logDir: '', schemaVersion: 3 }),
    saveFile: async (table, _format, content) => {
      saved = { table, content }
      return { saved: true, path: 'test' }
    }
  })
})
afterEach(cleanupTempDirs)

const call = (channel: string, input?: unknown) => dispatch(ctx, handlers, channel, input)

describe('IPC doğrulama ve hata yönetimi', () => {
  it('tüm kanallar için işleyici tanımlıdır', () => {
    for (const ch of ipcChannels) expect(typeof handlers[ch]).toBe('function')
  })

  it('preload kanal listesi şemalarla birebir aynıdır', () => {
    expect([...ipcChannelNames].sort()).toEqual(Object.keys(ipcSchemas).sort())
  })

  it('bilinmeyen kanalı ve prototip anahtarlarını reddeder', async () => {
    expect((await call('fs.readFile', { path: 'C:\\x' })).ok).toBe(false)
    expect((await call('__proto__')).ok).toBe(false)
    expect((await call('constructor')).ok).toBe(false)
  })

  it('geçersiz girdiyi alan bazlı hata mesajlarıyla reddeder; veritabanına dokunmaz', async () => {
    const res = await call('products.create', productInput({ name: '', unitId: '' }))
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.error.code).toBe('VALIDATION')
      expect(res.error.fieldErrors?.name).toContain('zorunludur')
      expect(res.error.fieldErrors?.unitId).toBeTruthy()
    }
    expect(ctx.inventory.listProducts({}).total).toBe(0)
  })

  it('beklenmeyen alanları ve yanlış tipleri reddeder', async () => {
    expect((await call('products.list', { page: 'bir' })).ok).toBe(false)
    expect((await call('products.list', { pageSize: 100000 })).ok).toBe(false)
    expect((await call('products.get', {})).ok).toBe(false)
    expect((await call('movements.create', { ...movementInput('x'), quantityMilli: 1.5 })).ok).toBe(false)
  })

  it('iş kuralı hatalarını kod ve mesajla döndürür', async () => {
    await call('products.create', productInput())
    const dup = await call('products.create', productInput({ code: 'onf-001' }))
    expect(dup.ok).toBe(false)
    if (!dup.ok) {
      expect(dup.error.code).toBe('DUPLICATE')
      expect(dup.error.fieldErrors?.code).toBeTruthy()
    }
  })

  it('uçtan uca: ürün oluştur → giriş → ara → dışa aktar', async () => {
    const created = await call('products.create', productInput())
    expect(created.ok).toBe(true)
    const id = (created as { ok: true; data: { id: string } }).data.id
    expect((await call('movements.create', movementInput(id, { quantityMilli: 3000 }))).ok).toBe(true)
    const found = await call('products.list', { q: 'KABLO' })
    expect(found.ok && (found.data as { total: number }).total).toBe(1)

    const exp = await call('export.save', { dataset: 'products', format: 'csv' })
    expect(exp.ok).toBe(true)
    expect(saved?.content).toContain('ONF-001')
    expect(saved?.content).toContain('USB Kablosu')
    const exp2 = await call('export.save', { dataset: 'movements', format: 'xml' })
    expect(exp2.ok).toBe(true)
    expect(saved?.content).toContain('SH-000001')
  })

  it('cari ekstre dışa aktarma bir cari ister', async () => {
    const r = await call('export.save', { dataset: 'statement', format: 'csv' })
    expect(r.ok).toBe(false)
    expect(DEFAULT_WAREHOUSE).toBeTruthy()
  })

  it('firma bilgileri ve ayarlar kaydedilir ve geri okunur', async () => {
    const bad = await call('company.save', { name: 'Test', taxOffice: '', taxNumber: '12', phone: '', email: '', address: '', city: '', district: '', currency: 'TRY' })
    expect(bad.ok).toBe(false)
    const ok = await call('company.save', { name: 'Örnek Firma Ltd.', taxOffice: 'Merkez', taxNumber: '', phone: '', email: 'info@ornek.test', address: '', city: 'İzmir', district: '', currency: 'TRY' })
    expect(ok.ok).toBe(true)
    expect(ctx.settings.getCompany().name).toBe('Örnek Firma Ltd.')
    await call('company.save', { name: 'Güncel Ünvan', taxOffice: '', taxNumber: '', phone: '', email: '', address: '', city: '', district: '', currency: 'EUR' })
    expect(ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM companies')?.n).toBe(1)
    await call('settings.save', { theme: 'dark', allowNegativeStock: true, blockOnRiskLimit: true })
    expect(ctx.settings.getSettings()).toEqual({ theme: 'dark', allowNegativeStock: true, blockOnRiskLimit: true })
  })

  it('denetim kaydı (audit log) tutulur', async () => {
    await call('products.create', productInput())
    const n = ctx.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM audit_logs WHERE entity = 'products' AND action = 'create'`)?.n
    expect(n).toBe(1)
  })
})
