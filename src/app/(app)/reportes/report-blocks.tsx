import Link from 'next/link'
import type { ReactNode } from 'react'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { DataList, type DataListItem } from '@/components/ui/data-list'
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/table'
import type { Cents } from '@/lib/money'
import { formatMoney } from '@/lib/money'
import { EVENT_STATUS_LABEL } from '@/modules/documents/domain/labels'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import { EMPTY_COPY, REPORT_COPY } from '@/modules/reports/domain/copy'
import { contractedTotal, salesBySeller } from '@/modules/reports/domain/sales'
import type { ContractedSale, OperatingRow, PendingEvent } from '@/modules/reports/queries'
import { reportHref } from './links'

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

const EXPORT_LINK =
  'inline-flex min-h-11 items-center text-sm font-semibold text-primary-on-page underline-offset-4 hover:underline'

function eventsLabel(count: number): string {
  return count === 1 ? '1 evento' : `${count} eventos`
}

function ReportBlock({
  title,
  copy,
  dates,
  venueId,
  slug,
  extra,
  children,
}: {
  title: string
  copy: string
  dates: Dates
  venueId: VenueId
  slug: string
  extra?: { slug: string; label: string }
  children: ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <h2 className="font-heading text-base leading-snug font-medium">{title}</h2>
        <CardDescription>{copy}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {children}
        <div className="flex flex-wrap gap-x-4">
          <a className={EXPORT_LINK} href={reportHref(slug, dates, venueId)}>
            Exportar CSV
          </a>
          {extra ? (
            <a className={EXPORT_LINK} href={reportHref(extra.slug, dates, venueId)}>
              {extra.label}
            </a>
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
      title="Flujo del periodo"
      copy={REPORT_COPY.flujo}
      dates={dates}
      venueId={venueId}
      slug="flujo"
      extra={{ slug: 'movimientos', label: 'Exportar movimientos' }}
    >
      <Table caption="Flujo del periodo por método">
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
              <Td className={row.id === 'TOTAL' ? 'font-semibold' : 'font-medium'}>{row.label}</Td>
              {moneyCells(row.amounts)}
            </Tr>
          ))}
        </TBody>
      </Table>
    </ReportBlock>
  )
}

export function NetBlock({ net, dates, venueId }: { net: Cents; dates: Dates; venueId: VenueId }) {
  return (
    <ReportBlock
      title="Flujo neto del periodo"
      copy={REPORT_COPY.flujoNeto}
      dates={dates}
      venueId={venueId}
      slug="flujo-neto"
    >
      <p className="text-2xl font-semibold tabular-nums">{formatMoney(net)}</p>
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
      title="Venta contratada"
      copy={REPORT_COPY.venta}
      dates={dates}
      venueId={venueId}
      slug="venta-contratada"
    >
      {sales.length === 0 ? (
        <p>{EMPTY_COPY.venta}</p>
      ) : (
        <p className="text-2xl font-semibold tabular-nums">
          {formatMoney(contractedTotal(sales))}{' '}
          <span className="text-base font-medium text-muted-foreground">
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
  const items: DataListItem[] = sellers.map((row) => ({
    id: row.sellerId ?? 'sin-vendedor',
    title: row.sellerName,
    meta: eventsLabel(row.events),
    trailing: <span className="tabular-nums">{formatMoney(row.contracted)}</span>,
    cells: [row.sellerName, eventsLabel(row.events), formatMoney(row.contracted)],
  }))
  return (
    <ReportBlock
      title="Ventas por vendedor"
      copy={REPORT_COPY.vendedores}
      dates={dates}
      venueId={venueId}
      slug="ventas-por-vendedor"
    >
      {items.length === 0 ? (
        <p>{EMPTY_COPY.vendedores}</p>
      ) : (
        <DataList
          items={items}
          columns={['Vendedor', 'Eventos', 'Contratado']}
          label="Ventas por vendedor"
        />
      )}
    </ReportBlock>
  )
}

export function OperatingBlock({
  rows,
  dates,
  venueId,
}: {
  rows: readonly OperatingRow[]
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
      formatMoney(row.expenses),
      formatMoney(row.commission),
      formatMoney(row.result),
    ],
  }))
  return (
    <ReportBlock
      title="Resultado operativo"
      copy={REPORT_COPY.resultado}
      dates={dates}
      venueId={venueId}
      slug="resultado-operativo"
    >
      {rows.length === 0 ? (
        <p>{EMPTY_COPY.resultado}</p>
      ) : (
        <div className="grid gap-3">
          <p className="text-base font-semibold tabular-nums">
            Suma de resultados {formatMoney(sum)}
          </p>
          <DataList
            items={items}
            label="Resultado operativo"
            columns={[
              'Fecha',
              'Salón',
              'Cliente',
              'Vendedor',
              'Cobrado',
              'Gastos',
              'Comisión',
              'Resultado',
            ]}
          />
        </div>
      )}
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
  const items: DataListItem[] = rows.map((row, index) => {
    const detail = occupancyDetail(row)
    return {
      id: `${index}-${row.venueName}`,
      title: row.venueName,
      meta: detail,
      cells: [row.venueName, detail],
    }
  })
  return (
    <ReportBlock
      title="Ocupación"
      copy={REPORT_COPY.ocupacion}
      dates={dates}
      venueId={venueId}
      slug="ocupacion"
    >
      <DataList items={items} columns={['Salón', 'Ocupación']} label="Ocupación" />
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
  const items: DataListItem[] = pending.rows.map((row) => ({
    id: row.eventId,
    title: row.customerName,
    href: `/eventos/${row.eventId}`,
    meta: `${row.eventDate} · ${row.venueName} · ${EVENT_STATUS_LABEL[row.status]}${row.withinSeven ? ' · En 7 días' : ''}`,
    trailing: <span className="tabular-nums">{formatMoney(row.pending)}</span>,
    cells: [
      row.eventDate,
      row.venueName,
      row.customerName,
      EVENT_STATUS_LABEL[row.status],
      formatMoney(row.pending),
      row.withinSeven ? 'Sí' : 'No',
    ],
  }))
  return (
    <ReportBlock
      title="Pendiente a 7 y 30 días"
      copy={REPORT_COPY.pendiente}
      dates={dates}
      venueId={venueId}
      slug="pendiente"
    >
      <div className="grid grid-cols-2 gap-2 text-sm">
        <div>
          <p className="text-muted-foreground">A 7 días</p>
          <p className="text-base font-semibold tabular-nums">{formatMoney(pending.seven)}</p>
        </div>
        <div>
          <p className="text-muted-foreground">A 30 días</p>
          <p className="text-base font-semibold tabular-nums">{formatMoney(pending.thirty)}</p>
        </div>
      </div>
      {pending.rows.length === 0 ? (
        <p>{EMPTY_COPY.pendiente}</p>
      ) : (
        <DataList
          items={items}
          label="Pendiente a 7 y 30 días"
          columns={['Fecha', 'Salón', 'Cliente', 'Estado', 'Pendiente', 'En 7 días']}
        />
      )}
    </ReportBlock>
  )
}
