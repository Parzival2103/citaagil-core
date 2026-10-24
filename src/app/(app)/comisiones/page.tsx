import { notFound } from 'next/navigation'
import { Page } from '@/components/layout/page'
import { DataList } from '@/components/ui/data-list'
import { PageHeader } from '@/components/ui/page-header'
import { can, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { formatMoney } from '@/lib/money'
import { instantToLocal, startOfLocalDay } from '@/lib/time'
import { appearanceQueries } from '@/modules/appearance/queries'
import { commissionsQueries } from '@/modules/commissions/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import {
  BeneficiaryDetailHeader,
  EntriesDetail,
  SellerSummary,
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

function canViewCommissions(ctx: Ctx): boolean {
  return (
    can(ctx, 'commission.pay') ||
    can(ctx, 'commission.manage') ||
    can(ctx, 'commission.read.own')
  )
}

export default async function ComisionesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const ctx = await requireCtx()
  const [modules, company, venues] = await Promise.all([
    appearanceQueries.getModules(ctx),
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
  ])
  if (!modules.commissions || !canViewCommissions(ctx)) notFound()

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
        <PageHeader title="Mis comisiones" description="Tu saldo y movimientos de comisión" />
        <SellerSummary
          balance={own.balance}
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
        <PageHeader title="Comisiones" />
        <BeneficiaryDetailHeader
          name={name}
          balance={detail.balance}
          backHref={PATH}
          showBalance={isOwner}
        />
        {isOwner ? (
          <div className="mb-4">
            <PaySheet
              beneficiaryUserId={vendedor}
              beneficiaryName={name}
              defaultAmount={moneyInputDefault(detail.balance)}
              canBackdate={canBackdate}
              today={today}
            />
          </div>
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
        <PageHeader title="Comisiones" description="Saldo por pagar a cada vendedor" />
        <DataList
          label="Vendedores"
          columns={['Vendedor', 'Saldo']}
          items={rows.map((r) => ({
            id: r.userId,
            title: r.name,
            meta: formatMoney(r.balance),
            href: `${PATH}?vendedor=${r.userId}`,
            cells: [r.name, formatMoney(r.balance)],
          }))}
          empty={<p className="text-muted-foreground">No hay comisiones pendientes.</p>}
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
      <DataList
        label="Vendedores"
        columns={['Vendedor', `Generado en ${generatedLabel.toLowerCase()}`]}
        items={rows.map((r) => ({
          id: r.userId,
          title: r.name,
          meta: formatMoney(r.amount),
          href: `${PATH}?vendedor=${r.userId}`,
          cells: [r.name, formatMoney(r.amount)],
        }))}
        empty={<p className="text-muted-foreground">Sin comisiones en este periodo.</p>}
      />
    </Page>
  )
}
