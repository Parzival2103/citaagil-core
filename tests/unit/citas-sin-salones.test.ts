import { describe, expect, it } from 'vitest'
import { sinSalones } from '../../src/app/(app)/citas/sin-salones'

describe('estado vacío de Citas sin salones asignados', () => {
  it('solo aplica a quien gestiona citas y no tiene ningún salón', () => {
    expect(sinSalones({ venueIds: [] }, true)).toBe(true)
    expect(sinSalones({ venueIds: ['v1'] }, true)).toBe(false)
    expect(sinSalones({ venueIds: 'ALL' }, true)).toBe(false)
    // Un vendedor sin salones no gestiona citas de otros: ve el vacío genérico, no este aviso.
    expect(sinSalones({ venueIds: [] }, false)).toBe(false)
  })
})
