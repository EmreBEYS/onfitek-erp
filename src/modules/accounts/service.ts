import { audit, newId, nextNumber, nowIso, type Db } from '@database/connection'
import { AppError } from '@shared/errors'
import { formatMoney } from '@shared/money'
import type {
  AccountInput,
  AccountListQuery,
  AccountMovementCreateInput,
  AccountStatementQuery,
  AccountUpdateInput
} from '@shared/schemas'
import { emptyToNull, foldTr, normalizeCode } from '@shared/text'
import { normalizeIban } from '@shared/validators'
import type {
  AccountMovementResult,
  AccountMovementRow,
  AccountRow,
  AccountStatement,
  Page,
  StatementRow
} from '@shared/types'
import { ensureExists, getSetting, SOURCE_LABEL, toPage, type SourceRef } from '../common'
import * as repo from './repository'

function accountSearchText(v: AccountInput, code: string): string {
  return foldTr(
    [code, v.title, v.taxNumber, v.nationalId, v.contactPerson, v.phone, v.email, v.city, v.district].join(' ')
  )
}

/**
 * Cari hesap kuralları.
 *
 * Bakiye = Σ borç − Σ alacak (cari hesabın kendi para biriminde).
 *   • Borç (debit):   cari bize borçlanır      → bakiye artar.   Örn. satış, yaptığımız ödeme
 *   • Alacak (credit): cari azalır             → bakiye düşer.   Örn. tahsilat, alış
 *   • Bakiye > 0: cari bize borçlu (alacağımız var).  Bakiye < 0: biz cariye borçluyuz.
 */
export class AccountService {
  constructor(private readonly db: Db) {}

  list(q: AccountListQuery, all = false): Page<AccountRow> {
    const { rows, total } = repo.listAccounts(this.db, q, all)
    return toPage(rows, total, q, all)
  }

  get(id: string): AccountRow {
    return ensureExists(repo.getAccount(this.db, id), 'Cari kart')
  }

