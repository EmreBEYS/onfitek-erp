import type { Db } from '@database/connection'
import type { AccountListQuery } from '@shared/schemas'
import type { Currency } from '@shared/money'
import type { AccountKind } from '@shared/schemas'
import type { AccountMovementRow, AccountMovementType, AccountRow } from '@shared/types'
import { addDateRange, bool, likePattern, pageParams } from '../common'

interface AccountRaw extends Omit<AccountRow, 'active' | 'riskExceeded' | 'kind' | 'currency' | 'partyType'> {
  active: number
  riskExceeded: number
  kind: string
  currency: string
  partyType: string
}

const ACCOUNT_SELECT = `
  SELECT a.id, a.code, a.kind AS kind, a.party_type AS partyType, a.title,
         COALESCE(a.tax_number, '') AS taxNumber, COALESCE(a.tax_office, '') AS taxOffice,
         COALESCE(a.national_id, '') AS nationalId, COALESCE(a.contact_person, '') AS contactPerson,
         COALESCE(a.phone, '') AS phone, COALESCE(a.email, '') AS email, COALESCE(a.city, '') AS city,
         COALESCE(a.district, '') AS district, COALESCE(a.address, '') AS address, COALESCE(a.iban, '') AS iban,
         a.currency AS currency, a.risk_limit_minor AS riskLimitMinor, a.payment_term_days AS paymentTermDays,
         COALESCE(a.description, '') AS description, a.active AS active,
         a.created_at AS createdAt, a.updated_at AS updatedAt,
         COALESCE(t.d, 0) AS debitMinor, COALESCE(t.c, 0) AS creditMinor,
         COALESCE(t.d, 0) - COALESCE(t.c, 0) AS balanceMinor,
         CASE WHEN a.risk_limit_minor > 0 AND COALESCE(t.d, 0) - COALESCE(t.c, 0) > a.risk_limit_minor
              THEN 1 ELSE 0 END AS riskExceeded
    FROM accounts a
    LEFT JOIN (SELECT account_id, SUM(debit_minor) AS d, SUM(credit_minor) AS c
                 FROM account_movements GROUP BY account_id) t ON t.account_id = a.id
`

function mapAccount(r: AccountRaw): AccountRow {
  return {
    ...r,
    kind: r.kind as AccountKind,
    partyType: r.partyType as AccountRow['partyType'],
    currency: r.currency as Currency,
    active: bool(r.active),
    riskExceeded: bool(r.riskExceeded)
  }
}

const ACCOUNT_SORT: Record<string, string> = {
  code: 'a.code COLLATE NOCASE',
  title: 'a.title COLLATE NOCASE',
  balance: 'balanceMinor',
  city: 'a.city COLLATE NOCASE',
  createdAt: 'a.created_at'
}

