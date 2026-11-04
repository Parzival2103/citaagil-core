import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MonthGrid, type MonthDay } from '@/components/calendar/month-grid'
import { dayAriaLabel, pastDay, reserveDay, showsReservation } from '@/components/calendar/past-day'

const DAY: MonthDay = {
  iso: '2026-10-23',
  day: 23,
  href: '/calendario?dia=2026-10-23',
  ariaLabel: '23 de octubre: 1 apartado',
  today: false,
  selected: false,
  past: false,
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

  it('un día pasado se ve apagado; hoy, el elegido y el futuro no', () => {
    const cell = (overrides: Partial<MonthDay>) => render(overrides).match(/<a [^>]*>/)![0]
    const past = cell({ past: true })
    expect(past).toContain('bg-muted')
    expect(past).toContain('text-muted-foreground')
    expect(past).not.toContain('bg-background')
    expect(cell({ past: true, today: true })).not.toContain('bg-muted')
    expect(cell({ past: true, selected: true })).not.toContain('bg-muted')
    expect(cell({ past: false })).toContain('bg-background')
    expect(cell({ past: false })).not.toContain('bg-muted')
  })

  it('un día pasado conserva su enlace y su nombre accesible', () => {
    const html = render({ past: true })
    expect(html).toContain('href="/calendario?dia=2026-10-23"')
    expect(html).toContain('aria-label="23 de octubre: 1 apartado"')
  })
})

describe('día pasado', () => {
  it('hoy y el futuro no son pasados', () => {
    expect(pastDay('2026-10-28', '2026-10-28')).toBe(false)
    expect(pastDay('2026-10-29', '2026-10-28')).toBe(false)
  })

  it('ayer sí', () => {
    expect(pastDay('2026-10-27', '2026-10-28')).toBe(true)
  })

  it('el día pasado lo dice en su etiqueta, no solo con color; hoy y el futuro no', () => {
    expect(dayAriaLabel('27 de octubre, libre', true, false)).toBe(
      '27 de octubre, libre, día pasado',
    )
    expect(dayAriaLabel('28 de octubre, libre', false, true)).toBe('28 de octubre, libre')
    expect(dayAriaLabel('29 de octubre, libre', false, false)).toBe('29 de octubre, libre')
  })
})

describe('reserva y día pasado', () => {
  const base = { today: '2026-10-28', reserva: false, showBlockForm: false, dayIsFree: true }

  it('un día pasado libre o con reserva=1 no muestra la hoja', () => {
    expect(showsReservation({ ...base, dia: '2026-10-27' })).toBe(false)
    expect(showsReservation({ ...base, dia: '2026-10-27', reserva: true })).toBe(false)
  })

  it('el enlace «Nueva reserva» no conserva un día pasado', () => {
    expect(reserveDay('2026-10-27', '2026-10-28')).toBeUndefined()
    // Sin día, el enlace abre la hoja (reserva=1) en la fecha por defecto.
    expect(showsReservation({ ...base, dia: undefined, reserva: true })).toBe(true)
  })

  it('hoy y el futuro no cambian', () => {
    expect(reserveDay('2026-10-28', '2026-10-28')).toBe('2026-10-28')
    expect(reserveDay('2026-10-30', '2026-10-28')).toBe('2026-10-30')
    expect(reserveDay(undefined, '2026-10-28')).toBeUndefined()
    expect(showsReservation({ ...base, dia: '2026-10-28' })).toBe(true)
    expect(showsReservation({ ...base, dia: '2026-10-30', dayIsFree: false })).toBe(false)
    expect(showsReservation({ ...base, dia: '2026-10-30', dayIsFree: false, reserva: true })).toBe(
      true,
    )
    expect(showsReservation({ ...base, dia: '2026-10-30', showBlockForm: true })).toBe(false)
  })
})
