import Link from 'next/link'
import type { ReactNode } from 'react'
import {
  Building2,
  CalendarDays,
  ChevronRight,
  Clock,
  FileText,
  LineChart,
  Plus,
  Sparkles,
  Star,
  Users,
  Wallet,
} from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { DataList, type DataListItem } from '@/components/ui/data-list'
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/table'
import { cn } from 'cn'
import type { Cents } from '@/lib/money'
import { formatMoney } from '@/lib/money'
import { EVENT_STATUS_LABEL } from '@/modules/documents/domain/labels'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import { EMPTY_COPY, REPORT_COPY } from '@/modules/reports/domain/copy'
import type { MonthLens } from '@/modules/reports/domain/lens'
import { contractedTotal, salesBySeller } from '@/modules/reports/domain/sales'
import type { ContractedSale, OperatingRow, PendingEvent } from '@/modules/reports/queries'
import { ExportLink } from './export-link'
import { reportHref } from './links'
import { ReportJump } from './report-jump'

type Dates = { from: string; to: string }
type VenueId = string | 'todos'

type MoneyTriple = { inflows: Cents; outflows: Cents; net: Cents }

export type FlowTotals = MoneyTriple & {
  byMethod: Record<'CASH' | 'TRANSFER' | 'OTHER', MoneyTriple>
}

type OccupancyRow = {
  venueName: string
  mode: string
  soldDates: number | null
  sellableDates: number | null
  percent: number | null
  note: string | null
}

type EmptyKind = 'flujo' | 'venta' | 'vendedores' | 'ocupacion' | 'pendiente' | 'resultado'

function ReportMark({ kind }: { kind: EmptyKind }) {
  const icon =
    kind === 'flujo' || kind === 'pendiente' ? (
      <FileText className="size-14" strokeWidth={1.5} />
    ) : kind === 'venta' ? (
      <CalendarDays className="size-14" strokeWidth={1.5} />
    ) : kind === 'vendedores' ? (
      <Users className="size-14" strokeWidth={1.5} />
    ) : kind === 'ocupacion' ? (
      <Building2 className="size-14" strokeWidth={1.5} />
    ) : (
      <LineChart className="size-14" strokeWidth={1.5} />
    )
  const badge =
    kind === 'flujo' ? (
      <Plus className="size-3.5" strokeWidth={2.5} />
    ) : kind === 'venta' ? (
      <Star className="size-3.5" />
    ) : kind === 'pendiente' ? (
      <Clock className="size-3.5" />
    ) : null
  return (
    <div
      className="relative mx-auto grid size-24 place-items-center text-primary-on-page"
      aria-hidden="true"
    >
      <Sparkles className="absolute top-1 right-3 size-3.5 text-primary-on-page/55" />
      <Sparkles className="absolute top-6 left-1 size-2 text-primary-on-page/30" />
      <Sparkles className="absolute bottom-3 left-2 size-2.5 text-primary-on-page/40" />
      <Sparkles className="absolute right-1 bottom-6 size-2 text-primary-on-page/35" />
      {icon}
      {badge ? (
        <span className="absolute right-2 bottom-1 grid size-7 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm">
          {badge}
        </span>
      ) : null}
    </div>
  )
}

function ReportEmpty({
  kind,
  title,
  description,
  action,
}: {
  kind: EmptyKind
  title: string
  description: string
  action?: { href: string; label: string }
}) {
  return (
    <div className="px-2 py-4 text-center">
      <ReportMark kind={kind} />
      <p className="mt-3 text-base font-semibold">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{description}</p>
      {action ? (
        <Link href={action.href} className={cn(buttonVariants(), 'mt-5')}>
          <Plus aria-hidden="true" />
          {action.label}
        </Link>
      ) : null}
    </div>
  )
}

function occupancyIsQuiet(rows: readonly OccupancyRow[]): boolean {
  if (rows.length === 0) return true
  return rows.every(
    (row) => row.mode !== 'SHIFTS' && row.percent !== null && (row.soldDates ?? 0) === 0,
  )
}

