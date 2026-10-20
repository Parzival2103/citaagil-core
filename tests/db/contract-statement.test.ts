import { randomUUID } from 'node:crypto'
import { rm } from 'node:fs/promises'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import { settingsService } from '@/modules/settings/service'
import { openDocument } from '@/usecases/document-access'
import { issueContract, reissueContract } from '@/usecases/issue-contract'
import { issueStatement } from '@/usecases/issue-statement'
import { registerPayment } from '@/usecases/register-payment'
import { registerRefund } from '@/usecases/register-refund'
import { RENDER_ACTOR, renderDocument } from '@/usecases/render-document'
import { reversePayment } from '@/usecases/reverse-payment'
import { voidRefund } from '@/usecases/void-refund'
import {
  adminOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const sys = systemCtx(RENDER_ACTOR)
const key = () => ({ idempotencyKey: randomUUID() })
const pay = (amount: string) => ({ idempotencyKey: randomUUID(), amount, method: 'CASH' as const })

/** Confirmado por anticipo (4 500.00 de 15 000.00) en su propio salón. */
async function confirmedEvent(venueName = 'Salón Jardín') {
  const venue = await seedVenue({ name: venueName })
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
  const line = await prisma.eventLine.create({
    data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_500_000n, amount: 1_500_000n },
  })
  await registerPayment(owner, event.id, pay('4500.00'))
  return { venue, event, line }
}

const contractsOf = (eventId: string) =>
  prisma.issuedDocument.findMany({ where: { eventId, kind: 'CONTRACT' }, orderBy: { issuedAt: 'asc' } })

describe('contrato: versión nueva (CA-6)', () => {
  beforeEach(resetScheduling)

  it('lo vivo cambia y el contrato no; la versión nueva sustituye y la anterior se sigue descargando', async () => {
    const { venue, event, line } = await confirmedEvent()
    const [v1] = await contractsOf(event.id)
    await renderDocument(sys, v1!.id)
    const ready = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: v1!.id } })

    // Cambia lo vivo: precio de catálogo y línea del evento.
    const pkg = await prisma.package.create({ data: { name: 'Boda', price: 4_000_000n } })
    await prisma.package.update({ where: { id: pkg.id }, data: { price: 4_500_000n } })
    await prisma.eventLine.update({ where: { id: line.id }, data: { unitAmount: 1_800_000n, amount: 1_800_000n } })

    const after = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: v1!.id } })
    expect(after.dataSnapshot).toEqual(ready.dataSnapshot)
    expect(after.templateVersion).toBe(1)
    // Re-render desde el snapshot: mismo hash (CA-6 + CA-20).
    await rm(path.join(env.FILES_DIR, ready.pdfPath!))
    expect(await openDocument(owner, v1!.id)).toEqual({ kind: 'regenerating' })
    await renderDocument(sys, v1!.id)
    expect((await prisma.issuedDocument.findUniqueOrThrow({ where: { id: v1!.id } })).contentHash).toBe(
      ready.contentHash,
    )

    const input = { ...key(), reason: 'Cambió el precio de la renta' }
    const v2 = await reissueContract(adminOf(venue.id), event.id, input)
    expect(await reissueContract(adminOf(venue.id), event.id, input)).toEqual(v2)
    const row = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: v2.documentId } })
    expect(row).toMatchObject({
      supersedesId: v1!.id,
      reason: 'Cambió el precio de la renta',
      originalOf: null,
      renderStatus: 'PENDING',
    })
    expect(row.folio).not.toBe(v1!.folio)
    const snapshot = parseSnapshot(row.dataSnapshot)
    const v1Snapshot = parseSnapshot(ready.dataSnapshot)
    expect(snapshot).toMatchObject({
      kind: 'CONTRACT',
      supersedes: { folio: v1!.folio, issuedAtLocal: v1Snapshot.issuedAtLocal },
    })
    expect(snapshot.balance.contracted).toBe('1800000')
    expect(await contractsOf(event.id)).toHaveLength(2)

    // v1 sigue descargable.
    const download = await openDocument(owner, v1!.id)
    expect(download.kind).toBe('file')

    // Una tercera versión sustituye a la vigente (v2), no a la original.
    const v3 = await reissueContract(owner, event.id, { ...key(), reason: 'Cambió el horario' })
    expect(
      (await prisma.issuedDocument.findUniqueOrThrow({ where: { id: v3.documentId } })).supersedesId,
    ).toBe(v2.documentId)
  })

  it('solo P/A, solo confirmado, con motivo y con contrato previo', async () => {
    const { venue, event } = await confirmedEvent()
    await expect(
      reissueContract(sellerOf(venue.id), event.id, { ...key(), reason: 'No puedo' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(reissueContract(owner, event.id, { ...key(), reason: '' })).rejects.toMatchObject({
      code: 'VALIDATION',
    })
    await prisma.event.update({ where: { id: event.id }, data: { status: 'COMPLETED' } })
    await expect(
      reissueContract(owner, event.id, { ...key(), reason: 'Ya pasó el evento' }),
    ).rejects.toMatchObject({ code: 'CONTRACT_NOT_ALLOWED_IN_STATE' })

    await settingsService.updateSettings(owner, { autoIssueContract: false })
    const other = await confirmedEvent('Salón Terraza')
    await expect(
      reissueContract(owner, other.event.id, { ...key(), reason: 'Sin contrato aún' }),
    ).rejects.toMatchObject({ code: 'CONTRACT_NOT_ISSUED' })
  })
})

describe('contrato manual si falta (§4.3)', () => {
  beforeEach(resetScheduling)

  it('V lo emite en confirmado sin contrato; una sola vez; también en realizado', async () => {
    await settingsService.updateSettings(owner, { autoIssueContract: false })
    const { venue, event } = await confirmedEvent()
    expect(await contractsOf(event.id)).toHaveLength(0)
    const input = key()
    const first = await issueContract(sellerOf(venue.id), event.id, input)
    expect(await issueContract(sellerOf(venue.id), event.id, input)).toEqual(first)
    expect(first.folio).toMatch(/^C-\d{6}$/)
    await expect(issueContract(owner, event.id, key())).rejects.toMatchObject({
      code: 'CONTRACT_ALREADY_ISSUED',
    })

    const done = await confirmedEvent('Salón Terraza')
    await prisma.event.update({ where: { id: done.event.id }, data: { status: 'COMPLETED' } })
    await expect(issueContract(owner, done.event.id, key())).resolves.toMatchObject({
      eventId: done.event.id,
    })
  })

  it('en apartado no se emite', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    await expect(issueContract(owner, event.id, key())).rejects.toMatchObject({
      code: 'CONTRACT_NOT_ALLOWED_IN_STATE',
    })
  })
})

