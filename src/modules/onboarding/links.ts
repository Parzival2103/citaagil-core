import type { ItemId, Progress } from './domain'

export const ITEM_LABEL: Record<ItemId, string> = {
  empresa: 'Datos de tu empresa',
  salon: 'Tu primer salón',
  politicas: 'Políticas de apartado',
  catalogo: 'Paquetes y servicios',
  equipo: 'Tu equipo',
  cliente: 'Registra a tu primer cliente',
  apartado: 'Aparta una fecha',
  abono: 'Registra un abono',
}

export const ITEM_CTA: Record<ItemId, string> = {
  empresa: 'Completar',
  salon: 'Completar',
  politicas: 'Completar',
  catalogo: 'Agregar',
  equipo: 'Agregar',
  cliente: 'Registrar',
  apartado: 'Apartar',
  abono: 'Abonar',
}

export type ChecklistRow = {
  id: ItemId
  label: string
  done: boolean
  cta: string
  href: string | null
  hint: string | null
}

function hrefOf(id: ItemId, latestBookingId: string | null): string | null {
  switch (id) {
    case 'empresa':
    case 'salon':
    case 'politicas':
      return `/empezar/${id}`
    case 'catalogo':
    case 'equipo':
      return `/empezar/${id}?volver=inicio`
    case 'cliente':
      return '/clientes?nuevo=1'
    case 'apartado':
      return '/calendario?reserva=1'
    case 'abono':
      return latestBookingId ? `/eventos/${latestBookingId}?tab=pagos` : null
  }
}

export function checklistRows(progress: Progress, latestBookingId: string | null): ChecklistRow[] {
  return progress.items.map((item) => {
    const href = item.blocked ? null : hrefOf(item.id, latestBookingId)
    return {
      id: item.id,
      label: ITEM_LABEL[item.id],
      done: item.done,
      cta: ITEM_CTA[item.id],
      href,
      hint: item.blocked ? 'Tras apartar' : null,
    }
  })
}
