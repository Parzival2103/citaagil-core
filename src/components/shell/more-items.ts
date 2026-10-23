import { can, type Ctx } from '@/lib/authz'

export type MoreItem = { href: string; label: string; hint: string }

/** Lo que agrupa «Más» (§7.2): se calcula en el servidor y llega al shell ya filtrado por rol y módulos. */
export function moreItems(ctx: Ctx, modules: { notifications: boolean }): MoreItem[] {
  return [
    { href: '/citas', label: 'Citas', hint: 'Visitas y llamadas con clientes' },
    ...(modules.notifications && can(ctx, 'message.manage')
      ? [
          {
            href: '/mensajes',
            label: 'Mensajes',
            hint: 'Avisos de WhatsApp: pendientes, enviados y fallidos',
          },
        ]
      : []),
    ...(can(ctx, 'settings.manage')
      ? [
          {
            href: '/configuracion/empresa',
            label: 'Configuración',
            hint: 'Empresa, apariencia, salones, equipo y plantillas',
          },
        ]
      : []),
  ]
}
