import Link from 'next/link'
import { AlertTriangle, Check, Plus } from 'lucide-react'
import { notFound } from 'next/navigation'
import { resolveVenue } from '@/app/(app)/(v0)/inicio/home-kpis'
import { Page } from '@/components/layout/page'
import { buttonVariants } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { can } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { areaOn, currentPlan } from '@/lib/plan'
import { instantToLocal } from '@/lib/time'
import { reviewQueries } from '@/modules/payments/review-queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { CobrosTabs, type CobrosTabId } from './cobros-tabs'
import { CobrosDayPanel } from './day-panel'
import { ExpenseSheet } from './expense-sheet'
import { CobrosMovements } from './movements'
import { ReviewCard } from './review-card'
import { ReviewNotice } from './review-notice'
import { currentItem, parseSkipped, restartHref, skipHref, skippedCount } from './skip'

export const instant = false

export const metadata = { title: 'Cobros' }

const PATH = '/cobros'

function withQuery(path: string, values: Record<string, string | undefined>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, value)
  const query = params.toString()
  return query ? `${path}?${query}` : path
}

function parseTab(raw: string | undefined): CobrosTabId {
  if (raw === 'dia' || raw === 'revisar') return raw
  return 'movimientos'
}

export default async function CobrosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const ctx = await requireCtx()
  const plan = currentPlan().name
  if (!areaOn(plan, 'cobros') || !can(ctx, 'cash.read')) notFound()
  const q = await searchParams
  const tab = parseTab(typeof q.tab === 'string' ? q.tab : undefined)
  const mes = typeof q.mes === 'string' ? q.mes : undefined
  const dia = typeof q.dia === 'string' ? q.dia : undefined
  const [company, venues] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
  ])
  const now = new Date()
  const today = instantToLocal(now, company.timeZone).date
  const expensesOn = areaOn(plan, 'expenses')
  const canRegisterExpense =
    expensesOn && (can(ctx, 'expense.general') || can(ctx, 'expense.venue'))
  const allowGeneralDestination = can(ctx, 'expense.general')
  const canBackdate = ctx.actor.kind === 'user' && ctx.actor.role !== 'SELLER'
  const venue = resolveVenue(typeof q.salon === 'string' ? q.salon : undefined, venues)
  const salon = venue !== 'todos' ? venue : undefined
  const skipped = parseSkipped(typeof q.omitidos === 'string' ? q.omitidos : undefined)
  const queue = await reviewQueries.queue(ctx, venue === 'todos' ? undefined : venue)
  const current = currentItem(queue, skipped)
  const skippedNow = skippedCount(queue, skipped)
  const left = queue.length - skippedNow

  const hrefForTab = (next: CobrosTabId) =>
    withQuery(PATH, {
      tab: next === 'movimientos' ? undefined : next,
      mes,
      dia: next === 'dia' ? dia : undefined,
      salon,
      omitidos: typeof q.omitidos === 'string' ? q.omitidos : undefined,
    })

  return (
    <Page>
      <PageHeader
        title="Cobros"
        description="Movimientos de caja y dinero por revisar"
        titleAction={
          canRegisterExpense ? (
            <ExpenseSheet
              venues={venues}
              allowGeneral={allowGeneralDestination}
              canBackdate={canBackdate}
              today={today}
              trigger="title"
            />
          ) : null
        }
      />
      <CobrosTabs
        tab={tab}
        reviewCount={queue.length}
        hrefs={{
          movimientos: hrefForTab('movimientos'),
          dia: hrefForTab('dia'),
          revisar: hrefForTab('revisar'),
        }}
      >
        {tab === 'movimientos' ? (
          <CobrosMovements
            ctx={ctx}
            mes={mes}
            timeZone={company.timeZone}
            salon={salon}
            showExpensesFilter={expensesOn}
            canBackdate={canBackdate}
            today={today}
          />
        ) : tab === 'dia' ? (
          <CobrosDayPanel
            ctx={ctx}
            dia={dia}
            timeZone={company.timeZone}
            salon={salon}
            showExpensesFilter={expensesOn}
            canBackdate={canBackdate}
            today={today}
          />
        ) : (
          <ReviewNotice>
            {queue.length === 0 ? (
              <div className="rounded-card bg-card px-6 py-10 text-center shadow-sm ring-1 ring-foreground/10">
                <div
                  className="relative mx-auto mb-5 grid size-28 place-items-center"
                  aria-hidden="true"
                >
                  <span className="absolute size-24 rounded-full bg-success/10" />
                  <span className="relative grid size-16 place-items-center rounded-full bg-success text-background">
                    <Check className="size-8" strokeWidth={3} />
                  </span>
                  <Plus className="absolute top-2 right-3 size-3 text-success/70" />
                  <Plus className="absolute bottom-4 left-2 size-2.5 text-success/50" />
                  <Plus className="absolute top-6 left-4 size-2 text-success/40" />
                </div>
                <h2 className="text-xl font-semibold">¡Todo en orden!</h2>
                <p className="mx-auto mt-2 max-w-sm text-muted-foreground">
                  No hay nada por revisar. Ya terminaste las revisiones pendientes.
                </p>
                <p className="mx-auto mt-4 max-w-sm text-sm text-muted-foreground">
                  Cuando alguien registre una transferencia o un depósito con comprobante, aparecerá
                  aquí.
                </p>
              </div>
            ) : !current ? (
              <EmptyState
                title={
                  queue.length === 1
                    ? 'Saltaste lo que había por revisar. Sigue en la cola.'
                    : `Saltaste los ${queue.length} pendientes. Siguen en la cola.`
                }
                action={
                  <Link href={restartHref(venue)} className={buttonVariants()}>
                    Volver a empezar
                  </Link>
                }
              />
            ) : (
              <div className="grid gap-3">
                <p
                  className="flex items-center gap-2 rounded-card bg-[color-mix(in_oklab,var(--danger)_12%,transparent)] px-3 py-3 text-sm font-medium text-[var(--danger)]"
                  aria-live="polite"
                >
                  <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                  <span>
                    {left === 1
                      ? 'Hay 1 movimiento pendiente de revisar'
                      : `Hay ${left} movimientos pendientes de revisar`}
                    {skippedNow > 0 ? ` · saltados en esta sesión: ${skippedNow}` : ''}
                  </span>
                </p>
                <ReviewCard
                  position={queue.findIndex((item) => item.id === current.id) + 1}
                  total={queue.length}
                  key={current.id}
                  item={current}
                  skipHref={left > 1 ? skipHref({ skipped, currentId: current.id, venue }) : null}
                />
              </div>
            )}
          </ReviewNotice>
        )}
      </CobrosTabs>
    </Page>
  )
}
