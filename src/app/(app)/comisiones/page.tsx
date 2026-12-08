import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { notFound } from 'next/navigation'
import { Page } from '@/components/layout/page'
import { PageHeader } from '@/components/ui/page-header'
import { can, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { formatMoney } from '@/lib/money'
import { areaOn, currentPlan } from '@/lib/plan'
import { instantToLocal, startOfLocalDay } from '@/lib/time'
import { commissionsQueries } from '@/modules/commissions/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import {
  BeneficiaryDetailHeader,
  EntriesDetail,
  SellerSummary,
  SplitFigures,
  moneyInputDefault,
} from './entries-view'
import { PaySheet } from './pay-sheet'

export const instant = false

export const metadata = { title: 'Comisiones' }

const PATH = '/comisiones'

function monthRange(timeZone: string, now: Date) {
  const { date: today } = instantToLocal(now, timeZone)
  const parts = today.split('-')
  const y = Number(parts[0])
  const m = Number(parts[1])
  const pad = (n: number) => String(n).padStart(2, '0')
  const from = startOfLocalDay(`${y}-${pad(m)}-01`, timeZone)
  const nextM = m === 12 ? 1 : m + 1
  const nextY = m === 12 ? y + 1 : y
  const to = startOfLocalDay(`${nextY}-${pad(nextM)}-01`, timeZone)
  return { from, to }
}

function monthLabel(timeZone: string, now: Date): string {
  const label = new Intl.DateTimeFormat('es-MX', { month: 'long', timeZone }).format(now)
  return label.charAt(0).toUpperCase() + label.slice(1)
}

function SellerList({
  rows,
  empty,
}: {
  rows: { id: string; name: string; amount: string; note?: string }[]
  empty: string
}) {
  if (rows.length === 0) return <p className="text-muted-foreground">{empty}</p>
  return (
    <ul aria-label="Vendedores" className="grid gap-2">
      {rows.map((row) => (
        <li key={row.id}>
          <Link
            href={`${PATH}?vendedor=${row.id}`}
            className="flex min-h-16 items-center gap-3 rounded-card bg-card px-4 py-3 shadow-sm ring-1 ring-foreground/10"
          >
            <span className="min-w-0 flex-1 text-base font-semibold [overflow-wrap:anywhere]">
              {row.name}
              {row.note ? (
                <span className="block text-sm font-normal text-muted-foreground">{row.note}</span>
              ) : null}
            </span>
            <span className="shrink-0 text-lg font-semibold text-primary tabular-nums">
              {row.amount}
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  )
}

function canViewCommissions(ctx: Ctx): boolean {
  return (
    can(ctx, 'commission.pay') || can(ctx, 'commission.manage') || can(ctx, 'commission.read.own')
  )
}

export default async function ComisionesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const ctx = await requireCtx()
  if (!areaOn(currentPlan().name, 'commissions') || !canViewCommissions(ctx)) notFound()
  const [company, venues] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
  ])

  const q = await searchParams
  const vendedor = typeof q.vendedor === 'string' ? q.vendedor : undefined
  const now = new Date()
  const timeZone = company.timeZone
  const range = monthRange(timeZone, now)
  const generatedLabel = monthLabel(timeZone, now)
  const venueIds = venues.map((v) => v.id)
  const canBackdate = ctx.actor.kind === 'user' && ctx.actor.role !== 'SELLER'
  const { date: today } = instantToLocal(now, timeZone)

  const isOwner = can(ctx, 'commission.pay')
  const isAdmin = !isOwner && can(ctx, 'commission.manage')
  const isSeller = can(ctx, 'commission.read.own') && !isOwner && !isAdmin

  if (isSeller) {
    const own = await commissionsQueries.own(ctx)
    return (
      <Page>
        <PageHeader
          title="Mis comisiones"
          description="Lo disponible, lo que falta por liberar y tus movimientos"
        />
        <SellerSummary
          available={own.available}
          pending={own.pending}
          entries={own.entries}
          payments={own.payments}
          timeZone={timeZone}
        />
      </Page>
    )
  }

  if (vendedor) {
    const detail = await commissionsQueries.entriesForBeneficiary(ctx, vendedor, venueIds)
    const seller = isOwner
      ? (await commissionsQueries.balances(ctx)).find((r) => r.userId === vendedor)
      : (await commissionsQueries.generated(ctx, range)).find((r) => r.userId === vendedor)
    const name = seller?.name ?? 'Vendedor'
    return (
      <Page>
        <BeneficiaryDetailHeader name={name} backHref={PATH} />
        {isOwner ? (
          <section className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-3 rounded-card bg-card p-4 shadow-sm ring-1 ring-foreground/10">
            <SplitFigures available={detail.available} pending={detail.pending} />
            {detail.available > 0n ? (
              <PaySheet
                beneficiaryUserId={vendedor}
                beneficiaryName={name}
                defaultAmount={moneyInputDefault(detail.available)}
                canBackdate={canBackdate}
                today={today}
              />
            ) : null}
          </section>
        ) : null}
        <EntriesDetail
          entries={detail.entries}
          payments={detail.payments}
          timeZone={timeZone}
          showVoidPayments={isOwner}
        />
      </Page>
    )
  }

  if (isOwner) {
    const rows = await commissionsQueries.balances(ctx)
    return (
      <Page>
        <PageHeader title="Comisiones" description="Disponible para pagar a cada vendedor" />
        <SellerList
          rows={rows.map((r) => ({
            id: r.userId,
            name: r.name,
            amount: formatMoney(r.available),
            note: `Por liberar ${formatMoney(r.pending)}`,
          }))}
          empty="No hay comisiones pendientes."
        />
      </Page>
    )
  }

  const rows = await commissionsQueries.generated(ctx, range)
  return (
    <Page>
      <PageHeader
        title="Comisiones"
        description={`Comisiones devengadas en tus salones · ${generatedLabel}`}
      />
      <SellerList
        rows={rows.map((r) => ({ id: r.userId, name: r.name, amount: formatMoney(r.amount) }))}
        empty="Sin comisiones en este periodo."
      />
    </Page>
  )
}
