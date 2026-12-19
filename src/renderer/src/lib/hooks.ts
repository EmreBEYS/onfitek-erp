import { useEffect, useRef } from 'react'

/** Ctrl+N kısayolu (AppLayout 'app:new' olayı yayar). */
export function useNewShortcut(cb: () => void): void {
  const ref = useRef(cb)
  ref.current = cb
  useEffect(() => {
    const h = () => ref.current()
    window.addEventListener('app:new', h)
    return () => window.removeEventListener('app:new', h)
  }, [])
}
