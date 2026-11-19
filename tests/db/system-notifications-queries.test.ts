import { prerender } from 'react-dom/static'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AvisosDelGrupoPage from '@/app/(app)/mensajes/avisos-del-grupo/page'
import type { Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import type { PlanName } from '@/lib/plan'
import { systemNotificationsQueries } from '@/modules/system-notifications/queries'
import { owner, resetScheduling, sellerOf } from '../helpers/scheduling-seed'

const session = vi.hoisted(() => ({ ctx: null as Ctx | null }))
vi.mock('@/lib/authz/server', () => ({
  requireCtx: async () => {
    if (!session.ctx) throw new Error('sin sesión de prueba')
    return session.ctx
  },
  getCtx: async () => session.ctx,
}))

// Mismo mecanismo que `plan-gates.test.ts`: el plan activo se cambia sin reimportar `env`.
const active = { name: 'max' as PlanName }
vi.mock('@/lib/plan', async () => {
  const actual = await vi.importActual<typeof import('@/lib/plan')>('@/lib/plan')
  return {
    ...actual,
    currentPlan: () =>
      actual.resolvePlan(
        active.name === 'starter'
          ? { PLAN: 'starter', MAX_VENUES: 1, MAX_USERS: 3 }
          : active.name === 'plus'
            ? { PLAN: 'plus', MAX_VENUES: 3, MAX_USERS: 8 }
            : { PLAN: 'max', MAX_VENUES: 5, MAX_USERS: 20 },
      ),
  }
})

const payload = {
  kind: 'expense.registered',
  actor: 'Laura',
  concept: 'Renta de sillas',
  amount: '85000',
  event: null,
}

async function insert(n: number, extra: { status?: 'SENT' | 'FAILED'; error?: string } = {}) {
  return prisma.systemNotification.create({
    data: {
      kind: 'expense.registered',
      payload,
      dedupeKey: `q:${n}`,
      providerIdempotencyKey: `k:${n}`,
      status: extra.status ?? 'PENDING',
      lastErrorDetail: extra.error ?? null,
      // Cada fila un minuto después de la anterior: el orden no depende del reloj de la prueba.
      createdAt: new Date(Date.UTC(2026, 10, 19, 12, n)),
    },
  })
}

describe('systemNotificationsQueries.recent (spec §9, §10)', () => {
  beforeEach(async () => {
    active.name = 'max'
    await resetScheduling()
    await prisma.$executeRawUnsafe('ALTER TABLE system_notifications DISABLE TRIGGER USER')
    await prisma.$executeRawUnsafe('DELETE FROM system_notifications')
    await prisma.$executeRawUnsafe('ALTER TABLE system_notifications ENABLE TRIGGER USER')
  })

  it('devuelve los avisos del más nuevo al más viejo, con el texto y la causa', async () => {
    const a = await insert(1)
    const b = await insert(2, { status: 'FAILED', error: 'sin grupo configurado' })
    const c = await insert(3)
    const rows = await systemNotificationsQueries.recent(owner)
    expect(rows.map((r) => r.id)).toEqual([c.id, b.id, a.id])
    expect(rows[1]).toMatchObject({
      kind: 'expense.registered',
      status: 'FAILED',
      lastErrorDetail: 'sin grupo configurado',
      renderedBody: null,
    })
  })

  it('devuelve como máximo 50 por omisión y respeta el tope que se pida', async () => {
    await prisma.systemNotification.createMany({
      data: Array.from({ length: 60 }, (_, i) => ({
        kind: 'expense.registered',
        payload,
        dedupeKey: `m:${i}`,
        providerIdempotencyKey: `mk:${i}`,
        createdAt: new Date(Date.UTC(2026, 10, 19, 12, 0, i)),
      })),
    })
    const rows = await systemNotificationsQueries.recent(owner)
    expect(rows).toHaveLength(50)
    expect(rows[0]!.createdAt.getTime()).toBeGreaterThan(rows[49]!.createdAt.getTime())
    expect(await systemNotificationsQueries.recent(owner, 5)).toHaveLength(5)
  })

  it('un contexto sin message.manage lanza ForbiddenError', async () => {
    await insert(1)
    await expect(systemNotificationsQueries.recent(sellerOf())).rejects.toBeInstanceOf(
      ForbiddenError,
    )
  })

  it('con un plan sin WhatsApp lanza', async () => {
    await insert(1)
    active.name = 'starter'
    await expect(systemNotificationsQueries.recent(owner)).rejects.toBeInstanceOf(ForbiddenError)
  })
})

async function htmlOf(node: ReactNode): Promise<string> {
  const { prelude } = await prerender(node)
  const reader = prelude.getReader()
  const chunks: Uint8Array[] = []
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (value) chunks.push(value)
  }
  return Buffer.concat(chunks).toString('utf8')
}

const isNotFound = (e: unknown) =>
  (e as { digest?: string }).digest?.startsWith('NEXT_HTTP_ERROR_FALLBACK;404') ?? false

describe('pantalla Avisos del grupo (spec §9)', () => {
  const previousGroup = env.WHATSAPP_GROUP_ID
  beforeEach(async () => {
    active.name = 'max'
    session.ctx = owner
    await resetScheduling()
    await prisma.$executeRawUnsafe('ALTER TABLE system_notifications DISABLE TRIGGER USER')
    await prisma.$executeRawUnsafe('DELETE FROM system_notifications')
    await prisma.$executeRawUnsafe('ALTER TABLE system_notifications ENABLE TRIGGER USER')
  })
  afterEach(() => {
    env.WHATSAPP_GROUP_ID = previousGroup
  })

  it('sin grupo y sin avisos: solo el aviso informativo', async () => {
    env.WHATSAPP_GROUP_ID = undefined
    const html = await htmlOf(await AvisosDelGrupoPage())
    expect(html).toContain('Avisos del grupo')
    expect(html).toContain('El operador aún no configuró el grupo de avisos.')
    expect(html).not.toContain('Todavía no hay avisos del grupo')
  })

  it('con grupo y sin avisos: el vacío', async () => {
    env.WHATSAPP_GROUP_ID = '120363430624584328@g.us'
    const html = await htmlOf(await AvisosDelGrupoPage())
    expect(html).toContain('Todavía no hay avisos del grupo')
    expect(html).not.toContain('El operador aún no configuró')
  })

  it('con avisos: tipo, estado en texto, texto y causa de la falla', async () => {
    env.WHATSAPP_GROUP_ID = '120363430624584328@g.us'
    await insert(1, { status: 'FAILED', error: 'Green API: el grupo no existe' })
    const html = await htmlOf(await AvisosDelGrupoPage())
    expect(html).toContain('Gasto registrado')
    expect(html).toContain('Falló')
    expect(html).toContain('Texto del aviso')
    expect(html).toContain('Renta de sillas')
    expect(html).toContain('No se pudo enviar: Green API: el grupo no existe')
  })

  it('sin grupo pero con avisos viejos: el aviso y la lista (§11)', async () => {
    env.WHATSAPP_GROUP_ID = undefined
    await insert(1)
    const html = await htmlOf(await AvisosDelGrupoPage())
    expect(html).toContain('El operador aún no configuró el grupo de avisos.')
    expect(html).toContain('Gasto registrado')
  })

  it('un Vendedor y un plan sin WhatsApp no la ven (404)', async () => {
    session.ctx = sellerOf()
    await expect(AvisosDelGrupoPage()).rejects.toSatisfy(isNotFound)
    session.ctx = owner
    active.name = 'starter'
    await expect(AvisosDelGrupoPage()).rejects.toSatisfy(isNotFound)
  })
})
