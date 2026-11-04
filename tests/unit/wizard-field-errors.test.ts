import { describe, expect, it } from 'vitest'
import { visibleFieldError } from '@/app/(onboarding)/empezar/field-errors'

const err = { field: 'name', message: 'Escribe el nombre' }

describe('visibleFieldError', () => {
  it('muestra el error del campo que falló', () => {
    expect(visibleFieldError(err, new Set(), 'name')).toBe('Escribe el nombre')
    expect(visibleFieldError(err, new Set(), 'capacity')).toBeNull()
  })
  it('lo quita en cuanto se edita ese campo', () => {
    expect(visibleFieldError(err, new Set(['name']), 'name')).toBeNull()
  })
  it('editar otro campo no lo quita', () => {
    expect(visibleFieldError(err, new Set(['capacity']), 'name')).toBe('Escribe el nombre')
  })
  it('sin error o error general: nada por campo', () => {
    expect(visibleFieldError(null, new Set(), 'name')).toBeNull()
    expect(visibleFieldError({ message: 'Falló' }, new Set(), 'name')).toBeNull()
  })
})
