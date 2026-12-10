import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Card } from '@/components/ui/card'
import { formatLongDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import { instantToLocal, type LocalDate } from '@/lib/time'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import type { ReviewItem } from '@/modules/payments/review-queries'
import { describeEffect } from './effect-text'
import { ProofImage } from './proof-image'
import { ProofViewer } from './proof-viewer'
import { ReviewActions } from './review-actions'

function when(at: Date, timeZone: string): string {
  const local = instantToLocal(at, timeZone)
  return `${formatLongDate(local.date)}, ${local.time}`
}

/** Un abono por revisar: el comprobante grande y los datos para compararlo, y las tres acciones. */
export function ReviewCard({
  item,
  skipHref,
  position,
  total,
}: {
  item: ReviewItem
  skipHref: string | null
  position: number
  total: number
}) {
  const guarantee = item.kind === 'guarantee'
  const proofHref = `/api/${guarantee ? 'guarantee' : 'payment'}-proofs/${item.id}`
  const amount = formatMoney(item.amount)
  // El abono con garantía se entrega y se revisa como una sola cantidad.
  const joint = !guarantee && item.guaranteeAmount !== null ? item.guaranteeAmount : null
  const proofLabel = `Comprobante ${guarantee ? 'de la garantía' : 'del abono'} de ${item.customerName}`
  const subject = guarantee
    ? `la garantía de ${amount}`
    : joint === null
      ? `el abono de ${amount}`
      : `el abono de ${amount} y la garantía de ${formatMoney(joint)}`
  return (
    <Card className="px-4">
      <p className="mb-3 text-sm text-muted-foreground">
        {position} de {total}
      </p>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold [overflow-wrap:anywhere]">{item.customerName}</h2>
          <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{item.venueName}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            {guarantee ? 'Garantía de daños' : joint === null ? 'Importe a revisar' : 'Total'}
          </p>
          <p className="text-3xl font-semibold tracking-tight tabular-nums">
            {joint === null ? amount : formatMoney(item.amount + joint)}
          </p>
          {joint !== null ? (
            <p className="text-sm text-muted-foreground tabular-nums">
              Abono {amount} + Garantía {formatMoney(joint)}
            </p>
          ) : null}
        </div>
        <Badge tone="warning" filled>
          En revisión
        </Badge>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="min-w-0">
          {item.proofKind === 'IMAGE' ? (
            <ProofImage href={proofHref} alt={proofLabel} />
          ) : item.proofKind === 'PDF' ? (
            <div className="flex flex-wrap gap-2">
              <ProofViewer
                href={proofHref}
                label={proofLabel}
                kind="pdf"
                className={buttonVariants({ variant: 'outline' })}
              >
                Abrir el comprobante (PDF)
              </ProofViewer>
              {/* Misma ruta autenticada: `download` fuerza el guardado aunque la ruta sirva `inline`. */}
              <a href={proofHref} download className={buttonVariants({ variant: 'outline' })}>
                Descargar el PDF
              </a>
            </div>
          ) : (
            <Callout tone="warning">
              {guarantee ? 'Esta garantía' : 'Este abono'} no tiene comprobante.
            </Callout>
          )}
        </div>
        <div className="grid min-w-0 content-start gap-4">
          <p className="text-sm text-muted-foreground">
            {formatLongDate(item.eventDate as LocalDate)}
          </p>
          <dl className="grid gap-2 text-sm">
            <Row label="Método" value={PAYMENT_METHOD_LABEL[item.method]} />
            <Row
              label="Fecha efectiva"
              value={formatLongDate(instantToLocal(item.paidAt, item.timeZone).date)}
            />
            <Row
              label="Registrado"
              value={`${when(item.recordedAt, item.timeZone)} por ${item.registeredByName}`}
            />
            {item.reference ? <Row label="Referencia" value={item.reference} /> : null}
            {item.note ? <Row label="Nota" value={item.note} /> : null}
          </dl>
          <ReviewActions
            kind={item.kind}
            id={item.id}
            subject={subject}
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
