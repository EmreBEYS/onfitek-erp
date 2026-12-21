import type { AccountRow } from '@shared/types'
import { call } from '@/lib/api'
import { balanceLabel, formatMoney } from '@/lib/format'
import { EntityPicker } from './EntityPicker'

/** Cari arama kutusu. `kind` verilirse yalnızca o türdeki (ve "ikisi") aktif cariler listelenir. */
export function AccountPicker({ id, value, onSelect, kind = 'all', invalid, disabled }: {
  id?: string; value: AccountRow | null; onSelect: (a: AccountRow) => void; kind?: 'all' | 'customer' | 'supplier'
  invalid?: boolean; disabled?: boolean
}) {
  return (
    <EntityPicker id={id} value={value} onSelect={onSelect} invalid={invalid} disabled={disabled}
      placeholder="Cari kodu, unvan, vergi no ile ara…"
      search={(q) => call('accounts.list', { q, kind, status: 'active', pageSize: 8, sortBy: 'title' }).then((r) => r.items)}
      label={(a) => `${a.code} — ${a.title}`}
      renderItem={(a) => (<>
        <span><span className="font-medium">{a.code}</span> <span className="text-muted">{a.title}</span></span>
        <span className="text-xs whitespace-nowrap text-muted">{formatMoney(Math.abs(a.balanceMinor), a.currency)} {a.balanceMinor ? balanceLabel(a.balanceMinor) : ''}</span>
      </>)} />
  )
}
