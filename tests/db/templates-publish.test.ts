import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma, withTx } from '@/lib/db'
import type { PlanName } from '@/lib/plan'
import { documentsService } from '@/modules/documents/service'
import { RENDER_ACTOR, renderDocument } from '@/usecases/render-document'
import { registerPayment } from '@/usecases/register-payment'
import { withPgClient } from '../helpers/db'
import { owner, resetScheduling, seedHeldEvent, seedVenue } from '../helpers/scheduling-seed'
import { restoreV1Templates } from '../helpers/template-state'

const active = { name: 'max' as PlanName }
vi.mock('@/lib/plan', async () => {
  const actual = await vi.importActual<typeof import('@/lib/plan')>('@/lib/plan')
  return {
    ...actual,
    currentPlan: () =>
      actual.resolvePlan(
        active.name === 'starter'
          ? { PLAN: 'starter', MAX_VENUES: 1, MAX_USERS: 3 }
          : { PLAN: 'max', MAX_VENUES: 5, MAX_USERS: 20 },
      ),
  }
})

const sys = systemCtx('cli:templates', 'ana')
const render = systemCtx(RENDER_ACTOR)
const EJEMPLO = 'scripts/ops/consola/plantillas-ejemplo/contrato'

async function example() {
  return {
    body: await readFile(path.join(EJEMPLO, 'plantilla.txt'), 'utf8'),
    data: await readFile(path.join(EJEMPLO, 'datos.json'), 'utf8'),
  }
}

const publish = async (kind: 'CONTRACT' | 'RECEIPT' | 'STATEMENT' = 'CONTRACT') =>
  withTx(async (tx) => documentsService.publishTemplate(tx, sys, { kind, ...(await example()) }))

async function contractEvent() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
  await prisma.eventLine.create({
    data: {
      eventId: event.id,
      kind: 'BASE',
      description: 'Renta',
      unitAmount: 1_500_000n,
      amount: 1_500_000n,
    },
  })
  return event
}

const pay = (amount: string) => ({ idempotencyKey: randomUUID(), amount, method: 'CASH' as const })

describe('publicar plantillas (§4, CA 2, CA 6)', () => {
  beforeEach(async () => {
    active.name = 'max'
    await resetScheduling()
    await restoreV1Templates()
  })
  afterEach(async () => {
    active.name = 'max'
    await resetScheduling()
    await restoreV1Templates()
  })

  it('crea max+1 con layout 2, deja una sola activa y audita', async () => {
    const before = await prisma.documentTemplate.aggregate({
      where: { kind: 'CONTRACT' },
      _max: { version: true },
    })
    const old = await prisma.documentTemplate.findFirstOrThrow({
      where: { kind: 'CONTRACT', isActive: true },
    })
    const r = await publish()
    expect(r.version).toBe((before._max.version ?? 0) + 1)
    const rows = await prisma.documentTemplate.findMany({ where: { kind: 'CONTRACT' } })
    const actives = rows.filter((t) => t.isActive)
    expect(actives.map((t) => t.id)).toEqual([r.id])
    expect(actives[0]).toMatchObject({ layoutVersion: 2, activeKind: 'CONTRACT' })
    expect(actives[0]?.data).not.toBeNull()
    const prev = await prisma.documentTemplate.findUniqueOrThrow({ where: { id: old.id } })
    expect(prev).toMatchObject({ isActive: false, activeKind: null })
    const log = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'document.template.publish' },
    })
    expect(log).toMatchObject({
      entity: 'DocumentTemplate',
      entityId: r.id,
      actorLabel: expect.stringContaining('cli:templates') as unknown,
      after: { kind: 'CONTRACT', version: r.version, layoutVersion: 2 },
    })
    // Las otras plantillas no se tocan.
    expect(
      await prisma.documentTemplate.count({ where: { kind: 'RECEIPT', isActive: true } }),
    ).toBe(1)
  })

  it('una plantilla inválida se rechaza sin cambiar nada', async () => {
    const count = () => prisma.documentTemplate.count()
    const n = await count()
    const bad = await withTx((tx) =>
      documentsService.publishTemplate(tx, sys, {
        kind: 'CONTRACT',
        body: '{{variable.que.no.existe}}',
        data: '{"titulo":"X"}',
      }),
    ).catch((e: Error) => e)
    expect(bad).toBeInstanceOf(Error)
    expect((bad as Error).message).toContain('Línea 1')
    expect(await count()).toBe(n)
  })

  it('CA 6: en Starter se rechaza', async () => {
    const n = await prisma.documentTemplate.count()
    active.name = 'starter'
    await expect(publish()).rejects.toThrow('Tu plan no incluye documentos')
    expect(await prisma.documentTemplate.count()).toBe(n)
  })

  it('solo el sistema publica', async () => {
    await expect(
      withTx(async (tx) =>
        documentsService.publishTemplate(tx, owner, { kind: 'CONTRACT', ...(await example()) }),
      ),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('CA 2: lo emitido antes conserva plantilla y hash; lo nuevo usa la v2', async () => {
    const event = await contractEvent()
    await registerPayment(owner, event.id, pay('4500.00'))
    const first = await prisma.issuedDocument.findFirstOrThrow({
      where: { eventId: event.id, kind: 'CONTRACT' },
    })
    expect(await renderDocument(render, first.id)).toBe('READY')
    const ready = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: first.id } })

    const published = await publish()

    await withPgClient((c) =>
      c.query(`UPDATE issued_documents SET render_status = 'MISSING' WHERE id = $1`, [first.id]),
    )
    expect(await renderDocument(render, first.id)).toBe('READY')
    const again = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: first.id } })
    expect(again.templateId).toBe(ready.templateId)
    expect(again.templateId).not.toBe(published.id)
    expect(again.contentHash).toBe(ready.contentHash)
    expect(again.layoutVersion).toBe(1)

    const event2 = await contractEvent()
    await registerPayment(owner, event2.id, pay('4500.00'))
    const next = await prisma.issuedDocument.findFirstOrThrow({
      where: { eventId: event2.id, kind: 'CONTRACT' },
    })
    expect(next).toMatchObject({ templateId: published.id, layoutVersion: 2 })
    expect((next.dataSnapshot as { snapshotVersion: number }).snapshotVersion).toBe(2)
    expect(await renderDocument(render, next.id)).toBe('READY')
    const bytes = await readFile(path.join(env.FILES_DIR, `documents/${next.id}.pdf`))
    expect(bytes.subarray(0, 4).toString()).toBe('%PDF')
  })
})
