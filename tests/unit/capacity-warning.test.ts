import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { EventDataForm } from '@/app/(app)/eventos/[id]/event-data-tab'
import type { EventDetail } from '@/app/(app)/eventos/[id]/event-types'
import { capacityWarning } from '@/modules/events/capacity-warning'

describe('capacidad', () => {
  it('no avisa dentro del cupo ni si el salón no tiene cupo', () => {
    expect(capacityWarning(80, 100)).toBeNull()
    expect(capacityWarning(100, 100)).toBeNull()
    expect(capacityWarning(10, 0)).toBeNull()
  })

  it('avisa y no es un rechazo', () => {
    expect(capacityWarning(120, 100)).toBe(
      'Este salón cabe 100 personas. Puedes guardar de todas formas.',
    )
  })
})

const event = (attendees: number | null, capacity: number): EventDetail => ({
  id: 'e1',
  status: 'DRAFT',
  eventDate: '2026-11-05',
  startLocal: null,
  endLocal: null,
  endsNextDay: false,
  attendees,
  type: null,
  notes: null,
  cancellationChargeAmount: null,
  holdExpiresLabel: null,
  holdExpired: false,
  occupies: false,
  customer: { name: 'Cliente' },
  venue: { id: 'v', name: 'Salón A', occupancyMode: 'FULL_DAY', capacity },
  seller: { id: 's', name: 'Vendedor' },
  lines: [],
})

describe('Datos del evento: aviso de capacidad', () => {
  const render = (e: EventDetail) =>
    renderToStaticMarkup(
      createElement(EventDataForm, {
        event: e,
        fields: { date: true, type: true },
        today: '2026-10-29',
      }),
    )

  it('muestra el aviso, anunciado, cuando los asistentes pasan la capacidad', () => {
    const html = render(event(120, 100))
    expect(html).toContain('Este salón cabe 100 personas. Puedes guardar de todas formas.')
    expect(html).toContain('role="status"')
    expect(html).toContain('Guardar datos')
  })

  it('no muestra aviso dentro del cupo, sin dato o sin capacidad', () => {
    expect(render(event(80, 100))).not.toContain('Puedes guardar de todas formas')
    expect(render(event(null, 100))).not.toContain('Puedes guardar de todas formas')
    expect(render(event(500, 0))).not.toContain('Puedes guardar de todas formas')
  })
})
