import type { Api, IpcChannel, IpcInput, IpcOutputs } from '@shared/contract'
import type { ErrorInfo } from '@shared/errors'

export class ApiError extends Error {
  constructor(readonly info: ErrorInfo) {
    super(info.message)
    this.name = 'ApiError'
  }
  get fieldErrors(): Record<string, string> {
    return this.info.fieldErrors ?? {}
  }
}

/** window.api çağrısını açar: başarıda veriyi döndürür, hatada ApiError fırlatır. */
export async function call<K extends IpcChannel>(channel: K, input?: IpcInput<K>): Promise<IpcOutputs[K]> {
  const fn = window.api[channel] as unknown as (i?: unknown) => ReturnType<Api[K]>
  const res = await fn(input)
  if (!res.ok) throw new ApiError(res.error)
  return res.data as IpcOutputs[K]
}

export const errorMessage = (e: unknown): string => (e instanceof Error ? e.message : 'Beklenmeyen bir hata oluştu')
