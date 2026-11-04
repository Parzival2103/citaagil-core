import { mkdtemp, readFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderPending } from '@/cli/commands/render-pending'
import { getBoss, QUEUES } from '@/jobs/boss'
import { systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { sha256 } from '@/modules/documents/domain/hash'
import {
  MAX_RENDER_ATTEMPTS,
  RENDER_ACTOR,
  renderDocument,
  writeFileAtomically,
} from '@/usecases/render-document'
import { seedPaidReceipt } from '../helpers/documents-seed'
import { withPgClient } from '../helpers/db'
import { owner, resetScheduling } from '../helpers/scheduling-seed'

const sys = systemCtx(RENDER_ACTOR)
const failing = () => Promise.reject(new Error('falla de prueba'))

describe('render de documentos (§8.2 fase 2, CA-20)', () => {
  beforeEach(resetScheduling)

  it('dos escrituras simultáneas del mismo PDF no se pisan el temporal', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'citaagil-pdf-'))
    const target = path.join(dir, 'doc.pdf')
    const a = Buffer.alloc(8 * 1024 * 1024, 'a')
    const b = Buffer.alloc(8 * 1024 * 1024, 'b')
    await Promise.all([writeFileAtomically(target, a), writeFileAtomically(target, b)])
    const final = await readFile(target)
    expect([sha256(a), sha256(b)]).toContain(sha256(final))
    expect(await readdir(dir)).toEqual(['doc.pdf'])
  })

  it('la cola existe con la política de §8.3', async () => {
    const queue = await (await getBoss()).getQueue(QUEUES.documentsRender)
    expect(queue).toMatchObject({ retryLimit: 3, expireInSeconds: 180 })
  })

  it('deja READY con archivo y hash; un documento listo no se reescribe', async () => {
    const { doc } = await seedPaidReceipt()
    expect(await renderDocument(sys, doc.id)).toBe('READY')
    const ready = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } })
    expect(ready).toMatchObject({
      renderStatus: 'READY',
      renderAttempts: 1,
      pdfPath: path.join('documents', `${doc.id}.pdf`),
      lastRenderError: null,
    })
    const bytes = await readFile(path.join(env.FILES_DIR, ready.pdfPath!))
    expect(bytes.subarray(0, 4).toString()).toBe('%PDF')
    expect(ready.contentHash).toBe(sha256(bytes))
    expect(await renderDocument(sys, doc.id)).toBe('ALREADY_READY')
    const again = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } })
    expect(again.readyAt).toEqual(ready.readyAt)
  })

  it('los tres primeros fallos se reintentan; el cuarto deja FAILED con el error', async () => {
    const { doc } = await seedPaidReceipt()
    for (let i = 1; i < MAX_RENDER_ATTEMPTS; i += 1) {
      await expect(renderDocument(sys, doc.id, failing)).rejects.toThrow('falla de prueba')
      expect(
        await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } }),
      ).toMatchObject({
        renderStatus: 'PENDING',
        renderAttempts: i,
        lastRenderError: 'falla de prueba',
      })
    }
    expect(await renderDocument(sys, doc.id, failing)).toBe('FAILED')
    expect(await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } })).toMatchObject({
      renderStatus: 'FAILED',
      renderAttempts: MAX_RENDER_ATTEMPTS,
      lastRenderError: 'falla de prueba',
    })
  })

  it('decisión 15: un re-render con otro hash guarda el nuevo y lo audita', async () => {
    const { doc } = await seedPaidReceipt()
    await renderDocument(sys, doc.id)
    await withPgClient((c) =>
      c.query(
        `UPDATE issued_documents SET render_status = 'MISSING', content_hash = repeat('0', 64) WHERE id = $1`,
        [doc.id],
      ),
    )
    expect(await renderDocument(sys, doc.id)).toBe('READY')
    const audit = await prisma.auditLog.findMany({
      where: { entity: 'IssuedDocument', entityId: doc.id },
    })
    expect(audit.map((a) => a.action)).toEqual(['document.issue', 'document.rerender_hash_changed'])
    expect(audit[1]?.actorLabel).toBe(RENDER_ACTOR)
  })

  it('§4.4: solo el sistema renderiza', async () => {
    const { doc } = await seedPaidReceipt()
    await expect(renderDocument(owner, doc.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('cli render-pending deja listos los pendientes con actor cli', async () => {
    const a = await seedPaidReceipt({ venueName: 'Salón A' })
    const b = await seedPaidReceipt({ venueName: 'Salón B' })
    expect(await renderPending({ operator: 'prueba' })).toEqual({ ready: 2, failed: 0 })
    for (const id of [a.doc.id, b.doc.id]) {
      expect((await prisma.issuedDocument.findUniqueOrThrow({ where: { id } })).renderStatus).toBe(
        'READY',
      )
    }
    expect(await renderPending({ operator: 'prueba' })).toEqual({ ready: 0, failed: 0 })
  })
})
