import { describe, expect, it } from 'vitest'
import { formatShortDate, formatTime12h, monthNameOf } from '@citaagil/platform/calendar-format'

describe('calendar-format', () => {
  it('formatea fecha corta', () => {
    expect(formatShortDate('2026-03-10')).toMatch(/10/)
  })
  it('formatea hora 12h', () => {
    expect(formatTime12h('13:30')).toMatch(/1:30/)
  })
  it('nombre de mes', () => {
    expect(monthNameOf('2026-03-10')).toMatch(/marzo/i)
  })
})
