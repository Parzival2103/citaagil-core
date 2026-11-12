import { describe, expect, it } from 'vitest'
import { leerMapa, traducirValor } from '@/import/mapa'
import { ImportFatalError } from '@/import/tipos'

const base = {
  sistema: 'villanov',
  usuarioPorDefecto: 'p@x.test',
  formatos: { fecha: 'AAAA-MM-DD', hora: 'HH:mm', decimal: '.' },
  valores: { estadoEvento: { '5': 'completado' } },
  salones: { '*': 'Jardín' },
}

describe('mapa', () => {
  it('acepta un mapa mínimo y completa lo opcional', () => {
    const m = leerMapa(base)
    expect(m.vendedores).toEqual({})
    expect(m.columnas).toEqual({})
  })
  it('rechaza un sistema con mayúsculas o un estado desconocido', () => {
    expect(() => leerMapa({ ...base, sistema: 'Villa' })).toThrow(ImportFatalError)
    expect(() => leerMapa({ ...base, valores: { estadoEvento: { '5': 'liquidado' } } })).toThrow(
      ImportFatalError,
    )
  })
  it('una clave mal escrita en la raíz, formatos o valores hace fallar el mapa', () => {
    expect(() => leerMapa({ ...base, vendedor: { '4': 'x@x.test' } })).toThrow(ImportFatalError)
    expect(() => leerMapa({ ...base, formatos: { ...base.formatos, decimales: ',' } })).toThrow(
      ImportFatalError,
    )
    expect(() =>
      leerMapa({ ...base, valores: { ...base.valores, estadoAbonos: { '11': 'aceptado' } } }),
    ).toThrow(ImportFatalError)
  })
  it('rechaza un comodín en vendedores', () => {
    expect(() => leerMapa({ ...base, vendedores: { '*': 'x@x.test' } })).toThrow(ImportFatalError)
  })
  it('traduce con comodín y sin adivinar', () => {
    expect(traducirValor({ a: 'X', '*': 'Y' }, 'a')).toBe('X')
    expect(traducirValor({ a: 'X', '*': 'Y' }, 'zz')).toBe('Y')
    expect(traducirValor({ a: 'X', '*': 'Y' }, '')).toBe('Y')
    expect(traducirValor({ a: 'X' }, 'zz')).toBeNull()
    expect(traducirValor(undefined, 'a')).toBeNull()
  })
})
