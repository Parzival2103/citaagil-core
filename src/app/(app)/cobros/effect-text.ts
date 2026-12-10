import { formatMoney } from '@/lib/money'
import type { ReviewItem } from '@/modules/payments/review-queries'

/** Lo que el revisor lee antes de aceptar: qué pasa con el apartado y cómo queda el saldo. */
export function describeEffect(
  item: Pick<ReviewItem, 'eventStatus' | 'amount' | 'effect'> & { kind?: ReviewItem['kind'] },
): string {
  if (item.kind === 'guarantee') return 'Queda en custodia. No cuenta como cobrado.'
  const e = item.effect
  const parts: string[] = []
  if (e.confirms) {
    parts.push('Con este abono el apartado se confirma.')
  } else if (
    item.eventStatus === 'HOLD' &&
    e.minDeposit !== null &&
    e.collected + item.amount < e.minDeposit
  ) {
    parts.push(`Aún faltan ${formatMoney(e.minDeposit - e.collected - item.amount)} de anticipo.`)
  }
  parts.push(
    `Saldo después: pendiente ${formatMoney(e.pendingAfter)} · a favor ${formatMoney(e.creditAfter)}.`,
  )
  return parts.join(' ')
}
