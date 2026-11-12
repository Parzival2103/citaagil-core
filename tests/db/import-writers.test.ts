import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { customersService } from '@/modules/customers/service'
import { eventsService } from '@/modules/events/service'
import { owner, resetScheduling, seedVenue, TZ } from '../helpers/scheduling-seed'

const sys = systemCtx('cli:import', 'ana')

describe('escrituras de importación', () => {
  beforeEach(resetScheduling)

  it('cliente sin teléfono con su etapa y bitácora sin nombre', async () => {
    const { id } = await withTx((tx) =>
      customersService.importInTx(
        tx,
        sys,
        {
          name: 'Persona Uno',
          phone: '',
          email: null,
          origin: null,
          notes: 'Importado sin teléfono',
          pipelineStage: 'PERDIDO',
          createdAt: new Date('2025-01-01T20:00:00Z'),
        },
        'C1',
      ),
    )
    const c = await prisma.customer.findUniqueOrThrow({ where: { id } })
    expect(c).toMatchObject({
      phone: '',
      pipelineStage: 'PERDIDO',
      createdAt: new Date('2025-01-01T20:00:00Z'),
    })
    const log = await prisma.auditLog.findFirstOrThrow({ where: { entityId: id } })
    expect(log).toMatchObject({
      action: 'import.customer',
      actorId: null,
      actorLabel: 'cli:import (ana)',
    })
    expect(JSON.stringify(log.after)).not.toContain('Persona')
  })

  it('evento con líneas, sin ocupación (la pone el caso de uso)', async () => {
    const venue = await seedVenue()
    const cust = await prisma.customer.create({ data: { name: 'X Y', phone: '6640000000' } })
    const { id } = await withTx((tx) =>
      eventsService.importInTx(tx, sys, {
        customerId: cust.id,
        sourceKey: 'E1',
        data: {
          venueId: venue.id,
          sellerId: 'u-owner',
          commissionRateBps: 0,
          status: 'CANCELLED',
          eventDate: '2025-06-01',
          startLocal: null,
          endLocal: null,
          endsNextDay: false,
          timeZone: TZ,
          attendees: 80,
          type: 'Boda',
          notes: null,
          holdExpiresAt: null,
          completedAt: null,
          cancelledAt: new Date(),
          cancelReason: 'Cancelado en el sistema anterior',
          cancellationChargeAmount: 0n,
          createdAt: new Date('2025-01-01T20:00:00Z'),
        },
        lineas: [
          {
            kind: 'BASE',
            description: 'Renta',
            quantity: 1,
            unitAmount: 1_000_000n,
            amount: 1_000_000n,
          },
          {
            kind: 'DISCOUNT',
            description: 'Promo',
            quantity: 1,
            unitAmount: -50_000n,
            amount: -50_000n,
          },
        ],
      }),
    )
    const ev = await prisma.event.findUniqueOrThrow({ where: { id }, include: { lines: true } })
    expect(ev.status).toBe('CANCELLED')
    expect(ev.lines.map((l) => l.amount)).toEqual([1_000_000n, -50_000n])
    expect(await prisma.occupancy.count()).toBe(0)
    expect(await prisma.auditLog.count({ where: { action: 'import.event', entityId: id } })).toBe(1)
  })

  it('un usuario no puede importar', async () => {
    await expect(
      withTx((tx) =>
        customersService.importInTx(
          tx,
          owner,
          {
            name: 'Z Z',
            phone: '',
            email: null,
            origin: null,
            notes: null,
            pipelineStage: 'CONTACTADO',
            createdAt: new Date(),
          },
          'C1',
        ),
      ),
    ).rejects.toThrow()
  })
})
