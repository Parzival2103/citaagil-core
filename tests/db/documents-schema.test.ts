import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { withPgClient } from '../helpers/db'
import { resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'

async function seedOriginalReceipt() {
  const venue = await seedVenue()
  const event = await seedEvent(venue.id, { status: 'HOLD' })
  const payment = await prisma.payment.create({
    data: {
      eventId: event.id,
      amount: 100_000n,
      method: 'CASH',
      paidAt: new Date(),
      registeredById: 'u-owner',
    },
  })
  const template = await prisma.documentTemplate.findFirstOrThrow({
    where: { kind: 'RECEIPT', isActive: true },
  })
  const base = {
    kind: 'RECEIPT' as const,
    eventId: event.id,
    paymentId: payment.id,
    templateId: template.id,
    templateVersion: template.version,
    layoutVersion: template.layoutVersion,
    dataSnapshot: { prueba: true },
    issuedById: 'u-owner',
  }
  const doc = await prisma.issuedDocument.create({
    data: { ...base, folio: 'R-900001', originalOf: `RECEIPT:${payment.id}` },
  })
  return { event, payment, base, doc }
}

describe('esquema de documentos (I-05, §8.2)', () => {
  beforeEach(resetScheduling)

  it('la migración siembra la v1 activa de los tres tipos y truncateAll la conserva', async () => {
    const active = await prisma.documentTemplate.findMany({
      where: { isActive: true },
      orderBy: { kind: 'asc' },
    })
    expect(active.map((t) => [t.kind, t.version, t.layoutVersion, t.activeKind])).toEqual([
      ['CONTRACT', 1, 1, 'CONTRACT'],
      ['RECEIPT', 1, 1, 'RECEIPT'],
      ['STATEMENT', 1, 1, 'STATEMENT'],
    ])
    for (const t of active) expect(t.body).toContain('{{')
  })

  it('una plantilla no se edita ni se borra, y solo hay una activa por tipo', async () => {
    const receipt = await prisma.documentTemplate.findFirstOrThrow({ where: { kind: 'RECEIPT' } })
    await withPgClient(async (c) => {
      await expect(
        c.query(`UPDATE document_templates SET body = 'otro' WHERE id = $1`, [receipt.id]),
      ).rejects.toThrow(/I-05/)
      await expect(
        c.query(`UPDATE document_templates SET id = gen_random_uuid()::text WHERE id = $1`, [
          receipt.id,
        ]),
      ).rejects.toThrow(/I-05/)
      await expect(
        c.query('DELETE FROM document_templates WHERE id = $1', [receipt.id]),
      ).rejects.toThrow(/I-05/)
      await c.query('BEGIN')
      await expect(
        c.query(
          `INSERT INTO document_templates (id, kind, version, layout_version, body, is_active, active_kind)
           VALUES (gen_random_uuid()::text, 'RECEIPT', 2, 1, 'x', true, 'RECEIPT')`,
        ),
      ).rejects.toThrow(/active_kind/)
      await c.query('ROLLBACK')
      await c.query('BEGIN')
      await expect(
        c.query(
          `INSERT INTO document_templates (id, kind, version, layout_version, body, is_active, active_kind)
           VALUES (gen_random_uuid()::text, 'RECEIPT', 2, 1, 'x', true, NULL)`,
        ),
      ).rejects.toThrow(/document_templates_active_kind_matches/)
      await c.query('ROLLBACK')
    })
  })

  it('el recibo exige pago; hay un solo original por pago y la versión nueva sí entra', async () => {
    const { payment, base, doc } = await seedOriginalReceipt()
    await expect(
      prisma.issuedDocument.create({
        data: { ...base, paymentId: null, folio: 'R-900002', originalOf: null },
      }),
    ).rejects.toThrow()
    await expect(
      prisma.issuedDocument.create({
        data: { ...base, folio: 'R-900003', originalOf: `RECEIPT:${payment.id}` },
      }),
    ).rejects.toThrow()
    // Un original sin `original_of` lo rechaza el CHECK: la unicidad no se puede saltar.
    await expect(
      prisma.issuedDocument.create({ data: { ...base, folio: 'R-900004', originalOf: null } }),
    ).rejects.toThrow()
    const v2 = await prisma.issuedDocument.create({
      data: { ...base, folio: 'R-900005', supersedesId: doc.id, originalOf: null },
    })
    expect(v2.supersedesId).toBe(doc.id)
    await expect(
      prisma.issuedDocument.create({
        data: { ...base, folio: 'R-900006', supersedesId: doc.id, originalOf: null },
      }),
    ).rejects.toThrow()
  })

  it('un contrato original por evento', async () => {
    const { event } = await seedOriginalReceipt()
    const contract = await prisma.documentTemplate.findFirstOrThrow({
      where: { kind: 'CONTRACT', isActive: true },
    })
    const data = {
      kind: 'CONTRACT' as const,
      eventId: event.id,
      templateId: contract.id,
      templateVersion: 1,
      layoutVersion: 1,
      dataSnapshot: {},
      issuedById: 'u-owner',
      originalOf: `CONTRACT:${event.id}`,
    }
    await prisma.issuedDocument.create({ data: { ...data, folio: 'C-900001' } })
    await expect(
      prisma.issuedDocument.create({ data: { ...data, folio: 'C-900002' } }),
    ).rejects.toThrow()
  })

  it('la parte emitida no cambia, el estado técnico sí, y nada se borra', async () => {
    const { doc } = await seedOriginalReceipt()
    await withPgClient(async (c) => {
      await expect(
        c.query(`UPDATE issued_documents SET folio = 'R-1' WHERE id = $1`, [doc.id]),
      ).rejects.toThrow(/I-05/)
      await expect(
        c.query(`UPDATE issued_documents SET id = gen_random_uuid()::text WHERE id = $1`, [doc.id]),
      ).rejects.toThrow(/I-05/)
      await expect(
        c.query(`UPDATE issued_documents SET data_snapshot = '{}'::jsonb WHERE id = $1`, [doc.id]),
      ).rejects.toThrow(/I-05/)
      await c.query(
        `UPDATE issued_documents SET render_status = 'READY', content_hash = 'abc',
           pdf_path = 'documents/x.pdf', ready_at = now(), render_attempts = 1 WHERE id = $1`,
        [doc.id],
      )
      await expect(c.query('DELETE FROM issued_documents WHERE id = $1', [doc.id])).rejects.toThrow(
        /I-05/,
      )
    })
    expect(
      (await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } })).renderStatus,
    ).toBe('READY')
  })

  it('folios por secuencia y contrato automático por defecto (O-02)', async () => {
    const rows = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT nextval('doc_folio_receipt_seq') AS n`
    expect(rows[0]!.n > 0n).toBe(true)
    const settings = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
    expect(settings.autoIssueContract).toBe(true)
  })
})
