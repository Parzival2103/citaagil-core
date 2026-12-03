import { describe, expect, it } from 'vitest'
import { dayTarget } from '@/components/calendar/day-link'

const event = { href: '/eventos/e1' }
const appointment = { href: '/citas/c1' }
const block = { href: null }

describe('dayTarget', () => {
  it('día vacío: formulario; pasado vacío: hoja', () => {
    expect(dayTarget([], false)).toEqual({ to: 'form' })
    expect(dayTarget([], true)).toEqual({ to: 'sheet' })
  })
  it('un solo evento o una sola cita: va directo a su página, también en día pasado', () => {
    expect(dayTarget([event], false)).toEqual({ to: 'item', href: '/eventos/e1' })
    expect(dayTarget([event], true)).toEqual({ to: 'item', href: '/eventos/e1' })
    expect(dayTarget([appointment], false)).toEqual({ to: 'item', href: '/citas/c1' })
  })
  it('más de un elemento o solo un bloqueo: hoja del día', () => {
    expect(dayTarget([event, appointment], false)).toEqual({ to: 'sheet' })
    expect(dayTarget([event, { href: '/eventos/e2' }], false)).toEqual({ to: 'sheet' })
    expect(dayTarget([event, block], false)).toEqual({ to: 'sheet' })
    expect(dayTarget([block], false)).toEqual({ to: 'sheet' })
    expect(dayTarget([{ href: null }], false)).toEqual({ to: 'sheet' })
    expect(dayTarget([block], true)).toEqual({ to: 'sheet' })
  })
})
