import type { ProductRow } from '@shared/types'
import { call } from '@/lib/api'
import { formatQty } from '@/lib/format'
import { EntityPicker } from './EntityPicker'

const searchProducts = (q: string) =>
  call('products.list', { q, status: 'active', pageSize: 8, sortBy: 'name' }).then((r) => r.items)

/** Ürün arama kutusu (kod / ad / barkod). Seçilince onSelect çağrılır. */
export function ProductPicker({ id, value, onSelect, invalid, disabled, showStock }: {
  id?: string; value: ProductRow | null; onSelect: (p: ProductRow) => void; invalid?: boolean; disabled?: boolean; showStock?: boolean
}) {
  return (
    <EntityPicker id={id} value={value} onSelect={onSelect} invalid={invalid} disabled={disabled}
      placeholder="Kod, ad veya barkod ile ara…" search={searchProducts} label={(p) => `${p.code} — ${p.name}`}
      renderItem={(p) => (<>
        <span><span className="font-medium">{p.code}</span> <span className="text-muted">{p.name}</span></span>
        <span className="text-xs whitespace-nowrap text-muted">{showStock ? `${formatQty(p.stockMilli)} ${p.unitName}` : p.unitName}</span>
      </>)} />
  )
}
