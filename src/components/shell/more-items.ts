import { can, type Ctx } from '@/lib/authz'

export type MoreItem = { href: string; label: string; hint: string }

function canSeeCommissions(ctx: Ctx): boolean {
  return (
    can(ctx, 'commission.pay') ||
    can(ctx, 'commission.manage') ||
    can(ctx, 'commission.read.own')
  )
}

/** Lo que agrupa «Más» (§7.2): se calcula en el servidor y llega al shell ya filtrado por rol y módulos. */
export function moreItems(
  ctx: Ctx,
  modules: { notifications: boolean; commissions: boolean },
): MoreItem[] {
  return [
    { href: '/citas', label: 'Citas', hint: 'Visitas y llamadas con clientes' },
    ...(can(ctx, 'report.read')
      ? [
          {
            href: '/reportes',
            label: 'Reportes',
            hint: 'Cifras del mes y archivos CSV',
          },
        ]
      : []),
    ...(modules.notifications && can(ctx, 'message.manage')
      ? [
          {
            href: '/mensajes',
            label: 'Mensajes',
            hint: 'Avisos de WhatsApp: pendientes, enviados y fallidos',
          },
        ]
      : []),
    ...(modules.commissions && canSeeCommissions(ctx)
      ? [
          {
            href: '/comisiones',
            label: 'Comisiones',
            hint: 'Devengos y pagos de comisión por vendedor',
          },
        ]
      : []),
    ...(can(ctx, 'settings.manage')
      ? [
          {
            href: '/configuracion/empresa',
            label: 'Configuración',
            hint: 'Empresa, políticas, catálogo, salones y equipo',
          },
        ]
      : []),
    { href: '/perfil', label: 'Perfil', hint: 'Tu nombre y tu teléfono' },
  ]
}
