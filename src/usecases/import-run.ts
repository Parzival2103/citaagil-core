import { randomUUID } from 'node:crypto'
import { decidir, type Contexto, type Entidad, type PlanImport, type Ref } from '@/import/decidir'
import { normalizar } from '@/import/filas'
import type { Mapa } from '@/import/mapa'
import { armarReporte, type Reporte } from '@/import/reporte'
import { ImportGuardError, type Incidencia, type TablasCrudas } from '@/import/tipos'
import { leerImporte } from '@/import/valores'
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma, withTx, type Tx } from '@/lib/db'
import { pgErrorCode } from '@/lib/pg-error'
import { instantToLocal } from '@/lib/time'
import { audit } from '@/modules/audit/service'
import { customersService } from '@/modules/customers/service'
import { eventsService } from '@/modules/events/service'
import { expensesService } from '@/modules/expenses/service'
import { importsQueries } from '@/modules/imports/queries'
import { importsService } from '@/modules/imports/service'
import { paymentsService } from '@/modules/payments/service'
import { schedulingService } from '@/modules/scheduling/service'

export { ImportGuardError }
/** `--dry-run`: fuerza el rollback de la transacción después de armar el reporte (§5.4). */
class DryRun extends Error {
  constructor(readonly reporte: Reporte) {
    super('dry-run')
  }
}

export type ImportRunInput = {
  tablas: TablasCrudas
  mapa: Mapa
  modo: 'dry-run' | 'apply'
  runId?: string
  ahora?: Date
}

const leidas = (t: TablasCrudas): Record<Entidad, number> => ({
  clientes: t.clientes?.length ?? 0,
  eventos: t.eventos?.length ?? 0,
  abonos: t.abonos?.length ?? 0,
  gastos: t.gastos?.length ?? 0,
})

/** Suma de importes de abonos y gastos rechazados (no omitidos), cruzando incidencias con filas crudas. */
function rechazadosImporte(
  t: TablasCrudas,
  inc: Incidencia[],
  decimal: '.' | ',',
): { abonos: bigint; gastos: bigint } {
  const suma = (archivo: 'abonos' | 'gastos') => {
    const filas = new Set(
      inc.filter((i) => i.archivo === archivo && i.nivel === 'rechazo').map((i) => i.fila),
    )
    let s = 0n
    for (const f of t[archivo] ?? []) {
      if (!filas.has(f.fila)) continue
      try {
        s += leerImporte(f.valores.importe ?? '', decimal)
      } catch {
        /* importe ilegible: no suma */
      }
    }
    return s
  }
  return { abonos: suma('abonos'), gastos: suma('gastos') }
}

/** Lecturas y guardias 1 y 3 de §5.3, antes de abrir la transacción. */
async function contexto(mapa: Mapa, ahora: Date): Promise<Contexto> {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
  if (!company.onboardingConfirmedAt)
    throw new ImportGuardError('El asistente de la empresa no está terminado')
  const settings = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
  const venues = await prisma.venue.findMany({ where: { archivedAt: null } })
  const users = await prisma.user.findMany({
    where: { archivedAt: null },
    select: { id: true, email: true, defaultCommissionBps: true },
  })
  const salones = new Map(venues.map((v) => [v.name, v]))
  const usuarios = new Map(
    users.map((u) => [
      u.email.toLowerCase(),
      { id: u.id, defaultCommissionBps: u.defaultCommissionBps },
    ]),
  )
  for (const n of new Set(Object.values(mapa.salones))) {
    if (!salones.has(n))
      throw new ImportGuardError(`El salón «${n}» del mapa no existe o está archivado`)
  }
  for (const c of new Set([mapa.usuarioPorDefecto, ...Object.values(mapa.vendedores)])) {
    if (!usuarios.has(c))
      throw new ImportGuardError(`El usuario ${c} del mapa no existe o está archivado`)
  }
  const ocupadas = await prisma.$queryRaw<
    { venue_id: string; s: Date; e: Date; event_id: string | null }[]
  >`
    SELECT venue_id, lower(period) AS s, upper(period) AS e, event_id FROM occupancies`
  const previos = await importsQueries.previous(prisma, mapa.sistema)
  const idsPrevios = [...previos.entries()]
    .filter(([k]) => k.startsWith('event|'))
    .map(([, v]) => v.targetId)
  const evPrev = await prisma.event.findMany({
    where: { id: { in: idsPrevios } },
    select: { id: true, venueId: true, status: true, sellerId: true },
  })
  const idsClientes = [...previos.entries()]
    .filter(([k]) => k.startsWith('customer|'))
    .map(([, v]) => v.targetId)
  const cliPrev = await prisma.customer.findMany({
    where: { id: { in: idsClientes }, phone: { not: '' } },
    select: { id: true, phone: true },
  })
  return {
    ahora,
    hoy: instantToLocal(ahora, company.timeZone).date,
    timeZone: company.timeZone,
    holdHours: settings.holdHours,
    regla: {
      depositRuleType: settings.depositRuleType,
      depositRuleValue: settings.depositRuleValue,
    },
    salones,
    usuarios,
    // Etiquetas fijas: el motivo de un CHOQUE nunca lleva datos del cliente (§5.6).
    ocupadas: ocupadas.map((o) => ({
      venueId: o.venue_id,
      start: o.s,
      end: o.e,
      etiqueta: o.event_id ? 'un evento de una importación anterior' : 'un bloqueo',
    })),
    previos,
    eventosPrevios: new Map(
      evPrev.map((e) => [e.id, { venueId: e.venueId, status: e.status, sellerId: e.sellerId }]),
    ),
    clientesPrevios: new Map(cliPrev.map((c) => [c.phone, c.id])),
  }
}

