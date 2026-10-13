import { describe, expect, it } from 'vitest'
import { ConflictError, ForbiddenError } from '@/lib/errors'
import { ok, toResult } from '@/lib/result'

describe('errors/result', () => {
  it('convierte AppError en Result con código', () => {
    const r = toResult(new ConflictError('OCCUPANCY_CONFLICT', 'Fecha ocupada'))
    expect(r).toEqual({
      ok: false,
      error: { code: 'OCCUPANCY_CONFLICT', message: 'Fecha ocupada' },
    })
  })
  it('oculta errores desconocidos', () => {
    const r = toResult(new Error('stack interno con secreto'))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toEqual({ code: 'INTERNAL', message: 'Ocurrió un error inesperado' })
  })
  it('ok envuelve datos', () => {
    expect(ok(1)).toEqual({ ok: true, data: 1 })
  })
  it('ForbiddenError tiene status 403', () => {
    expect(new ForbiddenError().status).toBe(403)
  })
})
