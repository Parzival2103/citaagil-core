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
  occupancyLabel: 'domingo 25 de octubre de 2026, 00:00 a lunes 26 de octubre de 2026, 00:00',
  customer: { name: 'Nayely Michelle Garcia Sanchez' },
  venue: { id: 'v1', name: 'Jardín Las Palmas', occupancyMode: 'FULL_DAY', capacity: 0 },
  seller: { id: 's1', name: 'Brandon Martínez' },
  lines: [],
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

describe('cabecera del evento', () => {
  it('pone el nombre, la fecha en el acento y las cuatro cifras', () => {
    const html = renderToStaticMarkup(
      createElement(EventHeader, {
        event,
        money,
        showSettle: true,
        overBase: false,
      }),
    )
    expect(html).toContain('<h1')
    expect(html).toContain('Nayely Michelle Garcia Sanchez')
    expect(html).toContain('bg-primary/15')
    expect(html).toContain('Contratado')
    expect(html).toContain('Cobrado')
    expect(html).toContain('Pendiente')
    expect(html).toContain('Saldo a favor')
    expect(html).toContain('--lilac')
    expect(html).toContain('Apartado')
    expect(html).toContain('Ocupa el salón:')
    expect(html).toContain('role="alert"')
  })
})
