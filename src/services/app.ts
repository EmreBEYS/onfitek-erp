import type { Db } from '@database/connection'
import { AccountService } from '@modules/accounts/service'
import { InventoryService } from '@modules/inventory/service'
import { SalesService } from '@modules/sales/service'
import { DashboardService } from './dashboard'
import type { Logger } from './logger'
import { SettingsService } from './settings'

/** Servislerin tek yerde birleştirildiği uygulama bağlamı (bağımlılık enjeksiyonu). */
export interface AppContext {
  db: Db
  logger: Logger
  inventory: InventoryService
  accounts: AccountService
  sales: SalesService
  settings: SettingsService
  dashboard: DashboardService
}

export function createContext(db: Db, logger: Logger): AppContext {
  const inventory = new InventoryService(db)
  const accounts = new AccountService(db)
  return {
    db,
    logger,
    inventory,
    accounts,
    sales: new SalesService(db, inventory, accounts),
    settings: new SettingsService(db),
    dashboard: new DashboardService(db, inventory)
  }
}