export function listAccounts(db: Db, q: AccountListQuery, all = false): { rows: AccountRow[]; total: number } {
  const where: string[] = []
  const params: (string | number)[] = []
  if (q.q?.trim()) {
    where.push(`a.search_text LIKE ? ESCAPE '\\'`)
    params.push(likePattern(q.q))
  }
  if (q.city?.trim()) {
    where.push(`a.search_text LIKE ? ESCAPE '\\'`)
    params.push(likePattern(q.city))
  }
  if (q.kind === 'customer') where.push(`a.kind IN ('customer','both')`)
  else if (q.kind === 'supplier') where.push(`a.kind IN ('supplier','both')`)
  else if (q.kind === 'both') where.push(`a.kind = 'both'`)
  if (q.status === 'active') where.push('a.active = 1')
  if (q.status === 'passive') where.push('a.active = 0')
  if (q.riskExceededOnly) {
    where.push('a.risk_limit_minor > 0 AND COALESCE(t.d, 0) - COALESCE(t.c, 0) > a.risk_limit_minor')
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
  const total = db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM (${ACCOUNT_SELECT} ${whereSql})`, params)?.n ?? 0
  const sortCol = ACCOUNT_SORT[q.sortBy ?? 'code'] ?? 'a.code'
  const dir = q.sortDir === 'desc' ? 'DESC' : 'ASC'
  const { limit, offset } = pageParams(q, all)
  const rows = db
    .all<AccountRaw>(`${ACCOUNT_SELECT} ${whereSql} ORDER BY ${sortCol} ${dir}, a.code ASC LIMIT ? OFFSET ?`, [
      ...params,
      limit,
      offset
    ])
    .map(mapAccount)
  return { rows, total }
}

export function getAccount(db: Db, id: string): AccountRow | undefined {
  const r = db.get<AccountRaw>(`${ACCOUNT_SELECT} WHERE a.id = ?`, [id])
  return r ? mapAccount(r) : undefined
}

const MOVEMENT_SELECT = `
  SELECT m.id, m.movement_no AS movementNo, m.account_id AS accountId, m.type AS type,
         m.debit_minor AS debitMinor, m.credit_minor AS creditMinor, m.currency AS currency,
         m.movement_date AS movementDate, COALESCE(m.due_date, '') AS dueDate,
         COALESCE(m.description, '') AS description, COALESCE(m.reversal_of, '') AS reversalOf,
         COALESCE(orig.movement_no, '') AS reversalOfNo, COALESCE(rev.id, '') AS reversedById,
         COALESCE(rev.movement_no, '') AS reversedByNo,
         COALESCE(m.source_type, '') AS sourceType, COALESCE(m.source_id, '') AS sourceId,
         COALESCE(sd.document_no, '') AS sourceNo, m.created_at AS createdAt
    FROM account_movements m
    LEFT JOIN account_movements orig ON orig.id = m.reversal_of
    LEFT JOIN account_movements rev ON rev.reversal_of = m.id
    LEFT JOIN sales_documents sd ON m.source_type = 'sales' AND sd.id = m.source_id
`

type MovementRaw = Omit<AccountMovementRow, 'type' | 'currency'> & { type: string; currency: string }
const mapMovement = (r: MovementRaw): AccountMovementRow => ({
  ...r,
  type: r.type as AccountMovementType,
  currency: r.currency as Currency
})

export function getAccountMovement(db: Db, id: string): AccountMovementRow | undefined {
  const r = db.get<MovementRaw>(`${MOVEMENT_SELECT} WHERE m.id = ?`, [id])
  return r ? mapMovement(r) : undefined
}

export function listAccountMovements(
  db: Db,
  accountId: string,
  paging: { page?: number; pageSize?: number },
  all = false
): { rows: AccountMovementRow[]; total: number } {
  const total = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM account_movements WHERE account_id = ?', [accountId])?.n ?? 0
  const { limit, offset } = pageParams(paging, all)
  const rows = db
    .all<MovementRaw>(
      `${MOVEMENT_SELECT} WHERE m.account_id = ?
        ORDER BY m.movement_date DESC, m.created_at DESC, m.movement_no DESC LIMIT ? OFFSET ?`,
      [accountId, limit, offset]
    )
    .map(mapMovement)
  return { rows, total }
}

/** Ekstre için: aralıktaki hareketler eskiden yeniye. */
export function statementMovements(db: Db, accountId: string, from?: string, to?: string): AccountMovementRow[] {
  const where = ['m.account_id = ?']
  const params: (string | number)[] = [accountId]
  addDateRange(where, params, 'm.movement_date', from, to)
  return db
    .all<MovementRaw>(
      `${MOVEMENT_SELECT} WHERE ${where.join(' AND ')} ORDER BY m.movement_date ASC, m.created_at ASC, m.movement_no ASC`,
      params
    )
    .map(mapMovement)
}

export function balanceBefore(db: Db, accountId: string, before: string): number {
  const r = db.get<{ b: number | null }>(
    'SELECT SUM(debit_minor) - SUM(credit_minor) AS b FROM account_movements WHERE account_id = ? AND movement_date < ?',
    [accountId, new Date(before).toISOString()]
  )
  return r?.b ?? 0
}
