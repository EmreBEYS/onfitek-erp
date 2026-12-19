export type ErrorCode =
  | 'VALIDATION'
  | 'DUPLICATE'
  | 'NOT_FOUND'
  | 'INSUFFICIENT_STOCK'
  | 'CONFLICT'
  | 'FORBIDDEN'
  | 'INTERNAL'

/** Kullanıcıya gösterilebilecek, beklenen iş kuralı hatası. */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly fieldErrors?: Record<string, string>
  ) {
    super(message)
    this.name = 'AppError'
  }
}

export interface ErrorInfo {
  code: ErrorCode
  message: string
  fieldErrors?: Record<string, string>
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: ErrorInfo }
