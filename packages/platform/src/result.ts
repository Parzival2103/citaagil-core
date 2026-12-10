import { isAppError } from './errors'

export type ResultError = { code: string; message: string; field?: string }
export type Result<T> = { ok: true; data: T } | { ok: false; error: ResultError }

export const ok = <T>(data: T): Result<T> => ({ ok: true, data })
export const fail = (error: ResultError): Result<never> => ({ ok: false, error })

export function toResult(e: unknown): Result<never> {
  if (isAppError(e)) {
    return fail(
      e.field
        ? { code: e.code, message: e.message, field: e.field }
        : { code: e.code, message: e.message },
    )
  }
  return fail({ code: 'INTERNAL', message: 'Ocurrió un error inesperado' })
}
