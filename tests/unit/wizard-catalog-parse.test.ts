import { describe, expect, it } from 'vitest'
import { catalogRowsFromForm } from '@/app/(onboarding)/empezar/catalogo/parse'

function form(rows: [string, string, string][]): FormData {
  const fd = new FormData()
  for (const [kind, name, price] of rows) {
    fd.append('itemKind', kind)
    fd.append('itemName', name)
    fd.append('itemPrice', price)
  }
  return fd
}

describe('catalogRowsFromForm', () => {
  it('ignora renglones vacíos y conserva el orden', () => {
    expect(
      catalogRowsFromForm(
        form([
          ['package', 'Boda', '25000.00'],
          ['package', '', ''],
          ['service', 'DJ', '3000'],
        ]),
      ),
    ).toEqual([
      { kind: 'package', name: 'Boda', price: '25000.00' },
      { kind: 'service', name: 'DJ', price: '3000' },
    ])
  })
  it('un renglón a medias avisa su número y el campo', () => {
    expect(() =>
      catalogRowsFromForm(
        form([
          ['package', 'Boda', '25000'],
          ['package', 'X', 'abc'],
        ]),
      ),
    ).toThrow(/Renglón 2/)
    expect(() => catalogRowsFromForm(form([['package', 'Solo nombre', '']]))).toThrow(/Renglón 1/)
  })
  it('un nombre corto avisa en español, sin el detalle de la validación', () => {
    expect(() => catalogRowsFromForm(form([['package', 'X', '100']]))).toThrow(
      'Renglón 1: el nombre lleva de 2 a 120 caracteres',
    )
  })
  it('el número de renglón es el que se ve, aunque haya renglones vacíos antes', () => {
    expect(() =>
      catalogRowsFromForm(
        form([
          ['package', 'Boda', '100'],
          ['package', '', ''],
          ['service', 'DJ', 'abc'],
        ]),
      ),
    ).toThrow(/^Renglón 3: /)
  })
  it('sin renglones devuelve lista vacía', () => {
    expect(catalogRowsFromForm(form([['package', '', '']]))).toEqual([])
  })
})
