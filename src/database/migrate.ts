import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Db } from './connection'

export interface Migration {
  id: number
  name: string
  sql: string
  checksum: string
}

/** migrations/0001_ad.sql biçimindeki dosyaları sırayla okur. */
export function loadMigrations(dir: string): Migration[] {
  return readdirSync(dir)
    .filter((f) => /^\d{4}_.+\.sql$/.test(f))
    .sort()
    .map((file) => {
      const sql = readFileSync(join(dir, file), 'utf8')
      return {
        id: Number(file.slice(0, 4)),
        name: file.replace(/\.sql$/, ''),
        sql,
        checksum: createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex')
      }
    })
}

/**
 * Bekleyen migration'ları sırayla uygular. Her migration kendi transaction'ında çalışır;
 * hata olursa geri alınır. Tekrar çalıştırmak güvenlidir. Uygulanmış bir migration
 * dosyası sonradan değiştirilmişse işlem durdurulur.
 */
export function migrate(db: Db, migrations: Migration[]): { applied: string[] } {
  db.exec(`CREATE TABLE IF NOT EXISTS migrations (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    checksum TEXT NOT NULL,
    applied_at TEXT NOT NULL
  )`)
  const done = new Map(
    db.all<{ id: number; checksum: string }>('SELECT id, checksum FROM migrations').map((r) => [r.id, r.checksum])
  )
  const applied: string[] = []
  for (const m of migrations) {
    const existing = done.get(m.id)
    if (existing !== undefined) {
      if (existing !== m.checksum) {
        throw new Error(`Migration ${m.name} uygulandıktan sonra değiştirilmiş. Yeni bir migration ekleyin.`)
      }
      continue
    }
    db.transaction(() => {
      db.exec(m.sql)
      db.run('INSERT INTO migrations (id, name, checksum, applied_at) VALUES (?, ?, ?, ?)', [
        m.id,
        m.name,
        m.checksum,
        new Date().toISOString()
      ])
    })
    applied.push(m.name)
  }
  return { applied }
}
