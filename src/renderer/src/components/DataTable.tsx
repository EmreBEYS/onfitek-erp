import { flexRender, getCoreRowModel, useReactTable, type ColumnDef, type RowData } from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    /** Sunucu tarafı sıralama anahtarı; yoksa sütun sıralanamaz. */
    sortKey?: string
    align?: 'right' | 'center'
    className?: string
  }
}

export interface SortState {
  by?: string
  dir?: 'asc' | 'desc'
}

/** TanStack Table ile sütun/satır modeli; sıralama ve sayfalama sunucuda (IPC → SQLite) yapılır. */
export function DataTable<T>({ data, columns, sort, onSort, onRowClick, rowClass, empty, loading }: {
  data: T[]
  columns: ColumnDef<T, any>[] // eslint-disable-line @typescript-eslint/no-explicit-any
  sort?: SortState
  onSort?: (key: string) => void
  onRowClick?: (row: T) => void
  rowClass?: (row: T) => string | undefined
  empty?: ReactNode
  loading?: boolean
}) {
  const table = useReactTable({ data, columns, getCoreRowModel: getCoreRowModel(), manualSorting: true, manualPagination: true })
  const rows = table.getRowModel().rows
  return (
    <div className={cn('overflow-x-auto', loading && 'opacity-60 transition-opacity')}>
      <table className="w-full border-collapse text-[13px]">
        <thead>
          {table.getHeaderGroups().map((hg) => (
            <tr key={hg.id} className="border-b border-line bg-surface2">
              {hg.headers.map((h) => {
                const meta = h.column.columnDef.meta
                const key = meta?.sortKey
                const active = key && sort?.by === key
                return (
                  <th
                    key={h.id}
                    scope="col"
                    aria-sort={active ? (sort?.dir === 'desc' ? 'descending' : 'ascending') : undefined}
                    className={cn('h-8 px-3 text-left text-xs font-semibold whitespace-nowrap text-muted', meta?.align === 'right' && 'text-right', meta?.align === 'center' && 'text-center', meta?.className)}
                  >
                    {key && onSort ? (
                      <button type="button" onClick={() => onSort(key)} className={cn('inline-flex items-center gap-1 hover:text-fg', active && 'text-fg')}>
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        {active ? (sort?.dir === 'desc' ? <ArrowDown size={12} /> : <ArrowUp size={12} />) : <ChevronsUpDown size={12} className="opacity-40" />}
                      </button>
                    ) : (
                      flexRender(h.column.columnDef.header, h.getContext())
                    )}
                  </th>
                )
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.id}
              onClick={onRowClick ? () => onRowClick(r.original) : undefined}
              className={cn('border-b border-line/70 last:border-0 hover:bg-primarysoft/60', onRowClick && 'cursor-pointer', rowClass?.(r.original))}
            >
              {r.getVisibleCells().map((c) => {
                const meta = c.column.columnDef.meta
                return (
                  <td key={c.id} className={cn('h-9 px-3 align-middle whitespace-nowrap', meta?.align === 'right' && 'num text-right', meta?.align === 'center' && 'text-center', meta?.className)}>
                    {flexRender(c.column.columnDef.cell, c.getContext())}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && !loading && empty}
    </div>
  )
}