/** Solo escrituras, fila a fila y en el orden de §4.1, con la `tx` de la corrida. */
async function escribir(
  tx: Tx,
  ctx: Ctx,
  plan: PlanImport,
  sistema: string,
  runId: string,
): Promise<void> {
  const rec = (
    entity: 'customer' | 'event' | 'payment' | 'expense',
    sourceKey: string,
    targetId: string,
    contentHash: string,
  ) =>
    importsService.record(tx, {
      sourceSystem: sistema,
      entity,
      sourceKey,
      targetId,
      runId,
      contentHash,
    })
  const idCliente = new Map<string, string>()
  for (const c of plan.clientes) {
    const { id } = await customersService.importInTx(tx, ctx, c.data, c.clave)
    idCliente.set(c.clave, id)
    await rec('customer', c.clave, id, c.hash)
    for (const a of c.alias) await rec('customer', a.clave, id, a.hash)
  }
  // Claves nuevas que se fusionaron con un cliente de una corrida anterior: solo su clave de origen.
  for (const a of plan.aliasPrevios) await rec('customer', a.clave, a.targetId, a.hash)
  const resolver = (r: Ref, ids: Map<string, string>) =>
    'existente' in r ? r.existente : ids.get(r.nuevo)!
  const idEvento = new Map<string, string>()
  let ocupo = false
  for (const e of plan.eventos) {
    const { id } = await eventsService.importInTx(tx, ctx, {
      customerId: resolver(e.cliente, idCliente),
      data: e.data,
      lineas: e.lineas,
      sourceKey: e.clave,
    })
    idEvento.set(e.clave, id)
    if (e.periodo) {
      await schedulingService.insertEventOccupancy(tx, {
        eventId: id,
        venueId: e.data.venueId,
        period: e.periodo,
        createdById: null,
        label: { venueName: e.venueName, date: e.data.eventDate },
      })
      ocupo = true
    }
    await rec('event', e.clave, id, e.hash)
  }
  if (ocupo) {
    // D-23: la primera ocupación congela la zona, como `holdEvent` y `admin-block`.
    await tx.company.updateMany({
      where: { id: 1, timeZoneLockedAt: null },
      data: { timeZoneLockedAt: new Date() },
    })
  }
  for (const a of plan.abonos) {
    const eventId = resolver(a.evento, idEvento)
    // Sin efectos de `registerPayment` (§4.5): ni recibo, ni contrato, ni comisión, ni cambio de estado.
    const { id } = await paymentsService.insert(tx, {
      eventId,
      draft: {
        amount: a.data.amount,
        method: a.data.method,
        paidOn: null,
        reference: a.data.reference,
        note: a.data.note,
        proofId: null,
      },
      paidAt: a.data.paidAt,
      registeredById: a.data.registeredById,
      status: a.data.status,
    })
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'import.payment',
      entity: 'Payment',
      entityId: id,
      after: {
        sourceKey: a.clave,
        eventId,
        amount: a.data.amount,
        status: a.data.status,
        paidAt: a.data.paidAt,
      },
    })
    await rec('payment', a.clave, id, a.hash)
  }
  for (const g of plan.gastos) {
    const eventId = g.evento ? resolver(g.evento, idEvento) : null
    const { expenseId } = await expensesService.register(tx, { ...g.data, eventId })
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'import.expense',
      entity: 'Expense',
      entityId: expenseId,
      after: {
        sourceKey: g.clave,
        eventId,
        amount: g.data.amount,
        category: g.data.category,
        spentAt: g.data.spentAt,
      },
    })
    await rec('expense', g.clave, expenseId, g.hash)
  }
}

