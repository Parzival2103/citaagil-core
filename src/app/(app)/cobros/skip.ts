/** Decisión 9 de V6a: saltar no guarda nada; los saltados viajan en la URL de esta sesión. */
export function parseSkipped(raw: string | undefined): string[] {
  return (raw ?? '').split(',').filter(Boolean)
}

export function currentItem<T extends { id: string }>(
  queue: readonly T[],
  skipped: readonly string[],
): T | undefined {
  return queue.find((item) => !skipped.includes(item.id))
}

function withVenue(params: URLSearchParams, venue: string): string {
  if (venue !== 'todos') params.set('salon', venue)
  const query = params.toString()
  return query ? `/cobros?${query}` : '/cobros'
}

/** Saltar vuelve a la pestaña «Por revisar» (`tab=revisar`); el salón va antes de la pestaña. */
export function skipHref(p: {
  skipped: readonly string[]
  currentId: string
  venue: string
}): string {
  const params = new URLSearchParams({ omitidos: [...p.skipped, p.currentId].join(',') })
  if (p.venue !== 'todos') params.set('salon', p.venue)
  params.set('tab', 'revisar')
  return `/cobros?${params.toString()}`
}

/** La cola sin saltados, en el salón dado: «Volver a empezar» y el enlace de Inicio (mismo `?salon=` que lee la pantalla). */
export function queueHref(venue: string): string {
  return withVenue(new URLSearchParams(), venue)
}

export const restartHref = queueHref

/** Cuántos de la cola siguen saltados: un id viejo en la URL (otro ya lo revisó) no cuenta. */
export function skippedCount(queue: readonly { id: string }[], skipped: readonly string[]): number {
  return queue.filter((item) => skipped.includes(item.id)).length
}
