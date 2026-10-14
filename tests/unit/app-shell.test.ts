import { describe, expect, it } from 'vitest'
import { navHref } from '@/components/shell/app-shell'

describe('navHref', () => {
  it('con un solo salón no agrega parámetro de salón', () => {
    expect(navHref('/calendario', 'v1', 1)).toBe('/calendario')
  })
  it('con varios salones añade ?salon=<id> salvo "todos"', () => {
    expect(navHref('/calendario', 'v1', 2)).toBe('/calendario?salon=v1')
    expect(navHref('/calendario', 'todos', 2)).toBe('/calendario')
  })
  it('conserva un query string ya presente en la ruta base', () => {
    expect(navHref('/clientes?titulo=Clientes', 'v1', 2)).toBe('/clientes?titulo=Clientes&salon=v1')
  })
})