function sharePercent(amount: bigint, max: bigint): number {
  if (max <= 0n) return 0
  const pct = Number((amount * 100n) / max)
  return pct > 100 ? 100 : pct
}

/** Variación real contra el mes anterior. Sin base (mes previo en cero) no se inventa un porcentaje. */
export function changeLabel(
  current: bigint,
  previous: bigint,
): { text: string; up: boolean } | null {
  if (previous === 0n) return null
  const tenths = ((current - previous) * 1000n) / previous
  const up = tenths >= 0n
  const abs = up ? tenths : -tenths
  const whole = abs / 10n
  const frac = abs % 10n
  const number = frac === 0n ? `${whole}` : `${whole}.${frac}`
  return { text: `${up ? '+' : '−'}${number}%`, up }
}

function eventsLabel(count: number): string {
  return count === 1 ? '1 evento' : `${count} eventos`
}

export function SummaryStrip({
  net,
  sales,
  operating,
  netChange,
  salesChange,
  operatingChange,
  previousMonth,
  netHint,
  salesHint,
  operatingHint,
}: {
  net: Cents
  sales: Cents
  operating: Cents
  netChange: { text: string; up: boolean } | null
  salesChange: { text: string; up: boolean } | null
  operatingChange: { text: string; up: boolean } | null
  previousMonth: string
  netHint?: string
  salesHint?: string
  operatingHint?: string
}) {
  const cards = [
    {
      href: '#flujo-neto',
      label: 'Flujo neto',
      value: formatMoney(net),
      change: netChange,
      hint: netHint,
      icon: <Wallet className="size-5" aria-hidden="true" />,
    },
    {
      href: '#venta-contratada',
      label: 'Venta contratada',
      value: formatMoney(sales),
      change: salesChange,
      hint: salesHint,
      icon: <CalendarDays className="size-5" aria-hidden="true" />,
    },
    {
      href: '#resultado-operativo',
      label: 'Resultado operativo',
      value: formatMoney(operating),
      change: operatingChange,
      hint: operatingHint,
      icon: <LineChart className="size-5" aria-hidden="true" />,
    },
  ]
  return (
    <div className="grid gap-3 lg:grid-cols-3">
      {cards.map((card) => (
        <ReportJump
          key={card.href}
          href={card.href}
          className="flex min-w-0 items-center gap-3 rounded-card bg-card p-4 shadow-sm ring-1 ring-foreground/10"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/10 text-primary-on-page">
            {card.icon}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm text-muted-foreground">{card.label}</span>
            <span className="block text-2xl font-semibold tracking-tight tabular-nums">
              {card.value}
            </span>
            {card.change ? (
              <span
                className={card.change.up ? 'text-sm text-success' : 'text-sm text-[var(--danger)]'}
              >
                {card.change.text} respecto a {previousMonth}
              </span>
            ) : card.hint ? (
              <span className="block text-sm text-muted-foreground">{card.hint}</span>
            ) : null}
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </ReportJump>
      ))}
    </div>
  )
}
function ReportBlock({
  id,
  title,
  copy,
  dates,
  venueId,
  slug,
  extra,
  children,
}: {
  id: string
  title: string
  copy: string
  dates: Dates
  venueId: VenueId
  slug: string
  extra?: { slug: string; label: string }
  children: ReactNode
}) {
  return (
    <Card id={id} className="scroll-mt-4">
      <CardHeader>
        <h2 className="text-lg font-semibold">{title}</h2>
        <CardDescription>{copy}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {children}
        <div className="flex flex-wrap gap-x-4">
          <ExportLink href={reportHref(slug, dates, venueId)} label="Exportar CSV" />
          {extra ? (
            <ExportLink href={reportHref(extra.slug, dates, venueId)} label={extra.label} />
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}

function moneyCells(row: MoneyTriple) {
  return (
    <>
      <Td className="text-right tabular-nums">{formatMoney(row.inflows)}</Td>
      <Td className="text-right tabular-nums">{formatMoney(row.outflows)}</Td>
      <Td className="text-right font-semibold tabular-nums">{formatMoney(row.net)}</Td>
    </>
  )
}

export function FlowBlock({
  totals,
  dates,
  venueId,
}: {
  totals: FlowTotals
  dates: Dates
  venueId: VenueId
}) {
  const rows: { id: string; label: string; amounts: MoneyTriple }[] = [
    { id: 'CASH', label: PAYMENT_METHOD_LABEL.CASH, amounts: totals.byMethod.CASH },
    { id: 'TRANSFER', label: PAYMENT_METHOD_LABEL.TRANSFER, amounts: totals.byMethod.TRANSFER },
    { id: 'OTHER', label: PAYMENT_METHOD_LABEL.OTHER, amounts: totals.byMethod.OTHER },
    {
      id: 'TOTAL',
      label: 'Total',
      amounts: { inflows: totals.inflows, outflows: totals.outflows, net: totals.net },
    },
  ]
  return (
    <ReportBlock
      id="flujo"
      title="Flujo de caja"
      copy={REPORT_COPY.flujo}
      dates={dates}
      venueId={venueId}
      slug="flujo"
      extra={{ slug: 'movimientos', label: 'Exportar movimientos' }}
    >
      {totals.inflows === 0n && totals.outflows === 0n ? (
        <ReportEmpty
          kind="flujo"
          title={EMPTY_COPY.flujo}
          description={EMPTY_COPY.flujoAyuda}
          action={{ href: '/cobros', label: EMPTY_COPY.flujoAccion }}
        />
      ) : (
        <>
          <ul className="grid lg:hidden">
            {rows.map((row) => (
              <li
                key={row.id}
                className="flex items-baseline justify-between gap-3 border-b border-border py-2"
              >
                <span className={row.id === 'TOTAL' ? 'font-semibold' : 'font-medium'}>
                  {row.label}
                </span>
                <span className="text-right">
                  <span className="block font-semibold tabular-nums">
                    {formatMoney(row.amounts.net)}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Entradas {formatMoney(row.amounts.inflows)} · Salidas{' '}
                    {formatMoney(row.amounts.outflows)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <div className="hidden lg:block">
            <Table caption="Flujo de caja por método">
              <THead>
                <Tr>
                  <Th>Método</Th>
                  <Th className="text-right">Entradas</Th>
                  <Th className="text-right">Salidas</Th>
                  <Th className="text-right">Neto</Th>
                </Tr>
              </THead>
              <TBody>
                {rows.map((row) => (
                  <Tr key={row.id}>
                    <Td className={row.id === 'TOTAL' ? 'font-semibold' : 'font-medium'}>
                      {row.label}
                    </Td>
                    {moneyCells(row.amounts)}
                  </Tr>
                ))}
              </TBody>
            </Table>
          </div>
        </>
      )}
    </ReportBlock>
  )
}

export function NetBlock({ net, dates, venueId }: { net: Cents; dates: Dates; venueId: VenueId }) {
  return (
    <ReportBlock
      id="flujo-neto"
      title="Flujo neto del periodo"
      copy={REPORT_COPY.flujoNeto}
      dates={dates}
      venueId={venueId}
      slug="flujo-neto"
    >
      <p className="text-3xl font-semibold tracking-tight tabular-nums">{formatMoney(net)}</p>
    </ReportBlock>
  )
}

export function SalesBlock({
  sales,
  dates,
  venueId,
}: {
  sales: readonly ContractedSale[]
  dates: Dates
  venueId: VenueId
}) {
  return (
    <ReportBlock
      id="venta-contratada"
      title="Venta contratada"
      copy={REPORT_COPY.venta}
      dates={dates}
      venueId={venueId}
      slug="venta-contratada"
    >
      {sales.length === 0 ? (
        <ReportEmpty
          kind="venta"
          title={EMPTY_COPY.venta}
          description={EMPTY_COPY.ventaAyuda}
          action={{ href: '/calendario?reserva=1', label: EMPTY_COPY.ventaAccion }}
        />
      ) : (
        <p className="text-3xl font-semibold tracking-tight tabular-nums">
          {formatMoney(contractedTotal(sales))}
          <span className="mt-1 block text-base font-medium text-muted-foreground">
            {eventsLabel(sales.length)}
          </span>
        </p>
      )}
    </ReportBlock>
  )
}

export function SellersBlock({
  sales,
  dates,
  venueId,
}: {
  sales: readonly ContractedSale[]
  dates: Dates
  venueId: VenueId
}) {
  const sellers = salesBySeller(sales)
  const max = sellers.reduce((top, row) => (row.contracted > top ? row.contracted : top), 0n)
  return (
    <ReportBlock
      id="ventas-por-vendedor"
      title="Ventas por vendedor"
      copy={REPORT_COPY.vendedores}
      dates={dates}
      venueId={venueId}
      slug="ventas-por-vendedor"
    >
      {sellers.length === 0 ? (
        <ReportEmpty
          kind="vendedores"
          title={EMPTY_COPY.vendedores}
          description={EMPTY_COPY.vendedoresAyuda}
        />
      ) : (
        <ul className="grid gap-3">
          {sellers.map((row) => (
            <li key={row.sellerId ?? 'sin-vendedor'} className="min-w-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 font-medium [overflow-wrap:anywhere]">
                  {row.sellerName}
                </span>
                <span className="shrink-0 font-semibold tabular-nums">
                  {formatMoney(row.contracted)}
                </span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${sharePercent(row.contracted, max)}%` }}
                />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{eventsLabel(row.events)}</p>
            </li>
          ))}
        </ul>
      )}
    </ReportBlock>
  )
}

export function OperatingBlock({
  rows,
  lens,
  dates,
  venueId,
}: {
  rows: readonly OperatingRow[]
  lens: MonthLens
  dates: Dates
  venueId: VenueId
}) {
  const sum = rows.reduce((total, row) => total + row.result, 0n)
  const items: DataListItem[] = rows.map((row) => ({
    id: row.eventId,
    title: row.customerName,
    href: `/eventos/${row.eventId}`,
    meta: (
      <span className="grid">
        <span>
          {row.eventDate} · {row.venueName} · {row.sellerName ?? 'Sin vendedor'}
        </span>
        <span className="tabular-nums">Cobrado {formatMoney(row.collected)}</span>
        {row.retained !== 0n ? (
          <span className="tabular-nums">Garantías retenidas {formatMoney(row.retained)}</span>
        ) : null}
        <span className="tabular-nums">Gastos {formatMoney(row.expenses)}</span>
        <span className="tabular-nums">Comisión {formatMoney(row.commission)}</span>
      </span>
    ),
    trailing: <span className="tabular-nums">Resultado {formatMoney(row.result)}</span>,
    cells: [
      row.eventDate,
      row.venueName,
      <Link
        key="cliente"
        href={`/eventos/${row.eventId}`}
        className="inline-flex min-h-11 items-center font-semibold text-primary-on-page"
      >
        {row.customerName}
      </Link>,
      row.sellerName ?? 'Sin vendedor',
      formatMoney(row.collected),
      formatMoney(row.retained),
      formatMoney(row.expenses),
      formatMoney(row.commission),
      formatMoney(row.result),
    ],
  }))
  const minus = (cents: bigint) => (cents === 0n ? formatMoney(0n) : `−${formatMoney(cents)}`)
  const footer =
    lens.costs !== null && (rows.length > 0 || lens.costs.looseExpenses !== 0n) ? (
      <dl className="grid gap-1 text-sm">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-muted-foreground">Gastos sin evento del mes</dt>
          <dd className="font-medium tabular-nums">{minus(lens.costs.looseExpenses)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="font-semibold">Resultado del mes</dt>
          <dd className="font-semibold tabular-nums">{formatMoney(lens.result ?? 0n)}</dd>
        </div>
      </dl>
    ) : null
  return (
    <ReportBlock
      id="resultado-operativo"
      title="Resultado operativo"
      copy={REPORT_COPY.resultado}
      dates={dates}
      venueId={venueId}
      slug="resultado-operativo"
    >
      {rows.length === 0 ? (
        <ReportEmpty
          kind="resultado"
          title={EMPTY_COPY.resultado}
          description={EMPTY_COPY.resultadoAyuda}
        />
      ) : (
        <div className="grid gap-3">
          <p className="text-3xl font-semibold tracking-tight tabular-nums">{formatMoney(sum)}</p>
          <DataList
            items={items}
            label="Resultado operativo"
            columns={[
              'Fecha',
              'Salón',
              'Cliente',
              'Vendedor',
              'Cobrado',
              'Retenido',
              'Gastos',
              'Comisión',
              'Resultado',
            ]}
          />
        </div>
      )}
      {footer}
    </ReportBlock>
  )
}

function occupancyDetail(row: OccupancyRow): string {
  if (row.mode === 'SHIFTS') return row.note ?? ''
  if (row.percent === null) return EMPTY_COPY.sinDias
  return `${row.soldDates} de ${row.sellableDates} · ${row.percent} %`
}

export function OccupancyBlock({
  rows,
  dates,
  venueId,
}: {
  rows: readonly OccupancyRow[]
  dates: Dates
  venueId: VenueId
}) {
  return (
    <ReportBlock
      id="ocupacion"
      title="Ocupación"
      copy={REPORT_COPY.ocupacion}
      dates={dates}
      venueId={venueId}
      slug="ocupacion"
    >
      {occupancyIsQuiet(rows) ? (
        <ReportEmpty
          kind="ocupacion"
          title={EMPTY_COPY.ocupacion}
          description={EMPTY_COPY.ocupacionAyuda}
        />
      ) : (
        <ul className="grid gap-3">
          {rows.map((row, index) => {
            const width = row.percent === null ? 0 : Math.min(100, Math.max(0, row.percent))
            return (
              <li key={`${index}-${row.venueName}`} className="min-w-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 font-medium [overflow-wrap:anywhere]">
                    {row.venueName}
                  </span>
                  <span className="shrink-0 text-sm text-muted-foreground">
                    {occupancyDetail(row)}
                  </span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${width}%` }} />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </ReportBlock>
  )
}

export function PendingBlock({
  pending,
  dates,
  venueId,
}: {
  pending: { seven: Cents; thirty: Cents; rows: readonly PendingEvent[] }
  dates: Dates
  venueId: VenueId
}) {
  return (
    <ReportBlock
      id="pendiente"
      title="Pendiente a 7 y 30 días"
      copy={REPORT_COPY.pendiente}
      dates={dates}
      venueId={venueId}
      slug="pendiente"
    >
      {pending.rows.length === 0 ? (
        <ReportEmpty
          kind="pendiente"
          title={EMPTY_COPY.pendiente}
          description={EMPTY_COPY.pendienteAyuda}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-card bg-warning/15 p-3">
              <p className="text-sm text-muted-foreground">A 7 días</p>
              <p className="text-2xl font-semibold tracking-tight tabular-nums">
                {formatMoney(pending.seven)}
              </p>
            </div>
            <div className="rounded-card bg-primary/10 p-3">
              <p className="text-sm text-muted-foreground">A 30 días</p>
              <p className="text-2xl font-semibold tracking-tight tabular-nums">
                {formatMoney(pending.thirty)}
              </p>
            </div>
          </div>
          <ul className="grid gap-2">
            {pending.rows.map((row) => (
              <li key={row.eventId}>
                <Link
                  href={`/eventos/${row.eventId}`}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-card bg-background px-3 py-2"
                >
                  <span className="min-w-0">
                    <span className="block font-medium [overflow-wrap:anywhere]">
                      {row.customerName}
                    </span>
                    <span className="block text-sm text-muted-foreground">
                      {row.eventDate} · {row.venueName} · {EVENT_STATUS_LABEL[row.status]}
                      {row.withinSeven ? ' · En 7 días' : ''}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatMoney(row.pending)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </ReportBlock>
  )
}
