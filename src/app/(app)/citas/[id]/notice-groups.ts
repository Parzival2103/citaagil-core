import {
  MESSAGE_STATUS_LABEL,
  TEMPLATE_LABEL,
  type TemplateKey,
} from '@/modules/notifications/domain/templates'

export type NoticeGroup<T> = {
  key: string
  label: string
  items: T[]
  /** Una línea de resumen. No fusiona registros: el detalle sigue en `items`. */
  summary: string
}

/**
 * Agrupa avisos solo para mostrarlos. Conserva el orden de llegada y cada registro.
 * Un mismo momento puede tener destinatarios distintos: si hay más de uno, el resumen dice cuántos.
 */
export function groupAppointmentNotices<T extends { templateKey: string; status: string }>(
  messages: readonly T[],
): NoticeGroup<T>[] {
  const order: string[] = []
  const buckets = new Map<string, T[]>()
  for (const message of messages) {
    const bucket = buckets.get(message.templateKey)
    if (bucket) bucket.push(message)
    else {
      buckets.set(message.templateKey, [message])
      order.push(message.templateKey)
    }
  }
  return order.map((key) => {
    const items = buckets.get(key) ?? []
    const label = TEMPLATE_LABEL[key as TemplateKey] ?? key
    const statuses = new Set(items.map((item) => item.status))
    const statusLabel =
      statuses.size === 1
        ? (MESSAGE_STATUS_LABEL[items[0]?.status ?? ''] ?? items[0]?.status ?? '')
        : null
    const summary =
      items.length === 1 && statusLabel
        ? `${label} — ${statusLabel}`
        : statusLabel
          ? `${label} — ${items.length} registros · ${statusLabel}`
          : `${label} — ${items.length} registros`
    return { key, label, items, summary }
  })
}
