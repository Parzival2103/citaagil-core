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

export function skipHref(p: { skipped: readonly string[]; currentId: string; venue: string }): string {
  const params = new URLSearchParams({ omitidos: [...p.skipped, p.currentId].join(',') })
  return withVenue(params, p.venue)
}

export function restartHref(venue: string): string {
  return withVenue(new URLSearchParams(), venue)
}
