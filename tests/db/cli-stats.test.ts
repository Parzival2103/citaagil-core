import { beforeEach, describe, expect, it } from 'vitest'
import type { EventStatus, MessageStatus } from '@/generated/prisma/enums'
import { prisma } from '@/lib/db'
import { stats } from '@/cli/commands/stats'
import { settingsService } from '@/modules/settings/service'
import { truncateAll } from '../helpers/db'

const DIA_MS = 86_400_000
// 13:00 del 2026-11-06 en America/Tijuana (zona por defecto de `Company`).
const now = new Date('2026-11-06T21:00:00.000Z')
const hace = (dias: number) => new Date(now.getTime() - dias * DIA_MS)

describe('cli stats', () => {
  beforeEach(truncateAll)

  it('cuenta usuarios, salones, eventos, mensajes y documentos sin datos personales', async () => {
    await settingsService.ensureDefaults()
    const company = await prisma.company.update({
      where: { id: 1 },
      data: { onboardingConfirmedAt: hace(10) },
    })
    await prisma.user.createMany({
      data: [
        { id: 'u-owner', name: 'Dueña', email: 'owner@x.test', role: 'OWNER' },
        {
          id: 'u-old',
          name: 'Exvendedora',
          email: 'old@x.test',
          role: 'SELLER',
          archivedAt: hace(5),
        },
      ],
    })
    const venue = await prisma.venue.create({ data: { name: 'Salón Jardín' } })
    await prisma.venue.create({ data: { name: 'Salón Viejo', archivedAt: hace(3) } })

    const sesion = (id: string, createdAt: Date) =>
      prisma.session.create({
        data: { id, token: id, userId: 'u-owner', expiresAt: hace(-7), createdAt },
      })
    await sesion('s-vieja', hace(4))
    const sesionNueva = await sesion('s-nueva', hace(1))

    const cliente = await prisma.customer.create({
      data: { name: 'Zacarías Únicoapellido', phone: '6641234567' },
    })
    const evento = (status: EventStatus, eventDate: string, createdAt = hace(2)) =>
      prisma.event.create({
        data: {
          customerId: cliente.id,
          venueId: venue.id,
          sellerId: 'u-owner',
          commissionRateBps: 0,
          status,
          eventDate,
          timeZone: 'America/Tijuana',
          createdAt,
        },
      })
    const conDocumento = await evento('HOLD', '2026-11-07') // próximo
    await evento('CONFIRMED', '2026-11-06') // próximo: hoy cuenta
    await evento('CONFIRMED', '2026-11-05') // ya pasó
    await evento('CANCELLED', '2026-11-07') // cancelado
    await evento('DRAFT', '2026-12-01', hace(31)) // fuera de los 30 días

    const cita = await prisma.appointment.create({
      data: {
        customerId: cliente.id,
        venueId: venue.id,
        sellerId: 'u-owner',
        createdById: 'u-owner',
        startsAt: hace(-2),
        durationMin: 30,
        kind: 'VISIT',
        timeZone: 'America/Tijuana',
        createdAt: hace(3),
      },
    })
    const mensaje = (n: number, status: MessageStatus, createdAt: Date) =>
      prisma.outboundMessage.create({
        data: {
          appointmentId: cita.id,
          templateKey: 'appointment.h1',
          recipientRole: 'CUSTOMER',
          scheduleVersion: 1,
          scheduledFor: createdAt,
          dedupeKey: `m-${n}`,
          providerIdempotencyKey: `p-${n}`,
          recipientPhone: '6641234567',
          renderedBody: 'Hola Zacarías Únicoapellido',
          status,
          createdAt,
        },
      })
    await mensaje(1, 'SENT', hace(1))
    await mensaje(2, 'ACCEPTED', hace(2))
    await mensaje(3, 'FAILED', hace(3))
    await mensaje(4, 'FAILED_PROVIDER', hace(4))
    await mensaje(5, 'PENDING', hace(5))
    await mensaje(6, 'SENT', hace(40))

    const plantilla = await prisma.documentTemplate.findFirstOrThrow({
      where: { kind: 'STATEMENT' },
    })
    const documento = (folio: string, issuedAt: Date) =>
      prisma.issuedDocument.create({
        data: {
          kind: 'STATEMENT',
          eventId: conDocumento.id,
          templateId: plantilla.id,
          templateVersion: plantilla.version,
          layoutVersion: plantilla.layoutVersion,
          dataSnapshot: { cliente: 'Zacarías Únicoapellido', telefono: '6641234567' },
          folio,
          issuedAt,
          issuedById: 'u-owner',
        },
      })
    await documento('E-1', hace(2))
    await documento('E-2', hace(35))

    const r = await stats(now)
    expect(r).toEqual({
      v: 1,
      usuarios: { activos: 1, archivados: 1 },
      salones: { activos: 1, archivados: 1 },
      alta: company.onboardingConfirmedAt!.toISOString(),
      ultimoInicioSesion: sesionNueva.createdAt.toISOString(),
      eventos: { proximos: 2, creados30d: 4 },
      citas30d: 1,
      mensajes30d: { enviados: 2, fallidos: 2 },
      documentos30d: 1,
    })
    const texto = JSON.stringify(r)
    expect(texto).not.toContain('Zacarías')
    expect(texto).not.toContain('6641234567')
  })

  it('con la base vacía da ceros y fechas nulas sin lanzar', async () => {
    expect(await stats(now)).toEqual({
      v: 1,
      usuarios: { activos: 0, archivados: 0 },
      salones: { activos: 0, archivados: 0 },
      alta: null,
      ultimoInicioSesion: null,
      eventos: { proximos: 0, creados30d: 0 },
      citas30d: 0,
      mensajes30d: { enviados: 0, fallidos: 0 },
      documentos30d: 0,
    })
  })
})
