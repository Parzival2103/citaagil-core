import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { MARKERS } from '@/modules/documents/domain/markers'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import { reissueContract } from '@/usecases/issue-contract'
import { registerPayment } from '@/usecases/register-payment'
import { reversePayment } from '@/usecases/reverse-payment'
import { owner, resetScheduling, seedHeldEvent, seedVenue } from '../helpers/scheduling-seed'

const pay = (amount: string, reference?: string) => ({
  idempotencyKey: randomUUID(),
  amount,
  method: 'CASH' as const,
  ...(reference ? { reference } : {}),
})

/** Activa una plantilla de contrato de formato v2 moviendo `activeKind` (la publicación real es de otra tarea). */
async function activateContractV2() {
  const v1 = await prisma.documentTemplate.findFirstOrThrow({
    where: { kind: 'CONTRACT', isActive: true },
  })
  await prisma.documentTemplate.update({
    where: { id: v1.id },
    data: { isActive: false, activeKind: null },
  })
  // Las plantillas no se borran (I-05): se reutiliza la v2 de corridas anteriores.
  const existing = await prisma.documentTemplate.findFirst({
    where: { kind: 'CONTRACT', layoutVersion: 2 },
  })
  if (existing) {
    await prisma.documentTemplate.update({
      where: { id: existing.id },
      data: { isActive: true, activeKind: 'CONTRACT' },
    })
  } else {
    await prisma.documentTemplate.create({
      data: {
        kind: 'CONTRACT',
        version: v1.version + 1,
        layoutVersion: 2,
        body: 'Contrato {{documento.folio}}',
        isActive: true,
        activeKind: 'CONTRACT',
      },
    })
  }
  return v1
}

async function restoreContractV1(v1Id: string) {
  await resetScheduling()
  await prisma.documentTemplate.updateMany({
    where: { kind: 'CONTRACT', layoutVersion: 2 },
    data: { isActive: false, activeKind: null },
  })
  await prisma.documentTemplate.update({
    where: { id: v1Id },
    data: { isActive: true, activeKind: 'CONTRACT' },
  })
}

async function eventWithLines() {
  const venue = await seedVenue({ name: 'Salón Jardín' })
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
  const line = (kind: 'BASE' | 'PACKAGE' | 'SERVICE' | 'DISCOUNT', d: string, cents: bigint) =>
    prisma.eventLine.create({
      data: { eventId: event.id, kind, description: d, unitAmount: cents, amount: cents },
    })
  await line('BASE', 'Renta del salón', 1_000_000n)
  await line('PACKAGE', 'Paquete Plata', 500_000n)
  await line('SERVICE', 'Mesa de dulces', 200_000n)
  await line('DISCOUNT', 'Cortesía', -100_000n)
  return event
}

