import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AppContext } from '@services/app'
import { AppError } from '@shared/errors'
import type { AccountMovementCreateInput } from '@shared/schemas'
import { accountInput, cleanupTempDirs, createTestContext, makeIban, makeTckn, makeVkn } from './helpers'

let ctx: AppContext
beforeEach(() => {
  ctx = createTestContext()
})
afterEach(cleanupTempDirs)

const acc = () => ctx.accounts
const NOW = '2026-06-15T09:00:00.000Z'
const mv = (accountId: string, over: Partial<AccountMovementCreateInput>): AccountMovementCreateInput => ({
  accountId, type: 'debit', side: '', amountMinor: 100_000, movementDate: NOW, dueDate: '', description: '', ...over
})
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

describe('cari kart', () => {
  it('cari oluşturur, otomatik kod üretir ve bakiye sıfırdır', () => {
    const a = acc().create(accountInput({ title: 'Deneme Müşteri A.Ş.', city: 'İstanbul', iban: makeIban('0006100519786457841326') }))
    expect(a.code).toBe('CR-000001')
    expect(a.balanceMinor).toBe(0)
    expect(a.iban).toMatch(/^TR\d{24}$/)
    expect(acc().create(accountInput({ title: 'İkinci' })).code).toBe('CR-000002')
  })

  it('vergi no ve T.C. kimlik no çakışmasını reddeder', () => {
    const vkn = makeVkn('123456789')
    acc().create(accountInput({ taxNumber: vkn }))
    expectError(() => acc().create(accountInput({ title: 'Başka', taxNumber: vkn })), 'DUPLICATE')
    const tc = makeTckn('123456789')
    acc().create(accountInput({ title: 'Kişi', partyType: 'individual', nationalId: tc }))
    expectError(() => acc().create(accountInput({ title: 'Kişi 2', partyType: 'individual', nationalId: tc })), 'DUPLICATE')
  })

  it('düzenler, pasife alır; hareketli carinin para birimi değişmez', () => {
    const a = acc().create(accountInput({ openingSide: 'debit', openingAmountMinor: 5000 }))
    const u = acc().update({ ...accountInput({ title: 'Yeni Unvan', openingSide: '' }), id: a.id, code: a.code })
    expect(u.title).toBe('Yeni Unvan')
    expectError(() => acc().update({ ...accountInput({ currency: 'USD' }), id: a.id, code: a.code }), 'CONFLICT')
    expect(acc().setActive(a.id, false).active).toBe(false)
    expectError(() => acc().addMovement(mv(a.id, {})), 'VALIDATION')
  })

  it('hareketi olan cari fiziksel olarak silinemez', () => {
    const a = acc().create(accountInput({ openingSide: 'debit', openingAmountMinor: 5000 }))
    expect(() => ctx.db.run('DELETE FROM accounts WHERE id = ?', [a.id])).toThrow(/FOREIGN KEY/i)
  })

  it('müşteri/tedarikçi listelerini türe göre ayırır; "ikisi" her iki listede görünür', () => {
    acc().create(accountInput({ title: 'M1', kind: 'customer' }))
    acc().create(accountInput({ title: 'T1', kind: 'supplier' }))
    acc().create(accountInput({ title: 'MT1', kind: 'both' }))
    expect(acc().list({ kind: 'customer' }).items.map((a) => a.title).sort()).toEqual(['M1', 'MT1'])
    expect(acc().list({ kind: 'supplier' }).items.map((a) => a.title).sort()).toEqual(['MT1', 'T1'])
    expect(ctx.dashboard.get()).toMatchObject({ customerCount: 2, supplierCount: 2 })
  })

  it('Türkçe karakterli aramada büyük/küçük harf ayrımı yapmaz', () => {
    acc().create(accountInput({ title: 'ÇAĞRI İNŞAAT', city: 'Şanlıurfa', contactPerson: 'Ömer Işık' }))
    for (const q of ['çağrı', 'CAGRI', 'inşaat', 'INSAAT', 'şanlıurfa', 'SANLIURFA', 'omer isik', 'ÖMER IŞIK']) {
      expect(acc().list({ q }).total, q).toBe(1)
    }
    expect(acc().list({ q: 'yok' }).total).toBe(0)
  })
})

