export type NavId = 'inicio' | 'calendario' | 'clientes' | 'cobros' | 'mas'
/** `href` es null en «Más»: abre un menú flotante, no una pantalla. */
export type NavItem = { id: NavId; href: string | null; label: string; enabled: boolean }

const NAV: readonly NavItem[] = [
  { id: 'inicio', href: '/inicio', label: 'Inicio', enabled: true },
  { id: 'calendario', href: '/calendario', label: 'Calendario', enabled: true },
  { id: 'clientes', href: '/clientes', label: 'Clientes', enabled: true },
  // V6b lo enciende con `cash.read` (P/A); el vendedor lo ve apagado. Mientras esté
  // apagado se pinta deshabilitado: no es enlace, aria-disabled, «(pronto)» / «(próximamente)».
  { id: 'cobros', href: '/cobros', label: 'Cobros', enabled: false },
  { id: 'mas', href: null, label: 'Más', enabled: true },
]

export function navItems(
  opts: { cobros?: boolean; includeCobros?: boolean } = {},
): NavItem[] {
  const cobros = opts.cobros ?? false
  const includeCobros = opts.includeCobros ?? true
  return NAV.filter((item) => includeCobros || item.id !== 'cobros').map((item) => ({
    ...item,
    enabled: item.id === 'cobros' ? cobros : item.enabled,
  }))
}

export function activeNav(pathname: string): NavId {
  const first = pathname.split('/')[1] ?? ''
  if (first === 'calendario' || first === 'eventos') return 'calendario'
  if (first === 'clientes') return 'clientes'
  if (first === 'cobros') return 'cobros'
  if (first === 'inicio' || first === '') return 'inicio'
  return 'mas'
}

/** Rutas exactas cuya pantalla filtra por `?salon=` (M-6). */
export const VENUE_FILTER_PATHS: readonly string[] = [
  '/inicio',
  '/calendario',
  '/citas',
  '/cobros',
  '/reportes',
]

export function showsVenueSelect(pathname: string): boolean {
  return VENUE_FILTER_PATHS.includes(pathname)
}

/** Misma ruta; conserva todos los parámetros salvo `salon` (M-6a). */
export function venueHref(pathname: string, search: string, venueId: string): string {
  const params = new URLSearchParams(search)
  params.delete('salon')
  if (venueId !== 'todos') params.set('salon', venueId)
  const query = params.toString()
  return query ? `${pathname}?${query}` : pathname
}

export function navHref(base: string, venueId: string, venueCount: number): string {
  const [path, search] = base.split('?')
  const params = new URLSearchParams(search ?? '')
  if (venueCount > 1 && venueId !== 'todos') params.set('salon', venueId)
  const query = params.toString()
  return query ? `${path}?${query}` : (path ?? base)
}
