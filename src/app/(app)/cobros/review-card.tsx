import { buttonVariants } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Card } from '@/components/ui/card'
import { formatLongDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import { instantToLocal, type LocalDate } from '@/lib/time'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import type { ReviewItem } from '@/modules/payments/review-queries'
import { describeEffect } from './effect-text'
import { ReviewActions } from './review-actions'

function when(at: Date, timeZone: string): string {
  const local = instantToLocal(at, timeZone)
  return `${formatLongDate(local.date)}, ${local.time}`
}

/** Un abono por revisar: el comprobante grande y los datos para compararlo, y las tres acciones. */
export function ReviewCard({ item, skipHref }: { item: ReviewItem; skipHref: string | null }) {
  const proofHref = `/api/payment-proofs/${item.id}`
  const amount = formatMoney(item.amount)
  return (
    <Card className="px-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="min-w-0">
          {item.proofKind === 'IMAGE' ? (
            <a href={proofHref} target="_blank" rel="noopener noreferrer" className="block">
              {/* Ruta autenticada y sin caché: `next/image` no aplica. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={proofHref}
                alt={`Comprobante del abono de ${item.customerName}`}
                className="max-h-[70vh] w-full rounded-md border border-border bg-muted object-contain"
              />
              <span className="mt-1 inline-flex min-h-11 items-center font-semibold text-primary-on-page">
                Abrir la imagen completa
              </span>
            </a>
          ) : item.proofKind === 'PDF' ? (
            <a
              href={proofHref}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: 'outline' })}
            >
              Abrir el comprobante (PDF)
            </a>
          ) : (
            <Callout tone="warning">Este abono no tiene comprobante.</Callout>
          )}
        </div>
        <div className="grid min-w-0 content-start gap-4">
          <div>
            <h2 className="text-xl font-semibold [overflow-wrap:anywhere]">{item.customerName}</h2>
            <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
              {formatLongDate(item.eventDate as LocalDate)} · {item.venueName}
            </p>
          </div>
          <dl className="grid gap-2 text-sm">
            <Row label="Importe" value={amount} strong />
            <Row label="Método" value={PAYMENT_METHOD_LABEL[item.method]} />
            <Row label="Fecha efectiva" value={formatLongDate(instantToLocal(item.paidAt, item.timeZone).date)} />
            <Row label="Registrado" value={`${when(item.recordedAt, item.timeZone)} por ${item.registeredByName}`} />
            {item.reference ? <Row label="Referencia" value={item.reference} /> : null}
            {item.note ? <Row label="Nota" value={item.note} /> : null}
          </dl>
          <ReviewActions
            paymentId={item.id}
            amount={amount}
            effectText={describeEffect(item)}
            blockedMessage={item.effect.blockedMessage}
            skipHref={skipHref}
          />
        </div>
      </div>
    </Card>
  )
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={`[overflow-wrap:anywhere] ${strong ? 'font-semibold' : ''}`}>{value}</dd>
    </div>
  )
}
