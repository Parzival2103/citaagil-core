export type SideLink = { id: string; href: string; label: string }

export type SideGroup = { id: string; label: string; links: SideLink[] }

type MoreLink = { id: string; href: string; label: string }

/**
 * Barra lateral de escritorio. No repite el menú «Más» del móvil: cada destino
 * autorizado entra en su grupo. Un grupo sin destinos no se pinta.
 */
export function sideGroups(input: { more: readonly MoreLink[]; cobros: boolean }): SideGroup[] {
  const byId = new Map(input.more.map((item) => [item.id, item]))
  const take = (id: string): SideLink | null => {
    const item = byId.get(id)
    return item ? { id, href: item.href, label: item.label } : null
  }
  const operacion: SideLink[] = [
    { id: 'inicio', href: '/inicio', label: 'Inicio' },
    { id: 'calendario', href: '/calendario', label: 'Calendario' },
    take('citas'),
    { id: 'clientes', href: '/clientes', label: 'Clientes' },
    ...(input.cobros ? [{ id: 'cobros', href: '/cobros', label: 'Cobros' }] : []),
  ].filter((link): link is SideLink => link !== null)
  const seguimiento = ['reportes', 'mensajes', 'comisiones']
    .map(take)
    .filter((link): link is SideLink => link !== null)
  const configuracion = take('configuracion')
  const groups: SideGroup[] = [
    { id: 'operacion', label: 'Operación', links: operacion },
    { id: 'seguimiento', label: 'Administración', links: seguimiento },
    { id: 'sistema', label: 'Sistema', links: configuracion ? [configuracion] : [] },
  ]
  return groups.filter((group) => group.links.length > 0)
}

/** Sección activa en la barra lateral. En el móvil del propietario y del administrador, Citas sigue en «Más». */
export function sideLinkActive(pathname: string, id: string, href: string): boolean {
  if (id === 'calendario')
    return pathname.startsWith('/calendario') || pathname.startsWith('/eventos')
  if (id === 'clientes') return pathname.startsWith('/clientes')
  if (id === 'configuracion' || href.startsWith('/configuracion'))
    return pathname.startsWith('/configuracion')
  const path = href.split('?')[0] ?? href
  return pathname === path || pathname.startsWith(`${path}/`)
}
