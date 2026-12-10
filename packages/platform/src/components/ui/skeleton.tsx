/** Esqueleto de carga: decorativo (`aria-hidden`), sin encabezados que parezcan regiones vacías. */
export function PageSkeleton() {
  return (
    <div aria-hidden="true" className="grid gap-3">
      <div className="h-8 w-40 animate-pulse rounded-md bg-muted" />
      <div className="h-24 animate-pulse rounded-md bg-muted" />
      <div className="h-24 animate-pulse rounded-md bg-muted" />
    </div>
  )
}
