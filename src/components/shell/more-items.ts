import { can, type Ctx } from '@/lib/authz'

export type MoreItemId = 'citas' | 'reportes' | 'mensajes' | 'comisiones' | 'configuracion'

export type MoreItem = { id: MoreItemId; href: string; label: string }

function canSeeCommissions(ctx: Ctx): boolean {
  return (
    can(ctx, 'commission.pay') ||
    can(ctx, 'commission.manage') ||
    can(ctx, 'commission.read.own')
  )
}

/** Lo que agrupa «Más» en móvil (§7.2). El escritorio usa los mismos destinos, ya sin menú. Perfil vive en el menú de la cuenta. */
export function moreItems(
  ctx: Ctx,
  modules: { notifications: boolean; commissions: boolean },
): MoreItem[] {
  return [
    { id: 'citas', href: '/citas', label: 'Citas' },
    ...(can(ctx, 'report.read')
      ? [{ id: 'reportes' as const, href: '/reportes', label: 'Reportes' }]
      : []),
    ...(modules.notifications && can(ctx, 'message.manage')
      ? [{ id: 'mensajes' as const, href: '/mensajes', label: 'Mensajes' }]
      : []),
    ...(modules.commissions && canSeeCommissions(ctx)
      ? [{ id: 'comisiones' as const, href: '/comisiones', label: 'Comisiones' }]
      : []),
    ...(can(ctx, 'settings.manage')
      ? [{ id: 'configuracion' as const, href: '/configuracion/empresa', label: 'Configuración' }]
      : []),
  ]
}
