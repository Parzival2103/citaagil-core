import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { leerCarpeta } from '@/import/archivos'
import { leerMapa } from '@/import/mapa'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { expensesService } from '@/modules/expenses/service'
import { importsQueries } from '@/modules/imports/queries'
import { instantToLocal } from '@/lib/time'
import { expireHoldIfDue } from '@/usecases/expire-hold'
import { importRun, ImportGuardError } from '@/usecases/import-run'
import { registerPayment } from '@/usecases/register-payment'
import { acceptPayment } from '@/usecases/accept-payment'
import { withPgClient } from '../helpers/db'
import { fixtureImport, MAPA_PRUEBA } from '../helpers/import-fixture'
import { owner, resetScheduling, seedEvent, seedVenue, TZ } from '../helpers/scheduling-seed'

const sys = systemCtx('cli:import', 'ana')
const mapa = leerMapa(MAPA_PRUEBA)
const hoy = () => instantToLocal(new Date(), TZ).date

async function preparar() {
  await resetScheduling()
  await prisma.company.update({
    where: { id: 1 },
    data: { onboardingConfirmedAt: new Date(), timeZone: TZ },
  })
  await prisma.user.update({ where: { id: 'u-seller' }, data: { defaultCommissionBps: 1000 } })
  const venue = await seedVenue({ name: 'Salón Jardín' })
  const tablas = await leerCarpeta(await fixtureImport(hoy()), mapa)
  return { venue, tablas }
}
const filasNuevas = async () => ({
  customers: await prisma.customer.count(),
  events: await prisma.event.count(),
  payments: await prisma.payment.count(),
  expenses: await prisma.expense.count(),
  audit: await prisma.auditLog.count(),
  records: await prisma.importRecord.count(),
  occupancies: await prisma.occupancy.count(),
})

