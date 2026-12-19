import { create } from 'zustand'

export type Theme = 'light' | 'dark' | 'system'
export type ToastKind = 'success' | 'error' | 'warning' | 'info'
export interface Toast {
  id: number
  kind: ToastKind
  message: string
}

interface UiState {
  sidebarCollapsed: boolean
  theme: Theme
  toasts: Toast[]
  toggleSidebar: () => void
  setTheme: (t: Theme) => void
  push: (kind: ToastKind, message: string) => void
  dismiss: (id: number) => void
}

const storedTheme = (): Theme => {
  const v = localStorage.getItem('onfitek.theme')
  return v === 'light' || v === 'dark' ? v : 'system'
}

let nextId = 1
export const useUi = create<UiState>((set, get) => ({
  sidebarCollapsed: localStorage.getItem('onfitek.sidebar') === '1',
  theme: storedTheme(),
  toasts: [],
  toggleSidebar: () => {
    const next = !get().sidebarCollapsed
    localStorage.setItem('onfitek.sidebar', next ? '1' : '0')
    set({ sidebarCollapsed: next })
  },
  setTheme: (theme) => {
    localStorage.setItem('onfitek.theme', theme)
    set({ theme })
  },
  push: (kind, message) => {
    const id = nextId++
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, message }] }))
    setTimeout(() => get().dismiss(id), kind === 'error' ? 7000 : 4000)
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
}))

export const toast = {
  success: (m: string) => useUi.getState().push('success', m),
  error: (m: string) => useUi.getState().push('error', m),
  warning: (m: string) => useUi.getState().push('warning', m),
  info: (m: string) => useUi.getState().push('info', m)
}
