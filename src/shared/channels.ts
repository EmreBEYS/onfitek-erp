/**
 * IPC kanal adları. Preload bu dosyayı kullanır (Zod'a bağımlı olmaması için ayrı tutulur:
 * sandbox'lı preload yalnızca paketlenmiş koddan çalışır). contract.ts içindeki şemalarla
 * birebir aynı olduğu tests/ipc.test.ts ile doğrulanır.
 */
export const ipcChannelNames = [
  'app.info', 'settings.get', 'settings.save', 'company.get', 'company.save', 'dashboard.get', 'search.global',
  'lookups.list', 'lookups.save', 'warehouses.list', 'warehouses.save',
  'products.list', 'products.get', 'products.create', 'products.update', 'products.setActive',
  'movements.list', 'movements.create', 'movements.cancel',
  'accounts.list', 'accounts.get', 'accounts.create', 'accounts.update', 'accounts.setActive',
  'accounts.movements', 'accounts.addMovement', 'accounts.cancelMovement', 'accounts.statement',
  'sales.list', 'sales.get', 'sales.create', 'sales.cancel',
  'export.save'
] as const
