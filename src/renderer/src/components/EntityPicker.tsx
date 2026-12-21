import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useDebounced } from '@/lib/useAsync'
import { Input } from './ui'

/**
 * Arama kutulu kayıt seçici (ürün, cari …). Yazdıkça `search` ile sunucudan sonuç getirir;
 * seçilince `onSelect` çağrılır ve kutuda `label(seçilen)` gösterilir.
 */
export function EntityPicker<T extends { id: string }>({
  id, value, onSelect, search, label, renderItem, placeholder, invalid, disabled
}: {
  id?: string
  value: T | null
  onSelect: (item: T) => void
  search: (q: string) => Promise<T[]>
  label: (item: T) => string
  renderItem: (item: T) => ReactNode
  placeholder?: string
  invalid?: boolean
  disabled?: boolean
}) {
  const [text, setText] = useState(value ? label(value) : '')
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<T[]>([])
  const q = useDebounced(text, 200)
  const ref = useRef<HTMLDivElement>(null)
  const searchRef = useRef(search)
  searchRef.current = search

  // Dışarıdan değer değişirse (ör. form sıfırlandı) kutudaki metni eşitle.
  useEffect(() => {
    setText(value ? label(value) : '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value?.id])

  useEffect(() => {
    if (!open) return
    let live = true
    // Seçili kaydın etiketi kutudayken tüm sonuçları göster.
    const term = value && q === label(value) ? '' : q
    searchRef.current(term)
      .then((r) => live && setItems(r))
      .catch(() => live && setItems([]))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, open])

  useEffect(() => {
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [])

  return (
    <div className="relative" ref={ref}>
      <Input id={id} value={text} disabled={disabled} aria-invalid={invalid} autoComplete="off" placeholder={placeholder}
        role="combobox" aria-expanded={open} onFocus={() => setOpen(true)}
        onChange={(e) => { setText(e.target.value); setOpen(true) }} />
      {open && (
        <ul className="absolute z-40 mt-1 max-h-56 w-full min-w-64 overflow-auto rounded-md border border-line bg-surface py-1 shadow-lg" role="listbox">
          {items.length === 0 && <li className="px-3 py-2 text-xs text-muted">Sonuç bulunamadı</li>}
          {items.map((item) => (
            <li key={item.id} role="option" aria-selected={value?.id === item.id}>
              <button type="button" className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-surface2"
                onClick={() => { onSelect(item); setText(label(item)); setOpen(false) }}>
                {renderItem(item)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
