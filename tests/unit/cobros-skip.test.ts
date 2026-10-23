import { describe, expect, it } from 'vitest'
import {
  currentItem,
  parseSkipped,
  restartHref,
  skipHref,
} from '@/app/(app)/cobros/skip'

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
    expect(skipHref({ skipped: [], currentId: 'a', venue: 'todos' })).toBe('/cobros?omitidos=a')
    expect(skipHref({ skipped: ['a'], currentId: 'b', venue: 'v1' })).toBe(
      '/cobros?omitidos=a%2Cb&salon=v1',
    )
    expect(restartHref('todos')).toBe('/cobros')
    expect(restartHref('v1')).toBe('/cobros?salon=v1')
  })
})
