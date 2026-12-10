import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import { assertArea, currentPlan } from '@/lib/plan'
import type { Cents } from '@/lib/money'
import { instantToLocal, type LocalDate } from '@/lib/time'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import { movementLabel, monthTotals } from '@/modules/reports/domain/cash'
import { csvFile, csvFilename, csvMoney, parseExportRange } from '@/modules/reports/domain/csv'
import { salesBySeller } from '@/modules/reports/domain/sales'
import { reportsQueries, type CashMovement } from '@/modules/reports/queries'

export const EXPORT_SLUGS = [
  'flujo',
  'flujo-neto',
  'venta-contratada',
  'ventas-por-vendedor',
  'resultado-operativo',
  'ocupacion',
  'pendiente',
  'movimientos',
] as const

type ExportSlug = (typeof EXPORT_SLUGS)[number]

export type ExportQuery = {
  from?: string
  to?: string
  venueId?: string
  today: LocalDate
  timeZone: string
}

type ExportFile = { filename: string; body: string }
type ExportRange = { from: Date; to: Date; mes: string }

const METHOD_ORDER = ['CASH', 'TRANSFER', 'OTHER'] as const

const OCCUPANCY_MODE_LABEL: Record<'FULL_DAY' | 'TIME_RANGE' | 'SHIFTS', string> = {
  FULL_DAY: 'Día completo',
  TIME_RANGE: 'Por horario',
  SHIFTS: 'Por turnos',
}

function isExportSlug(slug: string): slug is ExportSlug {
  return (EXPORT_SLUGS as readonly string[]).includes(slug)
}

function file(
  slug: string,
  stamp: string,
  headers: readonly string[],
  rows: readonly (readonly string[])[],
): ExportFile {
  return { filename: csvFilename(slug, stamp), body: csvFile(headers, rows) }
}

function sellerCell(name: string | null): string {
  return name ?? 'Sin vendedor'
}

function countCell(value: number | null): string {
  return value === null ? '' : String(value)
}

function modeLabel(mode: string): string {
  if (mode === 'FULL_DAY' || mode === 'TIME_RANGE' || mode === 'SHIFTS') {
    return OCCUPANCY_MODE_LABEL[mode]
  }
  return mode
}

function moneyRow(bucket: { inflows: Cents; outflows: Cents; net: Cents }): string[] {
  return [csvMoney(bucket.inflows), csvMoney(bucket.outflows), csvMoney(bucket.net)]
}

function withVenue<T extends object>(base: T, venueId: string | undefined) {
  if (venueId === undefined) return base
  return { ...base, venueId }
}

async function flujoFile(ctx: Ctx, query: ExportQuery, range: ExportRange): Promise<ExportFile> {
  const totals = monthTotals(
    await reportsQueries.movements(
      ctx,
      withVenue({ from: range.from, to: range.to }, query.venueId),
    ),
  )
  const rows = [
    ...METHOD_ORDER.map((method) => [
      PAYMENT_METHOD_LABEL[method],
      ...moneyRow(totals.byMethod[method]),
    ]),
    ['Total', ...moneyRow(totals)],
  ]
  return file('flujo', range.mes, ['método', 'entradas', 'salidas', 'neto'], rows)
}

async function flujoNetoFile(
  ctx: Ctx,
  query: ExportQuery,
  range: ExportRange,
): Promise<ExportFile> {
  const totals = monthTotals(
    await reportsQueries.movements(
      ctx,
      withVenue({ from: range.from, to: range.to }, query.venueId),
    ),
  )
  return file('flujo-neto', range.mes, ['entradas', 'salidas', 'neto'], [moneyRow(totals)])
}

async function ventaFile(ctx: Ctx, query: ExportQuery, range: ExportRange): Promise<ExportFile> {
  const sales = await reportsQueries.contractedSales(
    ctx,
    withVenue({ from: range.from, to: range.to }, query.venueId),
  )
  return file(
    'venta-contratada',
    range.mes,
    ['fecha', 'salón', 'cliente', 'vendedor', 'contratado'],
    sales.map((row) => [
      row.eventDate,
      row.venueName,
      row.customerName,
      sellerCell(row.sellerName),
      csvMoney(row.contracted),
    ]),
  )
}

async function vendedoresFile(
  ctx: Ctx,
  query: ExportQuery,
  range: ExportRange,
): Promise<ExportFile> {
  const sales = await reportsQueries.contractedSales(
    ctx,
    withVenue({ from: range.from, to: range.to }, query.venueId),
  )
  return file(
    'ventas-por-vendedor',
    range.mes,
    ['vendedor', 'eventos', 'contratado'],
    salesBySeller(sales).map((row) => [
      row.sellerName,
      String(row.events),
      csvMoney(row.contracted),
    ]),
  )
}

