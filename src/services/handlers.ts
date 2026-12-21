import { ipcSchemas, type IpcChannel, type IpcInput, type IpcOutputs } from '@shared/contract'
import { AppError, type Result } from '@shared/errors'
import type { AppInfo, ExportResult } from '@shared/types'
import type { AppContext } from './app'
import { buildExportTable, toCsv, toSpreadsheetXml, type ExportTable } from './export'

export interface HandlerHooks {
  appInfo: () => AppInfo
  /** Dosya kaydetme penceresi yalnızca main süreçte bulunur; testlerde taklit edilir. */
  saveFile: (table: ExportTable, format: 'csv' | 'xml', content: string) => Promise<ExportResult>
}

type Handlers = {
  [K in IpcChannel]: (input: IpcInput<K>) => IpcOutputs[K] | Promise<IpcOutputs[K]>
}

export function createHandlers(ctx: AppContext, hooks: HandlerHooks): Handlers {
  const { inventory, accounts, sales, settings } = ctx
  return {
    'app.info': () => hooks.appInfo(),
    'settings.get': () => settings.getSettings(),
    'settings.save': (i) => settings.saveSettings(i),
    'company.get': () => settings.getCompany(),
    'company.save': (i) => settings.saveCompany(i),
    'dashboard.get': () => ctx.dashboard.get(),
    'search.global': ({ q }) => ({
      products: inventory.listProducts({ q, pageSize: 5 }).items,
      accounts: accounts.list({ q, pageSize: 5 }).items
    }),

    'lookups.list': ({ kind, includePassive }) => inventory.listLookups(kind, includePassive ?? true),
    'lookups.save': (i) => inventory.saveLookup(i),
    'warehouses.list': () => inventory.listWarehouses(),
    'warehouses.save': (i) => inventory.saveWarehouse(i),

    'products.list': (q) => inventory.listProducts(q),
    'products.get': ({ id }) => inventory.getProduct(id),
    'products.create': (i) => inventory.createProduct(i),
    'products.update': (i) => inventory.updateProduct(i),
    'products.setActive': ({ id, active }) => inventory.setProductActive(id, active),

    'movements.list': (q) => inventory.listMovements(q),
    'movements.create': (i) => inventory.createMovement(i),
    'movements.cancel': ({ id, description }) => inventory.cancelMovement(id, description),

    'accounts.list': (q) => accounts.list(q),
    'accounts.get': ({ id }) => accounts.get(id),
    'accounts.create': (i) => accounts.create(i),
    'accounts.update': (i) => accounts.update(i),
    'accounts.setActive': ({ id, active }) => accounts.setActive(id, active),
    'accounts.movements': ({ accountId, ...paging }) => accounts.listMovements(accountId, paging),
    'accounts.addMovement': (i) => accounts.addMovement(i),
    'accounts.cancelMovement': ({ id, description }) => accounts.cancelMovement(id, description),
    'accounts.statement': (q) => accounts.statement(q),

    'sales.list': (q) => sales.list(q),
    'sales.get': ({ id }) => sales.get(id),
    'sales.create': (i) => sales.create(i),
    'sales.cancel': ({ id, reason }) => sales.cancel(id, reason),

    'export.save': async (input) => {
      const table = buildExportTable({ inventory, accounts, sales }, input)
      const content = input.format === 'csv' ? toCsv(table) : toSpreadsheetXml(table)
      const result = await hooks.saveFile(table, input.format, content)
      return { ...result, rowCount: table.rows.length }
    }
  }
}

/**
 * Tek giriş noktası: kanalı doğrular, girdiyi Zod şemasıyla denetler, işleyiciyi çalıştırır ve
 * hataları merkezi olarak Result'a çevirir. Beklenmeyen hatalar loglanır; ayrıntı renderer'a sızmaz.
 */
export async function dispatch(
  ctx: AppContext,
  handlers: Handlers,
  channel: string,
  raw: unknown
): Promise<Result<unknown>> {
  if (!Object.prototype.hasOwnProperty.call(ipcSchemas, channel)) {
    ctx.logger.warn(`Bilinmeyen IPC kanalı: ${channel}`)
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Geçersiz istek' } }
  }
  const key = channel as IpcChannel
  const parsed = ipcSchemas[key].safeParse(raw)
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const path = issue.path.join('.') || '_'
      fieldErrors[path] ??= issue.message
    }
    return { ok: false, error: { code: 'VALIDATION', message: 'Girilen bilgiler geçersiz', fieldErrors } }
  }
  try {
    const run = handlers[key] as (input: unknown) => unknown
    return { ok: true, data: await run(parsed.data) }
  } catch (err) {
    if (err instanceof AppError) {
      return { ok: false, error: { code: err.code, message: err.message, fieldErrors: err.fieldErrors } }
    }
    const text = String((err as Error)?.message ?? err)
    ctx.logger.error(`IPC hatası (${channel})`, err)
    if (/UNIQUE constraint/i.test(text)) {
      return { ok: false, error: { code: 'DUPLICATE', message: 'Bu kayıt zaten mevcut' } }
    }
    if (/FOREIGN KEY|constraint/i.test(text)) {
      return { ok: false, error: { code: 'CONFLICT', message: 'İşlem veri bütünlüğü kuralına takıldı' } }
    }
    return { ok: false, error: { code: 'INTERNAL', message: 'Beklenmeyen bir hata oluştu. Ayrıntılar günlük dosyasına yazıldı.' } }
  }
}
