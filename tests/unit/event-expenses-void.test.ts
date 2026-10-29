import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
  EventExpensesSection,
  type EventExpensesView,
} from '@/app/(app)/eventos/[id]/payments-tab'

function markup(status: 'POSTED' | 'VOIDED'): string {
  const view: EventExpensesView = {
    kind: 'active',
    expenses: [
      {
        id: 'exp-1',
        amount: '50000',
        categoryLabel: 'Mantenimiento',
        concept: 'Foco',
        note: null,
        status,
      },
    ],
    canBackdate: true,
    today: '2026-10-17',
  }
  return renderToStaticMarkup(createElement(EventExpensesSection, { eventId: 'evt', view }))
}

describe('gastos del evento: anular', () => {
  it('un gasto vigente ofrece «Anular gasto»', () => {
    expect(markup('POSTED')).toContain('Anular gasto')
  })

  it('un gasto anulado no ofrece anularlo otra vez', () => {
    expect(markup('VOIDED')).not.toContain('Anular gasto')
  })
})
