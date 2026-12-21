import type { z } from 'zod'
import { ipcChannelNames } from './channels'
import {
  AccountListSchema,
  AccountMovementCreateSchema,
  AccountMovementListSchema,
  AccountSchema,
  AccountStatementSchema,
  AccountUpdateSchema,
  AppSettingsSchema,
  CompanySchema,
  EmptySchema,
  ExportSchema,
  GlobalSearchSchema,
  IdSchema,
  LookupListSchema,
  LookupSaveSchema,
  MovementCancelSchema,
  MovementCreateSchema,
  MovementListSchema,
  ProductListSchema,
  ProductSchema,
  ProductUpdateSchema,
  SalesCancelSchema,
  SalesCreateSchema,
  SalesListSchema,
  WarehouseSaveSchema
} from './schemas'
import type { Result } from './errors'
import type {
  AccountMovementResult,
  AccountMovementRow,
  AccountRow,
  AccountStatement,
  AppInfo,
  Company,
  DashboardData,
  ExportResult,
  GlobalSearchResult,
  LookupItem,
  MovementResult,
  MovementRow,
  Page,
  ProductDetail,
  ProductRow,
  SalesDocument,
  SalesDocumentRow,
  SalesResult,
  Warehouse
} from './types'
import type { AppSettings } from './schemas'

/**
 * IPC sözleşmesi: kanal adı → giriş şeması. Main tarafı her çağrıyı bu şemalarla doğrular.
 * Preload yalnızca bu kanallara karşılık gelen fonksiyonları renderer'a açar.
 */
export const ipcSchemas = {
  'app.info': EmptySchema,
  'settings.get': EmptySchema,
  'settings.save': AppSettingsSchema,
  'company.get': EmptySchema,
  'company.save': CompanySchema,
  'dashboard.get': EmptySchema,
  'search.global': GlobalSearchSchema,

  'lookups.list': LookupListSchema,
  'lookups.save': LookupSaveSchema,
  'warehouses.list': EmptySchema,
  'warehouses.save': WarehouseSaveSchema,

  'products.list': ProductListSchema,
  'products.get': IdSchema,
  'products.create': ProductSchema,
  'products.update': ProductUpdateSchema,
  'products.setActive': IdSchema.extend({ active: ProductSchema.shape.active }),

  'movements.list': MovementListSchema,
  'movements.create': MovementCreateSchema,
  'movements.cancel': MovementCancelSchema,

  'accounts.list': AccountListSchema,
  'accounts.get': IdSchema,
  'accounts.create': AccountSchema,
  'accounts.update': AccountUpdateSchema,
  'accounts.setActive': IdSchema.extend({ active: AccountSchema.shape.active }),
  'accounts.movements': AccountMovementListSchema,
  'accounts.addMovement': AccountMovementCreateSchema,
  'accounts.cancelMovement': MovementCancelSchema,
  'accounts.statement': AccountStatementSchema,

  'sales.list': SalesListSchema,
  'sales.get': IdSchema,
  'sales.create': SalesCreateSchema,
  'sales.cancel': SalesCancelSchema,

  'export.save': ExportSchema
} as const

export type IpcChannel = keyof typeof ipcSchemas
export const ipcChannels: readonly IpcChannel[] = ipcChannelNames

type In<K extends IpcChannel> = z.infer<(typeof ipcSchemas)[K]>

export interface IpcOutputs {
  'app.info': AppInfo
  'settings.get': AppSettings
  'settings.save': AppSettings
  'company.get': Company
  'company.save': Company
  'dashboard.get': DashboardData
  'search.global': GlobalSearchResult
  'lookups.list': LookupItem[]
  'lookups.save': LookupItem
  'warehouses.list': Warehouse[]
  'warehouses.save': Warehouse
  'products.list': Page<ProductRow>
  'products.get': ProductDetail
  'products.create': ProductRow
  'products.update': ProductRow
  'products.setActive': ProductRow
  'movements.list': Page<MovementRow>
  'movements.create': MovementResult
  'movements.cancel': MovementRow
  'accounts.list': Page<AccountRow>
  'accounts.get': AccountRow
  'accounts.create': AccountRow
  'accounts.update': AccountRow
  'accounts.setActive': AccountRow
  'accounts.movements': Page<AccountMovementRow>
  'accounts.addMovement': AccountMovementResult
  'accounts.cancelMovement': AccountMovementRow
  'accounts.statement': AccountStatement
  'sales.list': Page<SalesDocumentRow>
  'sales.get': SalesDocument
  'sales.create': SalesResult
  'sales.cancel': SalesDocument
  'export.save': ExportResult
}

/** Renderer'ın window.api üzerinden gördüğü, tip güvenli API. */
export type Api = {
  [K in IpcChannel]: (
    ...args: undefined extends In<K> ? [input?: In<K>] : [input: In<K>]
  ) => Promise<Result<IpcOutputs[K]>>
}

export type IpcInput<K extends IpcChannel> = In<K>
