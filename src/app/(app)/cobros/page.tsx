import Link from 'next/link'
import { notFound } from 'next/navigation'
import { resolveVenue } from '@/app/(app)/(v0)/inicio/home-kpis'
import { Page } from '@/components/layout/page'
import { buttonVariants } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { can } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { reviewQueries } from '@/modules/payments/review-queries'
import { venuesQueries } from '@/modules/venues/queries'
import { ReviewCard } from './review-card'
import { ReviewNotice } from './review-notice'
import { currentItem, parseSkipped, restartHref, skipHref, skippedCount } from './skip'

export const instant = false

export const metadata = { title: 'Cobros' }

export default async function CobrosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const ctx = await requireCtx()
  // §4.3 y decisión 16: sin permiso de revisar, la pantalla no existe (V6b la abrirá a todos).
  if (!can(ctx, 'payment.review')) notFound()
  const q = await searchParams
  const venues = await venuesQueries.listForCtx(ctx)
  const venue = resolveVenue(typeof q.salon === 'string' ? q.salon : undefined, venues)
  const skipped = parseSkipped(typeof q.omitidos === 'string' ? q.omitidos : undefined)
  const queue = await reviewQueries.queue(ctx, venue === 'todos' ? undefined : venue)
  const current = currentItem(queue, skipped)
  const skippedNow = skippedCount(queue, skipped)
  const left = queue.length - skippedNow

  return (
    <Page>
      <PageHeader
        title="Cobros"
        description="Abonos por revisar: transferencias y depósitos con comprobante"
      />
      <ReviewNotice>
      {queue.length === 0 ? (
        <EmptyState
          title="No hay abonos por revisar."
          description="Cuando alguien registre una transferencia o un depósito con comprobante, aparecerá aquí."
        />
      ) : !current ? (
        <EmptyState
          title={queue.length === 1 ? 'Saltaste el abono. Sigue en la cola.' : `Saltaste los ${queue.length} abonos. Siguen en la cola.`}
          action={
            <Link href={restartHref(venue)} className={buttonVariants()}>
              Volver a empezar
            </Link>
          }
        />
      ) : (
        <div className="grid gap-3">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Por revisar: {queue.length}
            {skippedNow > 0 ? ` · saltados en esta sesión: ${skippedNow}` : ''}
          </p>
          <ReviewCard
            key={current.id}
            item={current}
            skipHref={left > 1 ? skipHref({ skipped, currentId: current.id, venue }) : null}
          />
        </div>
      )}
      </ReviewNotice>
    </Page>
  )
}
