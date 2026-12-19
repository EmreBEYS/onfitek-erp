/// <reference types="vite/client" />
import type { Api } from '@shared/contract'

declare global {
  interface Window {
    /** preload tarafından contextBridge ile sunulan tip güvenli API */
    api: Api
  }
}
