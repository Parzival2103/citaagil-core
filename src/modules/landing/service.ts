import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx, type Prisma } from '@/lib/db'
import { audit } from '@/modules/audit/service'
import { idsUsados } from './photos'
import type { LandingContent } from './schemas'

export const landingService = {
  async publish(ctx: Ctx, content: LandingContent): Promise<void> {
    authorize(ctx, 'system.landing')
    await withTx(async (tx) => {
      const data = {
        schemaVersion: 1,
        content: content as unknown as Prisma.InputJsonValue,
        publishedAt: new Date(),
      }
      await tx.landing.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'landing.publish',
        entity: 'Landing',
        entityId: '1',
        after: {
          version: 1,
          fotos: [...idsUsados(content)],
          salones: content.salones.map((s) => s.venueId),
        },
      })
    })
  },
  async unpublish(ctx: Ctx): Promise<void> {
    authorize(ctx, 'system.landing')
    await withTx(async (tx) => {
      await tx.landing.updateMany({ where: { id: 1 }, data: { publishedAt: null } })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'landing.unpublish',
        entity: 'Landing',
        entityId: '1',
      })
    })
  },
}
