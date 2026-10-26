import { beforeEach, describe, expect, it } from 'vitest'
import { loadHomePending } from '@/app/(app)/(v0)/inicio/pending'
import { formatShortDate } from '@/lib/calendar-format'
import { prisma } from '@/lib/db'
import type { LocalDate } from '@/lib/time'
import { DOCUMENT_TITLE } from '@/modules/documents/domain/labels'
import {
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
} from '../helpers/scheduling-seed'

async function posted(eventId: string, amount: bigint) {
  await prisma.payment.create({
    data: {
      eventId,
      amount,
      method: 'CASH',
      paidAt: new Date(),
      registeredById: 'u-owner',
      status: 'POSTED',
    },
  })
}

async function statement(eventId: string, folio: string, renderStatus: 'FAILED' | 'MISSING') {
  const template = await prisma.documentTemplate.findFirstOrThrow({
    where: { kind: 'STATEMENT', isActive: true },
  })
  return prisma.issuedDocument.create({
    data: {
      kind: 'STATEMENT',
      eventId,
      templateId: template.id,
      templateVersion: template.version,
      layoutVersion: template.layoutVersion,
      dataSnapshot: { prueba: true },
      folio,
      issuedById: 'u-owner',
      renderStatus,
    },
  })
}

function detail(name: string, eventDate: string) {
  return `${name} · ${formatShortDate(eventDate as LocalDate)}`
}

describe('pendientes nuevos de Inicio', () => {
  beforeEach(resetScheduling)

  it('lista el apartado vencido cobrado, el anticipo corto y el documento FAILED', async () => {
    const venue = await seedVenue()
    const live = await seedHeldEvent(venue.id, {
      eventDate: '2030-06-01',
      holdExpiresAt: new Date(Date.now() + 3_600_000),
    })
    const hold = await seedHeldEvent(venue.id, {
      eventDate: '2030-06-10',
      holdExpiresAt: new Date(Date.now() - 3_600_000),
    })
    await posted(live.id, 50_000n)
    await posted(hold.id, 50_000n)

    const covered = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2030-06-15' })
    const short = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2030-06-20' })
    for (const eventId of [covered.id, short.id]) {
      await prisma.eventLine.create({
        data: {
          eventId,
          kind: 'BASE',
          description: 'Renta',
          unitAmount: 1_000_000n,
          amount: 1_000_000n,
        },
      })
    }
    await posted(covered.id, 300_000n)
    await posted(short.id, 100_000n)

    await statement(hold.id, 'E-900001', 'FAILED')
    await statement(short.id, 'E-900002', 'MISSING')

    const [holdRow, shortRow] = await Promise.all([
      prisma.event.findUniqueOrThrow({
        where: { id: hold.id },
        select: { customer: { select: { name: true } } },
      }),
      prisma.event.findUniqueOrThrow({
        where: { id: short.id },
        select: { customer: { select: { name: true } } },
      }),
    ])

    const items = await loadHomePending(owner)
    expect(items.map((item) => item.title)).toEqual([
      'Apartado vencido con abono',
      'Confirmado con anticipo insuficiente',
      'No se pudo generar',
    ])
    expect(items[0]).toMatchObject({
      detail: detail(holdRow.customer.name, hold.eventDate),
      href: `/eventos/${hold.id}`,
      tone: 'danger',
    })
    expect(items[1]).toMatchObject({
      detail: detail(shortRow.customer.name, short.eventDate),
      href: `/eventos/${short.id}`,
      tone: 'warning',
    })
    expect(items[2]).toMatchObject({
      detail: `${DOCUMENT_TITLE.STATEMENT} · ${detail(holdRow.customer.name, hold.eventDate)}`,
      href: `/eventos/${hold.id}?tab=documentos`,
      tone: 'warning',
    })
    expect(items.some((item) => item.href === `/eventos/${live.id}`)).toBe(false)
    expect(items.some((item) => item.href === `/eventos/${covered.id}`)).toBe(false)
  })

  it('con el módulo de documentos apagado el FAILED no aparece', async () => {
    const venue = await seedVenue()
    const hold = await seedHeldEvent(venue.id, {
      eventDate: '2030-07-10',
      holdExpiresAt: new Date(Date.now() - 3_600_000),
    })
    await posted(hold.id, 50_000n)
    await statement(hold.id, 'E-900003', 'FAILED')
    await prisma.settings.update({
      where: { id: 1 },
      data: {
        enabledModules: {
          commissions: true,
          expenses: true,
          notifications: true,
          documents: false,
        },
      },
    })

    const items = await loadHomePending(owner)
    expect(items.map((item) => item.title)).toEqual(['Apartado vencido con abono'])
    expect(items.some((item) => item.href.includes('tab=documentos'))).toBe(false)
  })
})
