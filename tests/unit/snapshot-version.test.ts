import { describe, expect, it } from 'vitest'
import { snapshotVersionOf } from '@/usecases/document-snapshot'

describe('snapshotVersionOf', () => {
  it('cada layout publicado tiene su foto; uno desconocido no se emite con la foto equivocada', () => {
    expect(snapshotVersionOf(1)).toBe(1)
    expect(snapshotVersionOf(2)).toBe(2)
    expect(() => snapshotVersionOf(3)).toThrow('Sin versión de foto para el layout v3')
    expect(() => snapshotVersionOf(0)).toThrow('Sin versión de foto para el layout v0')
  })
})