  create(input: AccountInput): AccountRow {
    const { db } = this
    return db.transaction(() => {
      let code = normalizeCode(input.code)
      if (!code) {
        do code = nextNumber(db, 'account', 'CR')
        while (db.get('SELECT 1 FROM accounts WHERE code = ?', [code]))
      }
      const id = newId()
      this.assertUnique(input, code, id)
      const now = nowIso()
      db.run(
        `INSERT INTO accounts (id, code, kind, party_type, title, tax_number, tax_office, national_id, contact_person,
           phone, email, city, district, address, iban, currency, risk_limit_minor, payment_term_days, description,
           active, search_text, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        this.values(input, code, id, now)
      )
      audit(db, 'accounts', id, 'create', { code })
      if (input.openingSide && input.openingAmountMinor > 0) {
        this.insertMovement({
          accountId: id, type: 'opening', currency: input.currency,
          debit: input.openingSide === 'debit' ? input.openingAmountMinor : 0,
          credit: input.openingSide === 'credit' ? input.openingAmountMinor : 0,
          date: now, dueDate: null, description: 'Açılış bakiyesi', reversalOf: null, ref: null
        })
      }
      return this.get(id)
    })
  }

  update(input: AccountUpdateInput): AccountRow {
    const { db } = this
    return db.transaction(() => {
      const cur = ensureExists(repo.getAccount(db, input.id), 'Cari kart')
      const code = normalizeCode(input.code) || cur.code
      this.assertUnique(input, code, input.id)
      const hasMovements = !!db.get('SELECT 1 FROM account_movements WHERE account_id = ? LIMIT 1', [input.id])
      if (hasMovements && input.currency !== cur.currency) {
        throw new AppError('CONFLICT', 'Hareketi bulunan carinin para birimi değiştirilemez', {
          currency: 'Hareketi bulunan carinin para birimi değiştirilemez'
        })
      }
      db.run(
        `UPDATE accounts SET code=?, kind=?, party_type=?, title=?, tax_number=?, tax_office=?, national_id=?,
           contact_person=?, phone=?, email=?, city=?, district=?, address=?, iban=?, currency=?, risk_limit_minor=?,
           payment_term_days=?, description=?, active=?, search_text=?, updated_at=? WHERE id=?`,
        this.updateValues(input, code)
      )
      audit(db, 'accounts', input.id, 'update', { code })
      return this.get(input.id)
    })
  }

  /** Cariler fiziksel olarak silinmez; pasife alınır. */
  setActive(id: string, active: boolean): AccountRow {
    const { db } = this
    return db.transaction(() => {
      ensureExists(db.get('SELECT id FROM accounts WHERE id = ?', [id]), 'Cari kart')
      db.run('UPDATE accounts SET active = ?, updated_at = ? WHERE id = ?', [active ? 1 : 0, nowIso(), id])
      audit(db, 'accounts', id, active ? 'activate' : 'deactivate')
      return this.get(id)
    })
  }

  private values(v: AccountInput, code: string, id: string, now: string) {
    return [
      id, code, v.kind, v.partyType, v.title.trim(), emptyToNull(v.taxNumber), emptyToNull(v.taxOffice),
      emptyToNull(v.nationalId), emptyToNull(v.contactPerson), emptyToNull(v.phone), emptyToNull(v.email),
      emptyToNull(v.city), emptyToNull(v.district), emptyToNull(v.address),
      v.iban ? normalizeIban(v.iban) : null, v.currency, v.riskLimitMinor, v.paymentTermDays,
      emptyToNull(v.description), v.active ? 1 : 0, accountSearchText(v, code), now, now
    ]
  }

  private updateValues(v: AccountUpdateInput, code: string) {
    const [, ...rest] = this.values(v, code, v.id, '')
    // values(): [id, code, ..., search_text, created_at, updated_at] → UPDATE sırası: code..search_text, updated_at, id
    return [...rest.slice(0, -2), nowIso(), v.id]
  }

  private assertUnique(v: AccountInput, code: string, selfId: string): void {
    const { db } = this
    if (db.get('SELECT 1 FROM accounts WHERE code = ? AND id <> ?', [code, selfId])) {
      throw new AppError('DUPLICATE', `${code} cari kodu zaten kullanılıyor`, { code: 'Bu cari kodu zaten kullanılıyor' })
    }
    const tax = emptyToNull(v.taxNumber)
    if (tax && db.get('SELECT 1 FROM accounts WHERE tax_number = ? AND id <> ?', [tax, selfId])) {
      throw new AppError('DUPLICATE', 'Bu vergi numarası başka bir carede kayıtlı', { taxNumber: 'Bu vergi numarası kayıtlı' })
    }
    const nid = emptyToNull(v.nationalId)
    if (nid && db.get('SELECT 1 FROM accounts WHERE national_id = ? AND id <> ?', [nid, selfId])) {
      throw new AppError('DUPLICATE', 'Bu T.C. kimlik numarası başka bir carede kayıtlı', { nationalId: 'Bu kimlik numarası kayıtlı' })
    }
  }

  /* ------------------------------------------------------------- hareketler */

  listMovements(accountId: string, paging: { page?: number; pageSize?: number }): Page<AccountMovementRow> {
    this.get(accountId)
    const { rows, total } = repo.listAccountMovements(this.db, accountId, paging)
    return toPage(rows, total, paging)
  }

  /**
   * Cari hareket ekler. `source` verilirse hareket o belgeye bağlanır ve risk limiti, ayardaki
   * "risk limitinde engelle" kuralına göre uygulanır (elle girilen hareketlerde yalnızca uyarı).
   */
  addMovement(input: AccountMovementCreateInput, source?: SourceRef): AccountMovementResult {
    const { db } = this
    return db.transaction(() => {
      const account = this.get(input.accountId)
      if (!account.active) throw new AppError('VALIDATION', 'Pasif cariye hareket girilemez')
      let debit = 0
      let credit = 0
      switch (input.type) {
        case 'opening':
          if (!input.side) throw new AppError('VALIDATION', 'Açılış için borç ya da alacak seçin', { side: 'Borç ya da alacak seçin' })
          if (input.side === 'debit') debit = input.amountMinor
          else credit = input.amountMinor
          break
        case 'debit':
          debit = input.amountMinor
          break
        case 'credit':
          credit = input.amountMinor
          break
        case 'collection':
          if (account.kind === 'supplier') {
            throw new AppError('VALIDATION', 'Tahsilat yalnızca müşteri carilerine girilebilir', { type: 'Tedarikçiye tahsilat girilemez' })
          }
          credit = input.amountMinor
          break
        case 'payment':
          if (account.kind === 'customer') {
            throw new AppError('VALIDATION', 'Ödeme yalnızca tedarikçi carilerine girilebilir', { type: 'Müşteriye ödeme girilemez' })
          }
          debit = input.amountMinor
          break
      }
      const id = this.insertMovement({
        accountId: account.id, type: input.type, currency: account.currency, debit, credit,
        date: new Date(input.movementDate).toISOString(),
        dueDate: input.dueDate ? new Date(input.dueDate).toISOString() : null,
        description: emptyToNull(input.description), reversalOf: null, ref: source ?? null
      })
      const warnings: string[] = []
      const after = this.get(account.id)
      if (after.riskExceeded) {
        const text = `Risk limiti aşıldı: bakiye ${formatMoney(after.balanceMinor, after.currency)}, limit ${formatMoney(after.riskLimitMinor, after.currency)}`
        if (source && debit > 0 && getSetting(db, 'block_on_risk_limit', '0') === '1') {
          throw new AppError('CONFLICT', `${text}. Ayarlarda risk limitinde engelleme açık olduğu için işlem yapılmadı.`)
        }
        warnings.push(text)
      }
      return { movement: ensureExists(repo.getAccountMovement(db, id), 'Hareket'), warnings }
    })
  }

  /**
   * İptal: ters (borç↔alacak) hareket oluşturulur; aynı hareket iki kez iptal edilemez.
   * Belgeye bağlı hareket yalnızca belgenin iptaliyle (`bySource`) iptal edilebilir.
   */
  cancelMovement(id: string, description?: string, bySource?: SourceRef): AccountMovementRow {
    const { db } = this
    return db.transaction(() => {
      const orig = ensureExists(repo.getAccountMovement(db, id), 'Hareket')
      if (orig.sourceType && (orig.sourceType !== bySource?.type || orig.sourceId !== bySource.id)) {
        throw new AppError(
          'CONFLICT',
          `Bu hareket ${orig.sourceNo || 'bir belge'} numaralı ${SOURCE_LABEL[orig.sourceType] ?? 'belgeye'} bağlı; iptal için belgeyi iptal edin`
        )
      }
      if (orig.reversalOf) throw new AppError('CONFLICT', 'İptal hareketi tekrar iptal edilemez')
      if (orig.reversedById) throw new AppError('CONFLICT', `Bu hareket zaten iptal edilmiş (${orig.reversedByNo})`)
      const note = [`İptal: ${orig.movementNo}`, description?.trim()].filter(Boolean).join(' - ')
      const newMovementId = this.insertMovement({
        accountId: orig.accountId, type: 'reversal', currency: orig.currency,
        debit: orig.creditMinor, credit: orig.debitMinor, date: nowIso(), dueDate: null,
        description: note, reversalOf: orig.id,
        ref: orig.sourceType ? { type: orig.sourceType as SourceRef['type'], id: orig.sourceId } : null
      })
      return ensureExists(repo.getAccountMovement(db, newMovementId), 'Hareket')
    })
  }

  private insertMovement(m: {
    accountId: string
    type: AccountMovementRow['type']
    currency: string
    debit: number
    credit: number
    date: string
    dueDate: string | null
    description: string | null
    reversalOf: string | null
    ref: SourceRef | null
  }): string {
    const { db } = this
    const id = newId()
    const no = nextNumber(db, 'account_movement', 'CH')
    try {
      db.run(
        `INSERT INTO account_movements (id, movement_no, account_id, type, debit_minor, credit_minor, currency,
           movement_date, due_date, description, reversal_of, source_type, source_id, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [id, no, m.accountId, m.type, m.debit, m.credit, m.currency, m.date, m.dueDate, m.description, m.reversalOf,
          m.ref?.type ?? null, m.ref?.id ?? null, nowIso()]
      )
    } catch (e) {
      if (m.reversalOf && String(e).includes('UNIQUE')) throw new AppError('CONFLICT', 'Bu hareket zaten iptal edilmiş')
      throw e
    }
    audit(db, 'account_movements', id, m.reversalOf ? 'reverse' : 'create', { no, type: m.type })
    return id
  }

  /** Cari hesap ekstresi: devir bakiyesi + dönem hareketleri + yürüyen bakiye. */
  statement(q: AccountStatementQuery): AccountStatement {
    const account = this.get(q.accountId)
    const carried = q.from ? repo.balanceBefore(this.db, q.accountId, q.from) : 0
    let running = carried
    let totalDebit = 0
    let totalCredit = 0
    const rows: StatementRow[] = repo.statementMovements(this.db, q.accountId, q.from, q.to).map((m) => {
      running += m.debitMinor - m.creditMinor
      totalDebit += m.debitMinor
      totalCredit += m.creditMinor
      return { ...m, balanceMinor: running }
    })
    return {
      account,
      from: q.from ?? '',
      to: q.to ?? '',
      carriedBalanceMinor: carried,
      rows,
      totalDebitMinor: totalDebit,
      totalCreditMinor: totalCredit,
      closingBalanceMinor: running
    }
  }
}
