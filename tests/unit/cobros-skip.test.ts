import { describe, expect, it } from 'vitest'
import {
  currentItem,
  parseSkipped,
  queueHref,
  restartHref,
  skipHref,
  skippedCount,
} from '@/app/(app)/cobros/skip'
import { isAlreadyReviewed } from '@/app/(app)/cobros/review-errors'

describe('Saltar en la cola (decisión 9 de V6a: no deja rastro, vive en la URL)', () => {
  const queue = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]

  it('parseSkipped lee ids separados por coma y descarta vacíos', () => {
    expect(parseSkipped(undefined)).toEqual([])
    expect(parseSkipped('')).toEqual([])
    expect(parseSkipped('a,,b')).toEqual(['a', 'b'])
  })

  it('el actual es el primero que no se saltó; sin ninguno, undefined', () => {
    expect(currentItem(queue, [])).toEqual({ id: 'a' })
    expect(currentItem(queue, ['a'])).toEqual({ id: 'b' })
    expect(currentItem(queue, ['a', 'b', 'x'])).toEqual({ id: 'c' })
    expect(currentItem(queue, ['a', 'b', 'c'])).toBeUndefined()
    expect(currentItem([], [])).toBeUndefined()
  })

  it('el enlace de saltar agrega el actual y conserva el salón', () => {
    expect(skipHref({ skipped: [], currentId: 'a', venue: 'todos' })).toBe(
      '/cobros?omitidos=a&tab=revisar',
    )
    expect(skipHref({ skipped: ['a'], currentId: 'b', venue: 'v1' })).toBe(
      '/cobros?omitidos=a%2Cb&salon=v1&tab=revisar',
    )
    expect(restartHref('todos')).toBe('/cobros')
    expect(restartHref('v1')).toBe('/cobros?salon=v1')
  })

  it('los saltados que ya no están en la cola (otro los revisó) no cuentan', () => {
    expect(skippedCount(queue, [])).toBe(0)
    expect(skippedCount(queue, ['a', 'c'])).toBe(2)
    expect(skippedCount(queue, ['x', 'y'])).toBe(0)
    expect(skippedCount([], ['a'])).toBe(0)
  })

  it('el enlace a la cola conserva el salón (lo usa Inicio) y no pone nada con «todos»', () => {
    expect(queueHref('todos')).toBe('/cobros')
    expect(queueHref('v1')).toBe('/cobros?salon=v1')
  })
})

describe('error «ya fue revisado» (defecto de la cola al revisar a la vez)', () => {
  it('solo el código de abono ya revisado pide refrescar la cola', () => {
    expect(
      isAlreadyReviewed({ code: 'PAYMENT_ALREADY_REVIEWED', message: 'Ya fue revisado por Ana' }),
    ).toBe(true)
    expect(isAlreadyReviewed({ code: 'VALIDATION', message: 'x' })).toBe(false)
    expect(isAlreadyReviewed({ code: 'FORBIDDEN', message: 'x' })).toBe(false)
  })
})
