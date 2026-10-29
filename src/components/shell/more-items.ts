import { can, type Ctx } from '@/lib/authz'
import { areaOn, type PlanName } from '@/lib/plan'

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
export function moreItems(ctx: Ctx, plan: PlanName): MoreItem[] {
  return [
    ...(areaOn(plan, 'appointments')
      ? [{ id: 'citas' as const, href: '/citas', label: 'Citas' }]
      : []),
    ...(areaOn(plan, 'reports') && can(ctx, 'report.read')
      ? [{ id: 'reportes' as const, href: '/reportes', label: 'Reportes' }]
      : []),
    ...(areaOn(plan, 'whatsapp') && can(ctx, 'message.manage')
      ? [{ id: 'mensajes' as const, href: '/mensajes', label: 'Mensajes' }]
      : []),
    ...(areaOn(plan, 'commissions') && canSeeCommissions(ctx)
      ? [{ id: 'comisiones' as const, href: '/comisiones', label: 'Comisiones' }]
      : []),
    ...(can(ctx, 'settings.manage')
      ? [{ id: 'configuracion' as const, href: '/configuracion/empresa', label: 'Configuración' }]
      : []),
  ]
}
