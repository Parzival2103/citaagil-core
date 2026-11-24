import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { NotFoundError, ValidationError } from '@/lib/errors'
import { assertArea, currentPlan } from '@/lib/plan'
import { audit } from '@/modules/audit/service'
import { catalogItemSchema, type CatalogItemInput } from './schemas'

function parse(raw: CatalogItemInput) {
  const r = catalogItemSchema.safeParse(raw)
  if (!r.success)
    throw new ValidationError(
      r.error.issues[0]?.message ?? 'Datos inválidos',
      String(r.error.issues[0]?.path[0] ?? ''),
    )
  return r.data
}

export const catalogService = {
  async createPackage(ctx: Ctx, raw: CatalogItemInput): Promise<{ id: string }> {
    authorize(ctx, 'catalog.manage')
    assertArea(currentPlan().name, 'catalog')
    const input = parse(raw)
    return withTx(async (tx) => {
      const row = await tx.package.create({ data: input })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'package.create',
        entity: 'Package',
        entityId: row.id,
        after: input,
      })
      return { id: row.id }
    })
  },
  async updatePackage(ctx: Ctx, id: string, raw: CatalogItemInput): Promise<void> {
    authorize(ctx, 'catalog.manage')
    assertArea(currentPlan().name, 'catalog')
    const input = parse(raw)
    await withTx(async (tx) => {
      const before = await tx.package.findUnique({ where: { id } })
      if (!before || before.archivedAt) throw new NotFoundError('Paquete')
      await tx.package.update({ where: { id }, data: input })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'package.update',
        entity: 'Package',
        entityId: id,
        before,
        after: input,
      })
    })
  },
  async archivePackage(ctx: Ctx, id: string): Promise<void> {
    authorize(ctx, 'catalog.manage')
    assertArea(currentPlan().name, 'catalog')
    await withTx(async (tx) => {
      const before = await tx.package.findUnique({ where: { id } })
      if (!before) throw new NotFoundError('Paquete')
      await tx.package.update({ where: { id }, data: { archivedAt: new Date() } })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'package.archive',
        entity: 'Package',
        entityId: id,
      })
    })
  },
  async createService(ctx: Ctx, raw: CatalogItemInput): Promise<{ id: string }> {
    authorize(ctx, 'catalog.manage')
    assertArea(currentPlan().name, 'catalog')
    const input = parse(raw)
    return withTx(async (tx) => {
      const row = await tx.service.create({ data: input })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'service.create',
        entity: 'Service',
        entityId: row.id,
        after: input,
      })
      return { id: row.id }
    })
  },
  async updateService(ctx: Ctx, id: string, raw: CatalogItemInput): Promise<void> {
    authorize(ctx, 'catalog.manage')
    assertArea(currentPlan().name, 'catalog')
    const input = parse(raw)
    await withTx(async (tx) => {
      const before = await tx.service.findUnique({ where: { id } })
      if (!before || before.archivedAt) throw new NotFoundError('Servicio')
      await tx.service.update({ where: { id }, data: input })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'service.update',
        entity: 'Service',
        entityId: id,
        before,
        after: input,
      })
    })
  },
  async archiveService(ctx: Ctx, id: string): Promise<void> {
    authorize(ctx, 'catalog.manage')
    assertArea(currentPlan().name, 'catalog')
    await withTx(async (tx) => {
      const before = await tx.service.findUnique({ where: { id } })
      if (!before) throw new NotFoundError('Servicio')
      await tx.service.update({ where: { id }, data: { archivedAt: new Date() } })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'service.archive',
        entity: 'Service',
        entityId: id,
      })
    })
  },
  async setPackagePublic(ctx: Ctx, id: string, isPublic: boolean): Promise<void> {
    authorize(ctx, 'catalog.manage')
    assertArea(currentPlan().name, 'catalog')
    await withTx(async (tx) => {
      const before = await tx.package.findUnique({ where: { id } })
      if (!before || before.archivedAt) throw new NotFoundError('Paquete')
      if (before.isPublic === isPublic) return
      await tx.package.update({ where: { id }, data: { isPublic } })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: isPublic ? 'package.publish' : 'package.unpublish',
        entity: 'Package',
        entityId: id,
        before: { isPublic: before.isPublic },
        after: { isPublic },
      })
    })
  },
  async setServicePublic(ctx: Ctx, id: string, isPublic: boolean): Promise<void> {
    authorize(ctx, 'catalog.manage')
    assertArea(currentPlan().name, 'catalog')
    await withTx(async (tx) => {
      const before = await tx.service.findUnique({ where: { id } })
      if (!before || before.archivedAt) throw new NotFoundError('Servicio')
      if (before.isPublic === isPublic) return
      await tx.service.update({ where: { id }, data: { isPublic } })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: isPublic ? 'service.publish' : 'service.unpublish',
        entity: 'Service',
        entityId: id,
        before: { isPublic: before.isPublic },
        after: { isPublic },
      })
    })
  },
}
