import { formatMoney } from '@/lib/money'
import type { ReceiptSnapshot } from './snapshot'

/** Renglones de la garantía en el recibo de un abono (D-38). Vacío si la foto no la trae. */
export function guaranteeLines(snapshot: ReceiptSnapshot): string[] {
  const g = snapshot.guarantee
  if (!g || g.standalone || g.totalDelivered === null) return []
  return [
    `Garantía de daños (reembolsable, no es abono): ${formatMoney(BigInt(g.amount))}`,
    `Total entregado: ${formatMoney(BigInt(g.totalDelivered))}`,
  ]
}