describe('foto v2 del contrato (R8, R9)', () => {
  let v1Id: string | null = null
  beforeEach(async () => {
    await resetScheduling()
    // Deja la v1 activa aunque una corrida anterior haya muerto a medias.
    const v1 = await prisma.documentTemplate.findFirstOrThrow({
      where: { kind: 'CONTRACT', layoutVersion: 1 },
    })
    await restoreContractV1(v1.id)
  })
  afterEach(async () => {
    if (v1Id) await restoreContractV1(v1Id)
    v1Id = null
  })

  it('con plantilla v1 activa la foto es v1: sin tipo de línea ni abonos', async () => {
    const event = await eventWithLines()
    await registerPayment(owner, event.id, pay('4500.00'))
    const [doc] = await prisma.issuedDocument.findMany({
      where: { eventId: event.id, kind: 'CONTRACT' },
    })
    const raw = doc!.dataSnapshot as Record<string, unknown>
    expect(raw.snapshotVersion).toBe(1)
    expect(raw).not.toHaveProperty('payments')
    for (const l of raw.lines as Record<string, unknown>[]) expect(l).not.toHaveProperty('kind')
    expect(doc!.layoutVersion).toBe(1)
  })

  it('con plantilla v2 activa: snapshotVersion 2, kind por línea y abonos POSTED en orden', async () => {
    const event = await eventWithLines()
    v1Id = (await activateContractV2()).id
    await registerPayment(owner, event.id, pay('4500.00', 'SPEI 1'))
    // Un abono con fecha anterior al primero, creado después: el orden es por fecha, no por captura.
    await prisma.payment.create({
      data: {
        eventId: event.id,
        amount: 100_000n,
        method: 'CASH',
        paidAt: new Date('2026-10-10T20:00:00Z'),
        registeredById: 'u-owner',
      },
    })
    const reversed = await registerPayment(owner, event.id, pay('300.00', 'ERR'))
    await reversePayment(owner, reversed.paymentId, {
      idempotencyKey: randomUUID(),
      reason: 'Error',
    })
    await prisma.payment.create({
      data: {
        eventId: event.id,
        amount: 50_000n,
        method: 'CASH',
        paidAt: new Date(),
        registeredById: 'u-owner',
        status: 'PENDING_REVIEW',
      },
    })
    await prisma.payment.create({
      data: {
        eventId: event.id,
        amount: 70_000n,
        method: 'CASH',
        paidAt: new Date(),
        registeredById: 'u-owner',
        status: 'REJECTED',
      },
    })
    await reissueContract(owner, event.id, { idempotencyKey: randomUUID(), reason: 'Ajuste' })
    const docs = await prisma.issuedDocument.findMany({
      where: { eventId: event.id, kind: 'CONTRACT' },
      orderBy: { issuedAt: 'desc' },
    })
    const doc = docs[0]!
    expect(doc.layoutVersion).toBe(2)
    const snap = parseSnapshot(doc.dataSnapshot)
    expect(snap.snapshotVersion).toBe(2)
    // Con paquete, el importe libre (`BASE`) se guarda como extra (DCM-RN-26).
    expect(snap.lines.map((l) => l.kind)).toEqual(['SERVICE', 'PACKAGE', 'SERVICE', 'DISCOUNT'])
    if (snap.kind !== 'CONTRACT') throw new Error('no es contrato')
    expect(snap.payments?.map((p) => [p.concept, p.amount])).toEqual([
      ['Efectivo', '100000'],
      ['Efectivo · SPEI 1', '450000'],
    ])
    expect(snap.payments?.[0]?.dateLabel).toBe('10 oct 2026')
    const ctx = { snapshot: snap, folio: doc.folio }
    expect(MARKERS['saldo.paquete']!(ctx)).toBe('$5,000.00')
    expect(MARKERS['saldo.extras']!(ctx)).toBe('$12,000.00')
    expect(MARKERS['saldo.descuentos']!(ctx)).toBe('$1,000.00')
    expect(MARKERS['evento.paquete']!(ctx)).toBe('Paquete Plata')
  })

  it('el importe libre agregado después entra solo en la versión nueva del contrato (CA-6)', async () => {
    const venue = await seedVenue({ name: 'Salón Jardín' })
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    const line = (kind: 'BASE' | 'PACKAGE', description: string, cents: bigint) =>
      prisma.eventLine.create({
        data: { eventId: event.id, kind, description, unitAmount: cents, amount: cents },
      })
    await line('PACKAGE', 'Paquete Plata', 500_000n)
    v1Id = (await activateContractV2()).id
    // El abono confirma el evento y emite el primer contrato.
    await registerPayment(owner, event.id, pay('4500.00'))
    const where = { eventId: event.id, kind: 'CONTRACT' as const }
    const first = await prisma.issuedDocument.findFirstOrThrow({ where })

    await line('BASE', 'Hora adicional', 150_000n)
    await reissueContract(owner, event.id, { idempotencyKey: randomUUID(), reason: 'Extra' })

    const kept = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: first.id } })
    expect(kept.dataSnapshot).toEqual(first.dataSnapshot)
    const next = await prisma.issuedDocument.findFirstOrThrow({
      where: { ...where, supersedesId: first.id },
    })
    expect(parseSnapshot(next.dataSnapshot).lines.map((l) => [l.description, l.kind])).toEqual([
      ['Paquete Plata', 'PACKAGE'],
      ['Hora adicional', 'SERVICE'],
    ])
  })
})
