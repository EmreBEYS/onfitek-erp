import { useEffect, useState } from 'react'
import { parseMoney, parseQty, toInputDecimal } from '@shared/money'
import { fromLocalInput, toLocalInput } from '@/lib/format'
import { Input } from './ui'

/**
 * Türkçe ondalık girişi ("1.234,56") kabul eden alan. Form değeri tam sayıdır (kuruş / binde bir).
 * Geçersiz metinde NaN yazar; şema "Geçerli bir tutar girin" hatası verir.
 */
export function ScaledInput({ id, value, onChange, decimals, emptyValue = 0, invalid, disabled, placeholder, align = 'right' }: {
  id?: string
  value: number | undefined
  onChange: (v: number | undefined) => void
  decimals: 2 | 3
  /** Alan boş bırakılınca form değeri */
  emptyValue?: number | undefined
  invalid?: boolean
  disabled?: boolean
  placeholder?: string
  align?: 'left' | 'right'
}) {
  const parse = decimals === 2 ? parseMoney : parseQty
  const show = (v: number | undefined) => (v === undefined || Number.isNaN(v) ? '' : toInputDecimal(v, decimals))
  const [text, setText] = useState(show(value))

  useEffect(() => {
    if (value === undefined && text === '') return
    if (value !== undefined && Number.isNaN(value)) return
    const current = text.trim() === '' ? emptyValue : parse(text)
    if (current !== value) setText(show(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  return (
    <Input
      id={id}
      inputMode="decimal"
      aria-invalid={invalid}
      disabled={disabled}
      placeholder={placeholder}
      className={align === 'right' ? 'num text-right' : 'num'}
      value={text}
      onChange={(e) => {
        const t = e.target.value
        setText(t)
        if (t.trim() === '') return onChange(emptyValue)
        const parsed = parse(t)
        onChange(parsed === null ? Number.NaN : parsed)
      }}
      onBlur={() => {
        const parsed = text.trim() === '' ? null : parse(text)
        if (parsed !== null) setText(show(parsed))
      }}
    />
  )
}

/** ISO anlık değerini yerel tarih-saat alanıyla düzenler. */
export function DateTimeInput({ id, value, onChange, invalid }: {
  id?: string; value: string; onChange: (iso: string) => void; invalid?: boolean
}) {
  return (
    <Input id={id} type="datetime-local" aria-invalid={invalid} value={value ? toLocalInput(value) : ''} onChange={(e) => onChange(fromLocalInput(e.target.value))} />
  )
}

/** Yalnızca tarih (isteğe bağlı): değer ISO ya da boş metin. */
export function DateInput({ id, value, onChange, invalid }: {
  id?: string; value: string; onChange: (iso: string) => void; invalid?: boolean
}) {
  return (
    <Input id={id} type="date" aria-invalid={invalid} value={value ? toLocalInput(value).slice(0, 10) : ''}
      onChange={(e) => onChange(e.target.value ? new Date(`${e.target.value}T12:00:00`).toISOString() : '')} />
  )
}
