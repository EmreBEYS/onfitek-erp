import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'

export type SqlValue = string | number | bigint | null
export type SqlParams = ReadonlyArray<SqlValue | undefined>

function clean(params: SqlParams): SqlValue[] {
  return params.map((p) => (p === undefined ? null : p))
}

/**
 * node:sqlite üzerine ince bir sarmalayıcı. Tüm sorgular parametreli çalışır
 * (değerler asla SQL metnine eklenmez). İç içe transaction'lar savepoint ile yönetilir.
 *
 * Neden node:sqlite? Electron'un kendi Node çalışma zamanıyla gelir; yerel (native)
 * derleme gerektirmediği için Windows ve macOS paketlemesi sade kalır.
 */
export class Db {
  private depth = 0

  private constructor(readonly raw: DatabaseSync) {}

  static open(path: string): Db {
    const raw = new DatabaseSync(path)
    const db = new Db(raw)
    raw.exec('PRAGMA foreign_keys = ON')
    if (path !== ':memory:') raw.exec('PRAGMA journal_mode = WAL')
    raw.exec('PRAGMA busy_timeout = 5000')
    return db
  }

  all<T>(sql: string, params: SqlParams = []): T[] {
    return this.raw.prepare(sql).all(...clean(params)) as T[]
  }

  get<T>(sql: string, params: SqlParams = []): T | undefined {
    return this.raw.prepare(sql).get(...clean(params)) as T | undefined
  }

  run(sql: string, params: SqlParams = []): { changes: number } {
    const r = this.raw.prepare(sql).run(...clean(params))
    return { changes: Number(r.changes) }
  }

  exec(sql: string): void {
    this.raw.exec(sql)
  }

  /** Hata olursa tüm değişiklikler geri alınır. İç içe çağrılabilir. */
  transaction<T>(fn: () => T): T {
    const name = `sp_${this.depth}`
    if (this.depth === 0) this.raw.exec('BEGIN IMMEDIATE')
    else this.raw.exec(`SAVEPOINT ${name}`)
    this.depth++
    try {
      const result = fn()
      this.depth--
      if (this.depth === 0) this.raw.exec('COMMIT')
      else this.raw.exec(`RELEASE ${name}`)
      return result
    } catch (err) {
      this.depth--
      if (this.depth === 0) this.raw.exec('ROLLBACK')
      else {
        this.raw.exec(`ROLLBACK TO ${name}`)
        this.raw.exec(`RELEASE ${name}`)
      }
      throw err
    }
  }

  close(): void {
    this.raw.close()
  }
}

export const newId = (): string => randomUUID()
export const nowIso = (): string => new Date().toISOString()

/** "SH" + 6 haneli sayaç → SH-000001. Transaction içinde çağrılmalıdır. */
export function nextNumber(db: Db, sequence: string, prefix: string): string {
  db.run(
    'INSERT INTO sequences (name, value) VALUES (?, 1) ON CONFLICT(name) DO UPDATE SET value = value + 1',
    [sequence]
  )
  const row = db.get<{ value: number }>('SELECT value FROM sequences WHERE name = ?', [sequence])
  return `${prefix}-${String(row?.value ?? 1).padStart(6, '0')}`
}

export function audit(
  db: Db,
  entity: string,
  entityId: string | null,
  action: string,
  details?: unknown
): void {
  db.run(
    'INSERT INTO audit_logs (id, entity, entity_id, action, details, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [newId(), entity, entityId, action, details === undefined ? null : JSON.stringify(details), nowIso()]
  )
}
