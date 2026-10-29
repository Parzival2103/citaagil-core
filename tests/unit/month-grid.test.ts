import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MonthGrid, type MonthDay } from '@/components/calendar/month-grid'

const DAY: MonthDay = {
  iso: '2026-10-23',
  day: 23,
  href: '/calendario?dia=2026-10-23',
  ariaLabel: '23 de octubre: 1 apartado',
  today: false,
  selected: false,
  dots: [{ id: 'apartado', className: 'bg-warning' }],
}

function render(overrides: Partial<MonthDay> = {}): string {
  return renderToStaticMarkup(
    createElement(MonthGrid, {
      leadingBlanks: 0,
      days: [{ ...DAY, ...overrides }],
      legend: [{ label: 'Apartado', className: 'bg-warning' }],
    }),
  )
}

describe('calendario del mes', () => {
  it('los puntos de estado miden 12 px en la celda y en la leyenda', () => {
    const html = render()
    // Un punto en la celda y uno en la leyenda, ambos con su color de estado.
    expect(html.match(/size-3 [^"]*bg-warning/g)).toHaveLength(2)
    expect(html).not.toContain('size-1.5')
  })

  it('el día conserva su nombre accesible', () => {
    expect(render()).toContain('aria-label="23 de octubre: 1 apartado"')
  })
})
