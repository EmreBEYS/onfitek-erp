import type { Db } from '@database/connection'
import type { Currency } from '@shared/money'
import type { DashboardData } from '@shared/types'
import type { InventoryService } from '@modules/inventory/service'

const FLOW_DAYS = 14

function localDay(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Gösterge paneli: tüm değerler veritabanı kayıtlarından hesaplanır. */
export class DashboardService {
  constructor(
    private readonly db: Db,
    private readonly inventory: InventoryService
  ) {}

  get(): DashboardData {
    const { db } = this
    const count = (sql: string) => db.get<{ n: number }>(sql)?.n ?? 0
    const productCount = count('SELECT COUNT(*) AS n FROM products WHERE active = 1')
    const customerCount = count(`SELECT COUNT(*) AS n FROM accounts WHERE active = 1 AND kind IN ('customer','both')`)
    const supplierCount = count(`SELECT COUNT(*) AS n FROM accounts WHERE active = 1 AND kind IN ('supplier','both')`)
    const critical = this.inventory.listProducts({ criticalOnly: true, sortBy: 'stock', sortDir: 'asc', pageSize: 8 })
    const stockCostMinor =
      db.get<{ v: number | null }>(
        `SELECT SUM(val) AS v FROM (SELECT SUM(delta_value_minor) AS val, SUM(delta_milli) AS qty
                                      FROM v_stock_effects GROUP BY product_id) WHERE qty > 0`
      )?.v ?? 0
    const currency = (db.get<{ currency: string }>('SELECT currency FROM companies LIMIT 1')?.currency ?? 'TRY') as Currency

    // Son FLOW_DAYS günün etkin (iptal edilmemiş, iptal olmayan) giriş/çıkışları; tutar = maliyet.
    const since = new Date()
    since.setHours(0, 0, 0, 0)
    since.setDate(since.getDate() - (FLOW_DAYS - 1))
    const moves = db.all<{ date: string; type: string; total: number }>(
      `SELECT m.movement_date AS date, m.type AS type, m.total_cost_minor AS total
         FROM stock_movements m
        WHERE m.movement_date >= ? AND m.type <> 'transfer' AND m.reversal_of IS NULL
          AND NOT EXISTS (SELECT 1 FROM stock_movements r WHERE r.reversal_of = m.id)`,
      [since.toISOString()]
    )
    const flow = new Map<string, { day: string; inMinor: number; outMinor: number }>()
    for (let i = 0; i < FLOW_DAYS; i++) {
      const d = new Date(since)
      d.setDate(since.getDate() + i)
      const key = localDay(d.toISOString())
      flow.set(key, { day: key, inMinor: 0, outMinor: 0 })
    }
    for (const m of moves) {
      const bucket = flow.get(localDay(m.date))
      if (!bucket) continue
      if (m.type === 'out' || m.type === 'count_out') bucket.outMinor += m.total
      else bucket.inMinor += m.total
    }

    return {
      productCount,
      customerCount,
      supplierCount,
      criticalCount: critical.total,
      stockCostMinor,
      currency,
      recentMovements: this.inventory.listMovements({ pageSize: 8 }).items,
      criticalProducts: critical.items,
      flow: [...flow.values()]
    }
  }
}
