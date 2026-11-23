import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { EventStatus } from '@/generated/prisma/enums'
import { EventDetailView } from '@/app/(app)/eventos/[id]/event-detail-view'
import { nonMonetaryFields } from '@/modules/events/domain/non-monetary'
import { lineChangePolicy } from '@/modules/payments/domain/movements'

function markup(status: EventStatus): string {
  const policy = lineChangePolicy({ role: 'ADMIN', status, collected: 0n, action: 'add' })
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
        holdExpired: false,
        occupies: false,
        customer: { name: 'Cliente' },
        venue: { id: 'v', name: 'Salón A', occupancyMode: 'FULL_DAY', capacity: 0 },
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
      money: {
        contracted: '0',
        collected: '0',
        exigible: '0',
        pending: '0',
        credit: '0',
        minDeposit: null,
        anticipoInsuficiente: false,
        apartadoVencidoConAbono: false,
        apartadoVencidoEnRevision: false,
        inReview: '0',
        liquidacionVencida: false,
        settleBy: '2026-11-01',
      },
      payments: [],
      documents: { enabled: false, companyName: 'Empresa', customerPhone: null },
      documentsTab: {
        rows: [],
        canIssueContract: false,
        canReissueContract: false,
        canIssueStatement: false,
        autoIssueContract: true,
        eventCancelled: false,
        currentContractFolio: null,
      },
      availability: {
        allowed: false,
        message: 'Aparta la fecha y registra el abono en el mismo paso.',
      },
      canBackdate: true,
      canReverse: true,
      canRefund: true,
      refundAllowed: true,
      overBase: false,
      today: '2026-10-17',
      pricePolicy: policy.allowed
        ? {
            editable: true,
            canRemove: true,
            catalogOnly: policy.catalogOnly,
            reasonToRemove: policy.reasonToRemove,
            message: null,
          }
        : {
            editable: false,
            canRemove: false,
            catalogOnly: false,
            reasonToRemove: false,
            message: policy.message,
          },
      dataFields: nonMonetaryFields('ADMIN', status),
      eventExpenses: null,
      commissionAdjust: null,
      showCommissionActions: false,
    }),
  )
}

// «Cambiar vendedor» vive en la pestaña «Acciones» (solo P/A): ofrecerlo = que la pestaña exista.
describe('Cambiar vendedor (§4.3)', () => {
  it.each(['DRAFT', 'QUOTED', 'HOLD', 'CONFIRMED'] as const)('se ofrece en %s', (status) => {
    expect(markup(status)).toContain('Acciones')
  })

  it.each(['EXPIRED', 'CANCELLED', 'COMPLETED'] as const)('no se ofrece en %s', (status) => {
    expect(markup(status)).not.toContain('Acciones')
  })
})
