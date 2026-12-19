import { Download } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ExportInput } from '@shared/schemas'
import { call, errorMessage } from '@/lib/api'
import { toast } from '@/store/ui'
import { Button } from './ui'

/** Excel (XML tablosu) ve CSV dışa aktarma menüsü; dosya konumu sistem penceresiyle seçilir. */
export function ExportMenu({ build, disabled }: { build: (format: 'csv' | 'xml') => ExportInput; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [open])

  async function run(format: 'csv' | 'xml') {
    setOpen(false)
    setBusy(true)
    try {
      const res = await call('export.save', build(format))
      if (res.saved) toast.success(`${res.rowCount ?? 0} kayıt dışa aktarıldı: ${res.path}`)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative" ref={ref}>
      <Button onClick={() => setOpen((o) => !o)} disabled={disabled} loading={busy} aria-haspopup="menu" aria-expanded={open}>
        <Download size={14} /> Dışa aktar
      </Button>
      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-1 w-48 rounded-md border border-line bg-surface py-1 shadow-lg">
          <button role="menuitem" type="button" className="block w-full px-3 py-1.5 text-left text-[13px] hover:bg-surface2" onClick={() => void run('xml')}>Excel (XML tablosu)</button>
          <button role="menuitem" type="button" className="block w-full px-3 py-1.5 text-left text-[13px] hover:bg-surface2" onClick={() => void run('csv')}>CSV (Excel uyumlu)</button>
        </div>
      )}
    </div>
  )
}
