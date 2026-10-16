import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { EventStatus } from '@/generated/prisma/enums'
import { EventDetailView } from '@/app/(app)/eventos/[id]/event-detail-view'

function markup(status: EventStatus): string {
  return renderToStaticMarkup(
    createElement(EventDetailView, {
      event: {
        id: 'evt',
        status,
        eventDate: '2026-11-05',
        startLocal: null,
        endLocal: null,
        endsNextDay: false,
        attendees: null,
        type: null,
        notes: null,
        cancellationChargeAmount: null,
        holdExpiresLabel: null,
        occupancyLabel: null,
        customer: { name: 'Cliente' },
        venue: { id: 'v', name: 'Salón A', occupancyMode: 'FULL_DAY' },
        seller: { id: 's', name: 'Vendedor' },
        lines: [],
      },
      packages: [],
      services: [],
      sellers: [{ id: 's', name: 'Vendedor' }],
      role: 'ADMIN',
      history: [],
      canHold: true,
      canComplete: false,
      venues: [{ id: 'v', name: 'Salón A', occupancyMode: 'FULL_DAY' }],
    }),
  )
}

describe('Cambiar vendedor (§4.3)', () => {
  it.each(['DRAFT', 'QUOTED', 'HOLD', 'CONFIRMED'] as const)(
    'se ofrece en %s',
    (status) => {
      expect(markup(status)).toContain('Cambiar vendedor')
    },
  )

  it.each(['EXPIRED', 'CANCELLED', 'COMPLETED'] as const)(
    'no se ofrece en %s',
    (status) => {
      expect(markup(status)).not.toContain('Cambiar vendedor')
    },
  )
})