describe('importRun (CA-28)', () => {
  beforeEach(async () => {
    await resetScheduling()
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('--dry-run reporta y no deja ninguna fila nueva', async () => {
    const { tablas } = await preparar()
    const antes = await filasNuevas()
    const r = await importRun(sys, { tablas, mapa, modo: 'dry-run' })
    expect(await filasNuevas()).toEqual(antes)
    expect(r.modo).toBe('dry-run')
    expect(r.conteos.eventos).toMatchObject({ leidas: 6, entran: 5, rechazadas: 1 })
    expect(r.conteos.abonos).toMatchObject({ entran: 5, omitidas: 1, rechazadas: 1 })
    expect(r.incidencias).toContainEqual(
      expect.objectContaining({ clave: 'E-CHOQUE', codigo: 'CHOQUE' }),
    )
  })

  it('--apply crea lo reportado con estados, ocupaciones y sin comisión ni documentos', async () => {
    const { tablas } = await preparar()
    const simulado = await importRun(sys, { tablas, mapa, modo: 'dry-run' })
    const r = await importRun(sys, { tablas, mapa, modo: 'apply' })
    expect(r.conteos).toEqual(simulado.conteos)
    // CA-28 «crea exactamente lo reportado», contra la base (antes estaba vacía de negocio).
    expect(await prisma.event.count()).toBe(r.conteos.eventos.entran)
    expect(await prisma.payment.count()).toBe(r.conteos.abonos.entran)
    expect(await prisma.expense.count()).toBe(r.conteos.gastos.entran)
    // En clientes, `entran` cuenta claves de origen (las fusionadas incluidas): cada una deja un
    // `import_record`, y los clientes creados son los `targetId` distintos entre ellos.
    const recClientes = await prisma.importRecord.findMany({ where: { entity: 'customer' } })
    expect(recClientes).toHaveLength(r.conteos.clientes.entran)
    expect(await prisma.customer.count()).toBe(new Set(recClientes.map((c) => c.targetId)).size)
    // I-02: exactamente una ocupación por evento HOLD/CONFIRMED/COMPLETED y ninguna para los demás.
    const todos = await prisma.event.findMany({
      select: { status: true, _count: { select: { occupancies: true } } },
    })
    for (const e of todos)
      expect(e._count.occupancies).toBe(
        ['HOLD', 'CONFIRMED', 'COMPLETED'].includes(e.status) ? 1 : 0,
      )
    expect(await prisma.occupancy.count()).toBe(
      todos.filter((e) => ['HOLD', 'CONFIRMED', 'COMPLETED'].includes(e.status)).length,
    )
    const ev = async (clave: string) => {
      const rec = await prisma.importRecord.findFirstOrThrow({
        where: { entity: 'event', sourceKey: clave },
      })
      return prisma.event.findUniqueOrThrow({
        where: { id: rec.targetId },
        include: { occupancies: true, payments: true },
      })
    }
    expect((await ev('E-PASADO')).status).toBe('COMPLETED')
    expect((await ev('E-PASADO')).occupancies).toHaveLength(1)
    expect((await ev('E-CONF')).status).toBe('CONFIRMED')
    expect((await ev('E-HOLD')).status).toBe('HOLD')
    const canc = await ev('E-CANC')
    expect(canc.status).toBe('CANCELLED')
    expect(canc.occupancies).toHaveLength(0)
    expect(canc.payments.map((p) => p.amount)).toEqual([100_000n])
    expect(canc.notes).toContain('Vendedor en el sistema anterior: Juan')
    expect((await ev('E-COT')).status).toBe('QUOTED')
    expect(await prisma.commissionEntry.count()).toBe(0)
    expect(await prisma.issuedDocument.count()).toBe(0)
    expect(
      (await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).timeZoneLockedAt,
    ).not.toBeNull()
    const sinTel = await prisma.customer.findFirstOrThrow({ where: { phone: '' } })
    expect(sinTel.notes).toContain('Importado sin teléfono')
    expect(await prisma.customer.count()).toBe(3) // C-DUP se fusionó con C-ANA
    const gCot = await prisma.importRecord.findFirstOrThrow({
      where: { entity: 'expense', sourceKey: 'G-COT' },
    })
    expect(
      (await prisma.expense.findUniqueOrThrow({ where: { id: gCot.targetId } })).eventId,
    ).toBeNull()
    const logs = await prisma.auditLog.findMany({ where: { action: { startsWith: 'import.' } } })
    expect(logs.every((l) => l.actorId === null && l.actorLabel === 'cli:import (ana)')).toBe(true)
    expect(logs.some((l) => l.action === 'import.run')).toBe(true)
  })

  it('el reporte no lleva nombres, teléfonos ni conceptos', async () => {
    const { tablas } = await preparar()
    const texto = JSON.stringify(await importRun(sys, { tablas, mapa, modo: 'dry-run' }))
    for (const s of ['Ana Prueba', '6640000001', 'Meseros', 'ana@ejemplo.test'])
      expect(texto).not.toContain(s)
  })

  it('repetir la carga no duplica nada', async () => {
    const { tablas } = await preparar()
    await importRun(sys, { tablas, mapa, modo: 'apply' })
    const antes = await filasNuevas()
    const r = await importRun(sys, { tablas, mapa, modo: 'apply' })
    const despues = await filasNuevas()
    expect({ ...despues, audit: 0 }).toEqual({ ...antes, audit: 0 })
    expect(despues.audit).toBe(antes.audit + 1) // solo el import.run
    expect(r.conteos.eventos.yaImportadas).toBe(5)
  })

  it('una segunda corrida con una clave nueva y el teléfono de un cliente ya importado no lo duplica', async () => {
    const { tablas } = await preparar()
    await importRun(sys, { tablas, mapa, modo: 'apply' })
    const clientes = await prisma.customer.count()
    const fila = {
      fila: 99,
      valores: { clave: 'C-NUEVA', nombre: 'Ana Otra Vez', telefono: '664 000 0001' },
    }
    await importRun(sys, {
      tablas: { ...tablas, clientes: [...(tablas.clientes ?? []), fila] },
      mapa,
      modo: 'apply',
    })
    expect(await prisma.customer.count()).toBe(clientes)
    const alias = await prisma.importRecord.findFirstOrThrow({
      where: { entity: 'customer', sourceKey: 'C-NUEVA' },
    })
    const ana = await prisma.importRecord.findFirstOrThrow({
      where: { entity: 'customer', sourceKey: 'C-ANA' },
    })
    expect(alias.targetId).toBe(ana.targetId)
  })

  it('con un evento capturado a mano, aborta sin cambios', async () => {
    const { venue, tablas } = await preparar()
    await seedEvent(venue.id)
    const antes = await filasNuevas()
    await expect(importRun(sys, { tablas, mapa, modo: 'apply' })).rejects.toThrow(ImportGuardError)
    expect(await filasNuevas()).toEqual(antes)
  })

  it('sin asistente terminado o con un correo inexistente, aborta', async () => {
    const { tablas } = await preparar()
    await prisma.company.update({ where: { id: 1 }, data: { onboardingConfirmedAt: null } })
    await expect(importRun(sys, { tablas, mapa, modo: 'apply' })).rejects.toThrow(ImportGuardError)
    await prisma.company.update({ where: { id: 1 }, data: { onboardingConfirmedAt: new Date() } })
    const otro = leerMapa({ ...MAPA_PRUEBA, usuarioPorDefecto: 'nadie@x.test' })
    await expect(importRun(sys, { tablas, mapa: otro, modo: 'apply' })).rejects.toThrow(
      ImportGuardError,
    )
  })

  it('un usuario no puede importar', async () => {
    const { tablas } = await preparar()
    await expect(importRun(owner, { tablas, mapa, modo: 'dry-run' })).rejects.toThrow()
  })

  it('después de importar: comisión desde la migración, HOLD que vence y abono por revisar', async () => {
    const { venue, tablas } = await preparar()
    await importRun(sys, { tablas, mapa, modo: 'apply' })
    const id = async (entity: string, clave: string) =>
      (await prisma.importRecord.findFirstOrThrow({ where: { entity, sourceKey: clave } })).targetId
    // E-CONF: contratado 10 000, 3 000 importados sin comisión. Un abono nuevo de 2 000 en la app devenga sobre 2 000.
    const adminCtx = {
      actor: { kind: 'user' as const, id: 'u-admin', role: 'ADMIN' as const, name: 'Admin' },
      venueIds: [venue.id],
    }
    await registerPayment(adminCtx, await id('event', 'E-CONF'), {
      idempotencyKey: randomUUID(),
      amount: '2000.00',
      method: 'CASH',
    })
    const acc = await prisma.commissionEntry.findFirstOrThrow({ where: { kind: 'ACCRUAL' } })
    expect(acc).toMatchObject({
      baseAmount: 200_000n,
      amount: 20_000n,
      beneficiaryUserId: 'u-seller',
    })
    // E-HOLD tiene un abono por revisar (no cuenta como cobrado). Al aceptarlo, la app lo trata como cualquier otro.
    await acceptPayment(adminCtx, await id('payment', 'A-REV'), { idempotencyKey: randomUUID() })
    expect(
      (await prisma.payment.findUniqueOrThrow({ where: { id: await id('payment', 'A-REV') } }))
        .status,
    ).toBe('POSTED')
  })

  it('un HOLD importado sin abono vence con expireHoldIfDue', async () => {
    const { tablas } = await preparar()
    const sinRev = {
      ...tablas,
      abonos: (tablas.abonos ?? []).filter((f) => f.valores.clave !== 'A-REV'),
    }
    await importRun(sys, { tablas: sinRev, mapa, modo: 'apply' })
    const hold = await prisma.importRecord.findFirstOrThrow({
      where: { entity: 'event', sourceKey: 'E-HOLD' },
    })
    await prisma.event.update({
      where: { id: hold.targetId },
      data: { holdExpiresAt: new Date(Date.now() - 60_000) },
    })
    await expireHoldIfDue(systemCtx('worker:holds.expire'), hold.targetId)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: hold.targetId } })).status).toBe(
      'EXPIRED',
    )
  })

  it('un error inesperado revierte la corrida entera y el reporte lo dice sin el texto del error', async () => {
    const { tablas } = await preparar()
    const antes = await filasNuevas()
    vi.spyOn(expensesService, 'register').mockRejectedValueOnce(
      Object.assign(new Error('fallo con Meseros'), { code: '23514' }),
    )
    const r = await importRun(sys, { tablas, mapa, modo: 'apply' })
    expect(await filasNuevas()).toEqual(antes)
    expect(r.error).toContain('23514')
    expect(r.error).not.toContain('Meseros')
    // Nada entró: el reporte no muestra el plan como si hubiera entrado, pero conserva las incidencias.
    for (const c of Object.values(r.conteos)) expect(c.entran).toBe(0)
    expect(r.eventosPorEstado).toEqual({})
    expect(r.totales.contratado).toBe('0.00')
    expect(r.incidencias).toContainEqual(
      expect.objectContaining({ clave: 'E-CHOQUE', codigo: 'CHOQUE' }),
    )
  })

  it('con otra corrida en curso, aborta sin esperar y sin cambios', async () => {
    const { tablas } = await preparar()
    const antes = await filasNuevas()
    await withPgClient(async (c) => {
      await c.query('BEGIN')
      await c.query("SELECT pg_advisory_xact_lock(hashtext('import'))")
      try {
        await expect(importRun(sys, { tablas, mapa, modo: 'apply' })).rejects.toThrow(
          ImportGuardError,
        )
      } finally {
        await c.query('ROLLBACK')
      }
    })
    expect(await filasNuevas()).toEqual(antes)
  })

  it('si otra corrida escribió entre la lectura y el candado, aborta sin cambios', async () => {
    const { tablas } = await preparar()
    // Costura: tras la lectura real de `contexto()`, otra corrida «termina» y deja un registro.
    const real = importsQueries.previous.bind(importsQueries)
    vi.spyOn(importsQueries, 'previous').mockImplementationOnce(async (db, sistema) => {
      const m = await real(db, sistema)
      await prisma.importRecord.create({
        data: {
          sourceSystem: sistema,
          entity: 'customer',
          sourceKey: 'C-OTRA',
          targetId: 'x',
          runId: 'otra',
          contentHash: 'h',
        },
      })
      return m
    })
    const antes = { ...(await filasNuevas()), records: 1 }
    await expect(importRun(sys, { tablas, mapa, modo: 'apply' })).rejects.toThrow(
      'Otra corrida cambió lo importado',
    )
    expect(await filasNuevas()).toEqual(antes)
  })
})