async function resultadoFile(
  ctx: Ctx,
  query: ExportQuery,
  range: ExportRange,
): Promise<ExportFile> {
  const results = await reportsQueries.operatingResults(
    ctx,
    withVenue({ from: range.from, to: range.to }, query.venueId),
  )
  return file(
    'resultado-operativo',
    range.mes,
    [
      'fecha',
      'salón',
      'cliente',
      'vendedor',
      'cobrado',
      'garantías retenidas',
      'gastos',
      'comisión generada',
      'resultado',
    ],
    results.map((row) => [
      row.eventDate,
      row.venueName,
      row.customerName,
      sellerCell(row.sellerName),
      csvMoney(row.collected),
      csvMoney(row.retained),
      csvMoney(row.expenses),
      csvMoney(row.commission),
      csvMoney(row.result),
    ]),
  )
}

async function ocupacionFile(
  ctx: Ctx,
  query: ExportQuery,
  range: ExportRange,
): Promise<ExportFile> {
  const rows = await reportsQueries.occupancy(
    ctx,
    withVenue({ month: range.mes, timeZone: query.timeZone }, query.venueId),
  )
  return file(
    'ocupacion',
    range.mes,
    ['salón', 'modo', 'fechas vendidas', 'fechas vendibles', 'porcentaje'],
    rows.map((row) => [
      row.venueName,
      modeLabel(row.mode),
      countCell(row.soldDates),
      countCell(row.sellableDates),
      countCell(row.percent),
    ]),
  )
}

async function pendienteFile(ctx: Ctx, query: ExportQuery): Promise<ExportFile> {
  const pending = await reportsQueries.pendingCollection(
    ctx,
    withVenue({ today: query.today, timeZone: query.timeZone }, query.venueId),
  )
  return file(
    'pendiente',
    query.today,
    ['fecha', 'salón', 'cliente', 'estado', 'pendiente', 'en 7 días'],
    pending.rows.map((row) => [
      row.eventDate,
      row.venueName,
      row.customerName,
      row.status === 'HOLD' ? 'Apartado' : 'Confirmado',
      csvMoney(row.pending),
      row.withinSeven ? 'Sí' : 'No',
    ]),
  )
}

function movementDetail(
  row: CashMovement,
  events: ReadonlyMap<string, { customerName: string; eventDate: string }>,
): string {
  if (row.eventId) {
    const event = events.get(row.eventId)
    if (event) return `${event.customerName} · ${event.eventDate}`
  }
  if (row.concept) return row.concept
  return row.beneficiaryName ?? ''
}

async function movimientosFile(
  ctx: Ctx,
  query: ExportQuery,
  range: ExportRange,
): Promise<ExportFile> {
  const moves = await reportsQueries.movements(
    ctx,
    withVenue({ from: range.from, to: range.to }, query.venueId),
  )
  const eventIds = [...new Set(moves.flatMap((row) => (row.eventId ? [row.eventId] : [])))]
  const venueIds = [...new Set(moves.flatMap((row) => (row.venueId ? [row.venueId] : [])))]
  const events =
    eventIds.length === 0
      ? []
      : await prisma.event.findMany({
          where: { id: { in: eventIds } },
          select: { id: true, eventDate: true, customer: { select: { name: true } } },
        })
  const venues =
    venueIds.length === 0
      ? []
      : await prisma.venue.findMany({
          where: { id: { in: venueIds } },
          select: { id: true, name: true },
        })
  const eventById = new Map(
    events.map((event) => [
      event.id,
      { customerName: event.customer.name, eventDate: event.eventDate },
    ]),
  )
  const venueName = new Map(venues.map((venue) => [venue.id, venue.name]))
  return file(
    'movimientos',
    range.mes,
    ['fecha efectiva', 'fecha de captura', 'tipo', 'método', 'importe', 'salón', 'detalle'],
    moves.map((row) => [
      instantToLocal(row.effectiveAt, query.timeZone).date,
      instantToLocal(row.recordedAt, query.timeZone).date,
      movementLabel(row),
      PAYMENT_METHOD_LABEL[row.method],
      csvMoney(row.signedAmount),
      row.venueId === null ? 'General' : (venueName.get(row.venueId) ?? ''),
      movementDetail(row, eventById),
    ]),
  )
}

export async function buildExport(ctx: Ctx, slug: string, query: ExportQuery): Promise<ExportFile> {
  assertArea(currentPlan().name, 'reports')
  if (!isExportSlug(slug)) throw new NotFoundError('Reporte')
  if (slug === 'pendiente') {
    authorize(ctx, 'report.read', query.venueId)
    return pendienteFile(ctx, query)
  }
  const range = parseExportRange(query.from, query.to, query.timeZone)
  authorize(ctx, 'report.read', query.venueId)
  switch (slug) {
    case 'flujo':
      return flujoFile(ctx, query, range)
    case 'flujo-neto':
      return flujoNetoFile(ctx, query, range)
    case 'venta-contratada':
      return ventaFile(ctx, query, range)
    case 'ventas-por-vendedor':
      return vendedoresFile(ctx, query, range)
    case 'resultado-operativo':
      return resultadoFile(ctx, query, range)
    case 'ocupacion':
      return ocupacionFile(ctx, query, range)
    case 'movimientos':
      return movimientosFile(ctx, query, range)
    default: {
      const unreachable: never = slug
      return unreachable
    }
  }
}