describe('estado de cuenta (decisión 11)', () => {
  beforeEach(resetScheduling)

  it('movimientos con anulaciones; Σ = cobrado; misma clave, mismo documento', async () => {
    const { venue, event } = await confirmedEvent()
    const second = await registerPayment(owner, event.id, pay('1000.00'))
    await reversePayment(owner, second.paymentId, { ...key(), reason: 'Capturado dos veces' })
    const first = await prisma.payment.findFirstOrThrow({ where: { eventId: event.id, status: 'POSTED' } })
    const refund = await registerRefund(owner, first.id, {
      ...key(),
      amount: '500.00',
      method: 'CASH',
      reason: 'Ajuste',
    })
    await voidRefund(owner, refund.refundId, { ...key(), reason: 'No se entregó' })
    await registerRefund(owner, first.id, { ...key(), amount: '200.00', method: 'CASH', reason: 'Ajuste' })

    const input = key()
    const statement = await issueStatement(sellerOf(venue.id), event.id, input)
    expect(await issueStatement(sellerOf(venue.id), event.id, input)).toEqual(statement)
    expect(statement.folio).toMatch(/^E-\d{6}$/)
    const row = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: statement.documentId } })
    expect(row).toMatchObject({ kind: 'STATEMENT', originalOf: null, supersedesId: null })
    const snapshot = parseSnapshot(row.dataSnapshot)
    expect(snapshot.kind).toBe('STATEMENT')
    if (snapshot.kind !== 'STATEMENT') return
    expect(snapshot.movements.map((m) => m.concept)).toEqual([
      'Abono · Efectivo',
      'Abono · Efectivo',
      'Abono anulado',
      'Devolución',
      'Devolución anulada',
      'Devolución',
    ])
    const sum = snapshot.movements.reduce((total, m) => total + BigInt(m.amount), 0n)
    expect(sum).toBe(430_000n)
    expect(snapshot.balance.collected).toBe('430000')

    const another = await issueStatement(owner, event.id, key())
    expect(another.folio).not.toBe(statement.folio)
  })

  it('en cotizado sale sin movimientos; en borrador no se emite', async () => {
    const venue = await seedVenue()
    const quoted = await seedEvent(venue.id, { status: 'QUOTED' })
    const doc = await issueStatement(owner, quoted.id, key())
    const snapshot = parseSnapshot(
      (await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.documentId } })).dataSnapshot,
    )
    expect(snapshot.kind === 'STATEMENT' && snapshot.movements).toEqual([])
    const draft = await seedEvent(venue.id, { eventDate: '2030-04-01' })
    await expect(issueStatement(owner, draft.id, key())).rejects.toMatchObject({
      code: 'STATEMENT_NOT_ALLOWED_IN_STATE',
    })
  })
})

describe('alcance, sistema y módulo apagado (CA-1, CA-23, decisión 5)', () => {
  beforeEach(resetScheduling)

  it('fuera de alcance, actor de sistema o módulo apagado → Forbidden', async () => {
    const a = await confirmedEvent('Salón A')
    const b = await confirmedEvent('Salón B')
    const sellerA = sellerOf(a.venue.id)
    await expect(issueStatement(sellerA, b.event.id, key())).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(issueContract(sellerA, b.event.id, key())).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      reissueContract(adminOf(a.venue.id), b.event.id, { ...key(), reason: 'Fuera de alcance' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(issueStatement(systemCtx('worker:prueba'), a.event.id, key())).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })

    await prisma.settings.update({
      where: { id: 1 },
      data: { enabledModules: { commissions: true, expenses: true, notifications: true, documents: false } },
    })
    await expect(issueStatement(owner, a.event.id, key())).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      reissueContract(owner, a.event.id, { ...key(), reason: 'Módulo apagado' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})
