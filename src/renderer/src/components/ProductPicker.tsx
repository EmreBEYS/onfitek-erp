import { useEffect, useRef, useState } from 'react'
import type { ProductRow } from '@shared/types'
import { call } from '@/lib/api'
import { useDebounced } from '@/lib/useAsync'
import { Input } from './ui'

/** Ürün arama kutusu (kod / ad / barkod). Seçilince onSelect çağrılır. */
export function ProductPicker({ id, value, onSelect, invalid, disabled }: {
  id?: string; value: ProductRow | null; onSelect: (p: ProductRow) => void; invalid?: boolean; disabled?: boolean
}) {
  const [text, setText] = useState(value ? `${value.code} — ${value.name}` : '')
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<ProductRow[]>([])
  const q = useDebounced(text, 200)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    let live = true
    call('products.list', { q: q.includes(' — ') ? '' : q, status: 'active', pageSize: 8, sortBy: 'name' })
      .then((r) => live && setItems(r.items))
      .catch(() => live && setItems([]))
    return () => {
      live = false
    }
  }, [q, open])

  useEffect(() => {
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [])

  return (
    <div className="relative" ref={ref}>
      <Input id={id} value={text} disabled={disabled} aria-invalid={invalid} autoComplete="off" placeholder="Kod, ad veya barkod ile ara…"
        onFocus={() => setOpen(true)} onChange={(e) => { setText(e.target.value); setOpen(true) }} />
      {open && (
        <ul className="absolute z-40 mt-1 max-h-56 w-full overflow-auto rounded-md border border-line bg-surface py-1 shadow-lg" role="listbox">
          {items.length === 0 && <li className="px-3 py-2 text-xs text-muted">Sonuç bulunamadı</li>}
          {items.map((p) => (
            <li key={p.id} role="option" aria-selected={value?.id === p.id}>
              <button type="button" className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-surface2"
                onClick={() => { onSelect(p); setText(`${p.code} — ${p.name}`); setOpen(false) }}>
                <span><span className="font-medium">{p.code}</span> <span className="text-muted">{p.name}</span></span>
                <span className="text-xs text-muted">{p.unitName}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
