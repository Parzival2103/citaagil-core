import { describe, expect, it } from 'vitest'
import { renderSystemNotification } from '@/modules/system-notifications/domain/render'
import type { EventRef } from '@/modules/system-notifications/domain/payload'

const event: EventRef = {
  customerName: 'María López',
  customerPhone: '6645550101',
  eventDate: '2026-12-12',
  venueName: 'Salón Jardín',
  eventType: 'Boda',
  status: 'DRAFT',
}

describe('renderSystemNotification', () => {
  it('evento registrado', () => {
    expect(renderSystemNotification({ kind: 'event.created', actor: 'Laura', event })).toBe(
      [
        '🆕 Nuevo evento registrado',
        '',
        '📌 Boda · Borrador',
        '👤 María López · (664) 555-0101',
        '🗓️ sábado 12 de diciembre',
        '🗺️ Salón Jardín',
        '✍️ Registró: Laura',
      ].join('\n'),
    )
  })

  it('evento sin tipo ni teléfono omite esas partes', () => {
    const text = renderSystemNotification({
      kind: 'event.created',
      actor: 'Laura',
      event: { ...event, eventType: null, customerPhone: null },
    })
    expect(text).toContain('📌 Borrador')
    expect(text).toContain('👤 María López\n')
    expect(text).not.toMatch(/undefined|null/)
  })

  it('abono que confirma el evento', () => {
    expect(
      renderSystemNotification({
        kind: 'payment.registered',
        actor: 'Laura',
        event,
        amount: '500000',
        method: 'TRANSFER',
        collected: '500000',
        contracted: '2000000',
        pending: '1500000',
        confirmed: true,
      }),
    ).toBe(
      [
        '💰 Nuevo abono registrado',
        '',
        '👤 María López · sábado 12 de diciembre',
        '💵 Abono: $5,000.00 (Transferencia)',
        '📊 Pagado $5,000.00 de $20,000.00 · Pendiente $15,000.00',
        '✅ El evento quedó confirmado',
        '✍️ Registró: Laura',
      ].join('\n'),
    )
  })

  it('abono que no confirma no dice "confirmado"', () => {
    const text = renderSystemNotification({
      kind: 'payment.registered',
      actor: 'Laura',
      event,
      amount: '100000',
      method: 'CASH',
      collected: '100000',
      contracted: '2000000',
      pending: '1900000',
      confirmed: false,
    })
    expect(text).not.toContain('confirmado')
  })

  it('gasto con y sin evento', () => {
    const con = renderSystemNotification({
      kind: 'expense.registered',
      actor: 'Laura',
      concept: 'Renta de sillas',
      amount: '85000',
      event,
    })
    expect(con).toBe(
      [
        '🧾 Nuevo gasto registrado',
        '',
        '📝 Renta de sillas',
        '💵 $850.00',
        '👤 Evento de María López · sábado 12 de diciembre',
        '✍️ Registró: Laura',
      ].join('\n'),
    )
    const sin = renderSystemNotification({
      kind: 'expense.registered',
      actor: 'Laura',
      concept: 'Luz',
      amount: '85000',
      event: null,
    })
    expect(sin).not.toContain('Evento de')
  })

  it('cambio lista solo lo que cambió, con antes y después', () => {
    expect(
      renderSystemNotification({
        kind: 'event.changed',
        actor: 'Laura',
        event,
        changes: [
          { field: 'date', before: '2026-12-12', after: '2026-12-19' },
          { field: 'venue', before: 'Salón Jardín', after: 'Salón Terraza' },
        ],
      }),
    ).toBe(
      [
        '✏️ Cambio en el evento',
        '',
        '👤 María López',
        '🗓️ Fecha: sábado 12 de diciembre → sábado 19 de diciembre',
        '🗺️ Salón: Salón Jardín → Salón Terraza',
        '✍️ Cambió: Laura',
      ].join('\n'),
    )
  })

  it('cambio de total y cancelación', () => {
    const text = renderSystemNotification({
      kind: 'event.changed',
      actor: 'Laura',
      event,
      changes: [{ field: 'total', before: '2000000', after: '2500000' }, { field: 'cancelled' }],
    })
    expect(text).toContain('💲 Total: $20,000.00 → $25,000.00')
    expect(text).toContain('🚫 Evento cancelado')
  })
})
