import { contextBridge, ipcRenderer } from 'electron'
import { ipcChannelNames } from '@shared/channels'
import type { Api } from '@shared/contract'

/**
 * Renderer'a yalnızca sözleşmedeki kanallar için tip güvenli fonksiyonlar açılır.
 * Ham ipcRenderer, Node API'leri ve dosya sistemi renderer'a verilmez.
 */
const api = Object.fromEntries(
  ipcChannelNames.map((channel) => [channel, (input?: unknown) => ipcRenderer.invoke('api', channel, input)])
) as unknown as Api

contextBridge.exposeInMainWorld('api', api)
