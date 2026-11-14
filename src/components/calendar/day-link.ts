/** A dónde lleva tocar un día del mes: formulario, el evento o la hoja del día. */
export type DayTarget = { to: 'form' } | { to: 'item'; href: string } | { to: 'sheet' }

/**
 * Un día vacío abre la reserva (si no es pasado) o la hoja; un día con un único elemento que tiene
 * página propia (evento o cita) va directo a ella; con más de un elemento, o con solo un bloqueo
 * (no tiene página: su hoja trae «Quitar bloqueo»), se abre la hoja del día.
 */
export function dayTarget(items: { href: string | null }[], past: boolean): DayTarget {
  if (items.length === 0) return past ? { to: 'sheet' } : { to: 'form' }
  const only = items.length === 1 ? items[0] : undefined
  return only?.href ? { to: 'item', href: only.href } : { to: 'sheet' }
}
