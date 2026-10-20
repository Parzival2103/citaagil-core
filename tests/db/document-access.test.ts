import { rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { sha256 } from '@/modules/documents/domain/hash'
import { openDocument, retryRender } from '@/usecases/document-access'
import { RENDER_ACTOR, renderDocument } from '@/usecases/render-document'
import { renderJobs, seedPaidReceipt } from '../helpers/documents-seed'
import { withPgClient } from '../helpers/db'
import { owner, resetScheduling, sellerOf } from '../helpers/scheduling-seed'

const sys = systemCtx(RENDER_ACTOR)

async function readyReceipt() {
  const seeded = await seedPaidReceipt()
  await renderDocument(sys, seeded.doc.id)
  const doc = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: seeded.doc.id } })
  return { ...seeded, doc, file: path.join(env.FILES_DIR, doc.pdfPath!) }
}

describe('descarga y reintento de documentos (§8.2, CA-20, CA-1)', () => {
  beforeEach(resetScheduling)

  it('READY: entrega el PDF con su nombre', async () => {
    const { doc } = await readyReceipt()
    const result = await openDocument(owner, doc.id)
    expect(result.kind).toBe('file')
    if (result.kind !== 'file') return
    expect(result.filename).toBe(`Recibo ${doc.folio}.pdf`)
    expect(sha256(result.bytes)).toBe(doc.contentHash)
  })

  it('CA-20: archivo borrado → MISSING, se encola y el re-render da el mismo hash', async () => {
    const { doc, file } = await readyReceipt()
    await rm(file)
    expect(await openDocument(owner, doc.id)).toEqual({ kind: 'regenerating' })
    expect(await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } })).toMatchObject({
      renderStatus: 'MISSING',
      renderAttempts: 0,
    })
    expect(await renderJobs(doc.id)).toBeGreaterThanOrEqual(1)
    expect(await renderDocument(sys, doc.id)).toBe('READY')
    const again = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } })
    expect(again.contentHash).toBe(doc.contentHash)
    const audit = await prisma.auditLog.findMany({ where: { entity: 'IssuedDocument', entityId: doc.id } })
    expect(audit.map((a) => a.action)).toEqual(['document.issue', 'document.missing'])
  })

  it('CA-20: archivo alterado → MISSING', async () => {
    const { doc, file } = await readyReceipt()
    await writeFile(file, 'no es el PDF original')
    expect(await openDocument(owner, doc.id)).toEqual({ kind: 'regenerating' })
    expect(
      (await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } })).renderStatus,
    ).toBe('MISSING')
  })

  it('PENDING → generando; FAILED → fallido', async () => {
    const { doc } = await seedPaidReceipt()
    expect(await openDocument(owner, doc.id)).toEqual({ kind: 'generating' })
    await withPgClient((c) =>
      c.query(`UPDATE issued_documents SET render_status = 'FAILED', render_attempts = 4 WHERE id = $1`, [doc.id]),
    )
    expect(await openDocument(owner, doc.id)).toEqual({ kind: 'failed' })
  })

  it('Reintentar: FAILED → PENDING con cuatro intentos nuevos; READY no cambia', async () => {
    const { doc } = await seedPaidReceipt()
    await withPgClient((c) =>
      c.query(
        `UPDATE issued_documents SET render_status = 'FAILED', render_attempts = 4, last_render_error = 'x' WHERE id = $1`,
        [doc.id],
      ),
    )
    const { venueId } = await prisma.event.findUniqueOrThrow({ where: { id: doc.eventId } })
    expect(await retryRender(sellerOf(venueId), doc.id)).toMatchObject({
      documentId: doc.id,
      requeued: true,
    })
    expect(await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } })).toMatchObject({
      renderStatus: 'PENDING',
      renderAttempts: 0,
      lastRenderError: null,
    })
    await renderDocument(sys, doc.id)
    expect(await retryRender(owner, doc.id)).toMatchObject({ requeued: false })
  })

  it('CA-1 / D-20: fuera de alcance responde igual que un id inexistente (404)', async () => {
    const a = await seedPaidReceipt({ venueName: 'Salón A' })
    const b = await readyReceipt()
    const sellerA = sellerOf(a.venue.id)
    const missing = { code: 'NOT_FOUND', message: 'Documento no encontrado' }
    await expect(openDocument(sellerA, b.doc.id)).rejects.toMatchObject(missing)
    await expect(retryRender(sellerA, b.doc.id)).rejects.toMatchObject(missing)
    await expect(openDocument(sellerA, 'no-existe')).rejects.toMatchObject(missing)
    await expect(retryRender(sellerA, 'no-existe')).rejects.toMatchObject(missing)
    // Y sin efectos: el documento ajeno sigue READY y sin auditoría nueva.
    expect((await prisma.issuedDocument.findUniqueOrThrow({ where: { id: b.doc.id } })).renderStatus).toBe(
      'READY',
    )
    expect(
      await prisma.auditLog.count({ where: { entity: 'IssuedDocument', entityId: b.doc.id } }),
    ).toBe(1)
  })

  it('decisión 5: con el módulo apagado no se descarga ni se reintenta', async () => {
    const { doc } = await readyReceipt()
    await prisma.settings.update({
      where: { id: 1 },
      data: { enabledModules: { commissions: true, expenses: true, notifications: true, documents: false } },
    })
    await expect(openDocument(owner, doc.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(retryRender(owner, doc.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})
