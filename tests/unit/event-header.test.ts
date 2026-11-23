import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { EventHeader } from '@/app/(app)/eventos/[id]/event-header'
import type { EventDetail } from '@/app/(app)/eventos/[id]/event-types'
import type { MoneyView } from '@/app/(app)/eventos/[id]/payments-tab'

const event: EventDetail = {
  id: 'e1',
  status: 'HOLD',
  eventDate: '2026-10-25',
  startLocal: null,
  endLocal: null,
  endsNextDay: false,
  attendees: null,
  type: null,
  notes: null,
  cancellationChargeAmount: null,
  holdExpiresLabel: 'martes 27 de octubre de 2026, 12:10',
  holdExpired: false,
  occupies: true,
  customer: { name: 'Nayely Michelle Garcia Sanchez' },
  venue: { id: 'v1', name: 'Jardín Las Palmas', occupancyMode: 'FULL_DAY', capacity: 0 },
  seller: { id: 's1', name: 'Brandon Martínez' },
  lines: [],
}

const timed: EventDetail = {
  ...event,
  eventDate: '2026-11-28',
  startLocal: '16:00',
  endLocal: '23:00',
  venue: { ...event.venue, occupancyMode: 'TIME_RANGE' },
}

const money: MoneyView = {
  contracted: '1350000',
  collected: '100000',
  exigible: '1350000',
  pending: '1250000',
  credit: '0',
  minDeposit: null,
  anticipoInsuficiente: false,
  apartadoVencidoConAbono: true,
  apartadoVencidoEnRevision: false,
  inReview: '0',
  liquidacionVencida: true,
  settleBy: '2026-10-18',
}

function render(detail: EventDetail = event, moneyOverrides: Partial<MoneyView> = {}): string {
  return renderToStaticMarkup(
    createElement(EventHeader, {
      event: detail,
      money: { ...money, ...moneyOverrides },
      showSettle: true,
      overBase: false,
    }),
  )
}

describe('cabecera del evento', () => {
  it('pone el nombre, la fecha en el acento y las cuatro cifras', () => {
    const html = render()
    expect(html).toContain('<h1')
    expect(html).toContain('Nayely Michelle Garcia Sanchez')
    expect(html).toContain('bg-primary/15')
    expect(html).toContain('Contratado')
    expect(html).toContain('Cobrado')
    expect(html).toContain('Pendiente')
    expect(html).toContain('Saldo a favor')
    expect(html).toContain('--lilac')
    expect(html).toContain('Apartado')
    expect(html).toContain('role="alert"')
  })

  it('en un salón de día completo no dice «Ocupa el salón»', () => {
    expect(render({ ...event, occupies: true })).not.toContain('Ocupa el salón')
  })

  it('por horario, el mismo día: «sábado 28 de noviembre de 4 pm a 11 pm»', () => {
    expect(render(timed)).toContain('Ocupa el salón: sábado 28 de noviembre de 4 pm a 11 pm')
  })

  it('por horario con minutos distintos de cero los conserva', () => {
    expect(render({ ...timed, startLocal: '16:30' })).toContain('de 4:30 pm a 11 pm')
  })

  it('por horario que pasa de la medianoche dice «del siguiente día»', () => {
    const html = render({ ...timed, startLocal: '16:00', endLocal: '02:00', endsNextDay: true })
    expect(html).toContain(
      'Ocupa el salón: sábado 28 de noviembre de 4 pm a 2 am del siguiente día',
    )
  })

  it('un fin a las 12 am también es del siguiente día', () => {
    const html = render({ ...timed, endLocal: '00:00', endsNextDay: true })
    expect(html).toContain('de 4 pm a 12 am del siguiente día')
  })

  it('sin ocupación (Borrador o Cotizado) no dice «Ocupa el salón», aunque tenga horario', () => {
    expect(render({ ...timed, status: 'QUOTED', occupies: false })).not.toContain('Ocupa el salón')
  })

  it('por horario sin horas capturadas no dice «Ocupa el salón»', () => {
    expect(render({ ...timed, startLocal: null, endLocal: null })).not.toContain('Ocupa el salón')
  })

  it('no muestra montaje ni limpieza en el aviso', () => {
    const html = render(timed)
    expect(html).not.toContain('montaje')
    expect(html).not.toContain('limpieza')
  })

  it('con el plazo vigente dice «Apartado vence:» y no el de vencido', () => {
    const html = render(event, { apartadoVencidoConAbono: false })
    expect(html).toContain('Apartado vence: martes 27 de octubre de 2026, 12:10')
    expect(html).not.toContain('Apartado vencido')
  })

  it('vencido con abono: queda solo el aviso de vencido, sin «Apartado vence:»', () => {
    const html = render({ ...event, holdExpired: true })
    expect(html).not.toContain('Apartado vence:')
    expect(html).toContain('Apartado vencido con abono: decide un administrador.')
  })

  it('vencido con abono en revisión: deja «En revisión» y el de vencido, sin «Apartado vence:»', () => {
    const html = render(
      { ...event, holdExpired: true },
      {
        collected: '0',
        inReview: '50000',
        apartadoVencidoConAbono: false,
        apartadoVencidoEnRevision: true,
      },
    )
    expect(html).not.toContain('Apartado vence:')
    expect(html).toContain('En revisión:')
    expect(html).toContain('Apartado vencido con abono en revisión')
  })

  it('vencido sin dinero (antes de que el worker lo pase a Vencido): no muestra una fecha pasada', () => {
    const html = render(
      { ...event, holdExpired: true },
      { collected: '0', apartadoVencidoConAbono: false },
    )
    expect(html).not.toContain('Apartado vence:')
    expect(html).not.toContain('Apartado vencido')
  })
})