describe('borç / alacak yönü ve bakiye', () => {
  it('satış (borç) ve tahsilat (alacak): müşteri bakiyesi pozitif = cari bize borçlu', () => {
    const c = acc().create(accountInput({ kind: 'customer' }))
    acc().addMovement(mv(c.id, { type: 'debit', amountMinor: 100_000 })) // 1.000,00 satış
    expect(acc().get(c.id).balanceMinor).toBe(100_000)
    acc().addMovement(mv(c.id, { type: 'collection', amountMinor: 40_000 })) // 400,00 tahsilat
    const after = acc().get(c.id)
    expect(after.balanceMinor).toBe(60_000)
    expect(after.debitMinor).toBe(100_000)
    expect(after.creditMinor).toBe(40_000)
  })

  it('alış (alacak) ve ödeme (borç): tedarikçi bakiyesi negatif = biz cariye borçluyuz', () => {
    const s = acc().create(accountInput({ kind: 'supplier' }))
    acc().addMovement(mv(s.id, { type: 'credit', amountMinor: 100_000 }))
    expect(acc().get(s.id).balanceMinor).toBe(-100_000)
    acc().addMovement(mv(s.id, { type: 'payment', amountMinor: 30_000 }))
    expect(acc().get(s.id).balanceMinor).toBe(-70_000)
  })

  it('açılış bakiyesi borç ya da alacak olarak yazılır', () => {
    const d = acc().create(accountInput({ title: 'Borçlu', openingSide: 'debit', openingAmountMinor: 25_000 }))
    const c = acc().create(accountInput({ title: 'Alacaklı', openingSide: 'credit', openingAmountMinor: 25_000 }))
    expect(acc().get(d.id).balanceMinor).toBe(25_000)
    expect(acc().get(c.id).balanceMinor).toBe(-25_000)
    expect(acc().listMovements(d.id, {}).items[0]?.type).toBe('opening')
  })

  it('tahsilat tedarikçiye, ödeme müşteriye girilemez; "ikisi" carisine ikisi de girilir', () => {
    const c = acc().create(accountInput({ title: 'M', kind: 'customer' }))
    const s = acc().create(accountInput({ title: 'T', kind: 'supplier' }))
    const b = acc().create(accountInput({ title: 'B', kind: 'both' }))
    expectError(() => acc().addMovement(mv(s.id, { type: 'collection' })), 'VALIDATION')
    expectError(() => acc().addMovement(mv(c.id, { type: 'payment' })), 'VALIDATION')
    acc().addMovement(mv(b.id, { type: 'collection', amountMinor: 1000 }))
    acc().addMovement(mv(b.id, { type: 'payment', amountMinor: 1000 }))
    expect(acc().get(b.id).balanceMinor).toBe(0)
  })

  it('tutar ondalıklarında kuruş kesinliği korunur', () => {
    const c = acc().create(accountInput())
    for (let i = 0; i < 3; i++) acc().addMovement(mv(c.id, { amountMinor: 10 })) // 3 × 0,10
    acc().addMovement(mv(c.id, { type: 'collection', amountMinor: 30 }))
    expect(acc().get(c.id).balanceMinor).toBe(0)
  })

  it('farklı para birimleri birbirine karıştırılmaz', () => {
    const tl = acc().create(accountInput({ title: 'TL Cari', currency: 'TRY' }))
    const usd = acc().create(accountInput({ title: 'USD Cari', currency: 'USD' }))
    acc().addMovement(mv(tl.id, { amountMinor: 100_000 }))
    acc().addMovement(mv(usd.id, { amountMinor: 5_000 }))
    expect(acc().get(tl.id)).toMatchObject({ balanceMinor: 100_000, currency: 'TRY' })
    expect(acc().get(usd.id)).toMatchObject({ balanceMinor: 5_000, currency: 'USD' })
    expect(acc().listMovements(usd.id, {}).items.every((m) => m.currency === 'USD')).toBe(true)
  })

  it('geçersiz hareket (hem borç hem alacak) veritabanı kısıtıyla reddedilir', () => {
    const c = acc().create(accountInput())
    expect(() =>
      ctx.db.run(
        `INSERT INTO account_movements (id, movement_no, account_id, type, debit_minor, credit_minor, currency, movement_date, created_at)
         VALUES ('x','X-1',?,'debit',10,10,'TRY','2026-01-01','2026-01-01')`,
        [c.id]
      )
    ).toThrow(/CHECK/i)
  })
})

