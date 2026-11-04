import { expect, it } from 'vitest'
import {
  EXPENSE_CONCEPTS,
  FAMILY_NAMES,
  GIVEN_NAMES,
  mxPhone,
  personName,
} from '../../scripts/dev/seed/names'
import { createRng } from '../../scripts/dev/seed/rng'

it('tiene espectro amplio', () => {
  expect(GIVEN_NAMES.length).toBeGreaterThanOrEqual(40)
  expect(FAMILY_NAMES.length).toBeGreaterThanOrEqual(40)
  expect(EXPENSE_CONCEPTS.length).toBeGreaterThanOrEqual(20)
  expect(new Set(FAMILY_NAMES).size).toBe(FAMILY_NAMES.length)
  expect(new Set(GIVEN_NAMES).size).toBe(GIVEN_NAMES.length)
})

it('teléfonos únicos de 10 dígitos', () => {
  const rng = createRng(3)
  const used = new Set<string>()
  for (let i = 0; i < 30; i++) {
    const p = mxPhone(rng, used)
    expect(p).toMatch(/^\d{10}$/)
    used.add(p)
  }
  expect(used.size).toBe(30)
})

it('personName mezcla pila y apellido', () => {
  const n = personName(createRng(9))
  expect(n.split(' ').length).toBeGreaterThanOrEqual(2)
})

it('personName es reproducible con la misma semilla', () => {
  expect(personName(createRng(33))).toBe(personName(createRng(33)))
})
