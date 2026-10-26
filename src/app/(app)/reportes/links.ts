/** Enlace de descarga. El pendiente ignora el mes. `venueId` solo con un salón concreto. */
export function reportHref(
  slug: string,
  range: { from: string; to: string },
  venueId: string | 'todos',
): string {
  const params = new URLSearchParams()
  if (slug !== 'pendiente') {
    params.set('from', range.from)
    params.set('to', range.to)
  }
  if (venueId !== 'todos') params.set('venueId', venueId)
  const query = params.toString()
  return query ? `/api/exports/${slug}?${query}` : `/api/exports/${slug}`
}