describe('risk limiti, iptal ve ekstre', () => {
  it('risk limiti aşılınca uyarı verir ama kaydı engellemez', () => {
    const c = acc().create(accountInput({ riskLimitMinor: 50_000 }))
    const ok = acc().addMovement(mv(c.id, { amountMinor: 40_000 }))
    expect(ok.warnings).toHaveLength(0)
    const over = acc().addMovement(mv(c.id, { amountMinor: 20_000 }))
    expect(over.warnings[0]).toContain('Risk limiti aşıldı')
    expect(acc().get(c.id)).toMatchObject({ balanceMinor: 60_000, riskExceeded: true })
    expect(acc().list({ riskExceededOnly: true }).total).toBe(1)
    acc().addMovement(mv(c.id, { type: 'collection', amountMinor: 30_000 }))
    expect(acc().get(c.id).riskExceeded).toBe(false)
  })

  it('iptal ters kayıt oluşturur; iki kez iptal edilemez', () => {
    const c = acc().create(accountInput())
    const { movement } = acc().addMovement(mv(c.id, { type: 'debit', amountMinor: 70_000 }))
    const rev = acc().cancelMovement(movement.id, 'Yanlış tutar')
    expect(rev).toMatchObject({ type: 'reversal', creditMinor: 70_000, debitMinor: 0, reversalOf: movement.id })
    expect(acc().get(c.id).balanceMinor).toBe(0)
    expectError(() => acc().cancelMovement(movement.id), 'CONFLICT')
    expectError(() => acc().cancelMovement(rev.id), 'CONFLICT')
    expect(acc().listMovements(c.id, {}).total).toBe(2)
    expect(() => ctx.db.run('DELETE FROM account_movements WHERE id = ?', [movement.id])).toThrow(/silinemez/)
  })

  it('ekstre devir bakiyesi, yürüyen bakiye ve toplamları verir', () => {
    const c = acc().create(accountInput())
    acc().addMovement(mv(c.id, { type: 'debit', amountMinor: 100_000, movementDate: '2026-01-10T10:00:00.000Z' }))
    acc().addMovement(mv(c.id, { type: 'collection', amountMinor: 30_000, movementDate: '2026-02-10T10:00:00.000Z' }))
    acc().addMovement(mv(c.id, { type: 'debit', amountMinor: 20_000, movementDate: '2026-02-20T10:00:00.000Z' }))
    const full = acc().statement({ accountId: c.id })
    expect(full.rows.map((r) => r.balanceMinor)).toEqual([100_000, 70_000, 90_000])
    expect(full).toMatchObject({ totalDebitMinor: 120_000, totalCreditMinor: 30_000, closingBalanceMinor: 90_000, carriedBalanceMinor: 0 })

    const feb = acc().statement({ accountId: c.id, from: '2026-02-01T00:00:00.000Z', to: '2026-02-28T23:59:59.999Z' })
    expect(feb.carriedBalanceMinor).toBe(100_000)
    expect(feb.rows).toHaveLength(2)
    expect(feb.closingBalanceMinor).toBe(90_000)
  })
})
