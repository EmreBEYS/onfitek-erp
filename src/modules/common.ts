import type { Db } from '@database/connection'
import { AppError } from '@shared/errors'
import { escapeLike, foldTr } from '@shared/text'
import type { Page } from '@shared/types'

/** Hareketi üreten belge. Belgeye bağlı hareket tek başına iptal edilemez; belge iptal edilir. */
export interface SourceRef {
  type: 'sales'
  id: string
}

export const SOURCE_LABEL: Record<string, string> = { sales: 'satış fişine' }

export interface PageQuery {
  page?: number
  pageSize?: number
}

export function pageParams(q: PageQuery, all = false) {
  const page = q.page ?? 1
  const pageSize = all ? Number.MAX_SAFE_INTEGER : (q.pageSize ?? 25)
  return { page, pageSize, limit: all ? -1 : pageSize, offset: all ? 0 : (page - 1) * pageSize }
}

export function toPage<T>(items: T[], total: number, q: PageQuery, all = false): Page<T> {
  const { page, pageSize } = pageParams(q, all)
  return { items, total, page: all ? 1 : page, pageSize: all ? items.length : pageSize }
}

/** Aranan metin için katlanmış LIKE kalıbı ('%kablo%'). */
export function likePattern(q: string): string {
  return `%${escapeLike(foldTr(q))}%`
}

export const bool = (v: number | boolean): boolean => v === 1 || v === true

export function ensureExists<T>(row: T | undefined, what: string): T {
  if (!row) throw new AppError('NOT_FOUND', `${what} bulunamadı`)
  return row
}

export function getSetting(db: Db, key: string, fallback = ''): string {
  return db.get<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key])?.value ?? fallback
}

export function setSetting(db: Db, key: string, value: string): void {
  db.run(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [key, value, new Date().toISOString()]
  )
}

/** Tarih aralığı filtresi için (ISO anlık değerler) koşul ekler. */
export function addDateRange(where: string[], params: (string | number)[], column: string, from?: string, to?: string) {
  if (from) {
    where.push(`${column} >= ?`)
    params.push(new Date(from).toISOString())
  }
  if (to) {
    where.push(`${column} <= ?`)
    params.push(new Date(to).toISOString())
  }
}