/**
 * D-30 / CA-28: carga del sistema anterior. Lee, valida y decide todo en memoria; luego escribe en UNA
 * transacción (todo o nada). `dry-run` recorre las mismas escrituras y fuerza el rollback.
 */
export async function importRun(ctx: Ctx, input: ImportRunInput): Promise<Reporte> {
  authorize(ctx, 'system.import')
  const ahora = input.ahora ?? new Date()
  const runId = input.runId ?? randomUUID()
  const inicio = new Date()
  const ctxImport = await contexto(input.mapa, ahora)
  const previosClaves = new Set(ctxImport.previos.keys())
  const { datos, incidencias: incFilas } = normalizar(input.tablas, input.mapa, previosClaves)
  const plan = decidir(datos, input.mapa, ctxImport)
  const incidencias = [...incFilas, ...plan.incidencias]
  // Con `error` no entró nada: sin plan ni «ya importadas», para que el reporte no lo muestre como cargado.
  // Las incidencias de normalizar y decidir y lo rechazado se conservan: siguen sirviendo para corregir.
  const reporte = (fin: Date, error?: string) =>
    armarReporte({
      runId,
      sistema: input.mapa.sistema,
      modo: input.modo,
      inicio,
      fin,
      version: env.APP_VERSION,
      leidas: leidas(input.tablas),
      incidencias,
      plan: error ? null : plan,
      ya: error ? { clientes: 0, eventos: 0, abonos: 0, gastos: 0 } : plan.ya,
      rechazadosImporte: rechazadosImporte(input.tablas, incidencias, input.mapa.formatos.decimal),
      ...(error ? { error } : {}),
    })
  try {
    return await withTx(
      async (tx) => {
        // Guardia 4 (§5.3): otra corrida en curso aborta esta, sin esperar.
        const [candado] = await tx.$queryRaw<
          { ok: boolean }[]
        >`SELECT pg_try_advisory_xact_lock(hashtext('import')) AS ok`
        if (!candado?.ok) throw new ImportGuardError('Otra corrida de importación está en curso')
        // El plan se decidió con lecturas previas al candado: si otra corrida terminó en medio, está viejo
        // (p. ej. un cliente nuevo con el teléfono de uno recién importado saldría duplicado).
        // `import_records` solo crece, así que basta su conteo para este sistema.
        if (
          (await importsQueries.countBySystem(tx, input.mapa.sistema)) !== ctxImport.previos.size
        ) {
          throw new ImportGuardError('Otra corrida cambió lo importado; vuelve a correr')
        }
        // Guardia 2: la instalación ya opera.
        const manual = await importsQueries.countManual(tx)
        if (manual.events + manual.payments + manual.expenses > 0) {
          throw new ImportGuardError(
            `La instalación ya opera: ${manual.events} eventos, ${manual.payments} abonos y ${manual.expenses} gastos no vienen del importador`,
          )
        }
        await escribir(tx, ctx, plan, input.mapa.sistema, runId)
        const r = reporte(new Date())
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'import.run',
          entity: 'ImportRun',
          entityId: runId,
          after: { modo: input.modo, sistema: r.sistema, conteos: r.conteos },
        })
        if (input.modo === 'dry-run') throw new DryRun(r)
        return r
      },
      { timeoutMs: 600_000, retries: 0 },
    )
  } catch (e) {
    if (e instanceof DryRun) return e.reporte
    if (e instanceof ImportGuardError) throw e
    // §5.4: un error inesperado revierte la corrida entera y el reporte lo dice. Solo la clase y el
    // SQLSTATE: el texto del error puede llevar valores de las filas (§5.6, sin datos personales).
    const codigo = [e instanceof Error ? e.name : typeof e, pgErrorCode(e)]
      .filter(Boolean)
      .join(' ')
    return reporte(
      new Date(),
      `Error inesperado (${codigo}): la corrida se revirtió entera y no se escribió nada`,
    )
  }
}
