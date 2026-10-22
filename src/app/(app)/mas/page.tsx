import Link from 'next/link'
import { Page } from '@/components/layout/page'
import { can } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { appearanceQueries } from '@/modules/appearance/queries'

export const instant = false

export default async function MasPage() {
  const ctx = await requireCtx()
  const modules = await appearanceQueries.getModules(ctx)
  const links = [
    { href: '/citas', label: 'Citas', hint: 'Visitas y llamadas con clientes' },
    ...(modules.notifications && can(ctx, 'message.manage')
      ? [{ href: '/mensajes', label: 'Mensajes', hint: 'Avisos de WhatsApp: pendientes, enviados y fallidos' }]
      : []),
    ...(can(ctx, 'settings.manage')
      ? [{ href: '/configuracion/empresa', label: 'Configuración', hint: 'Empresa, apariencia, salones, equipo y plantillas' }]
      : []),
  ]
  return (
    <Page>
      <h1 className="mb-4 text-xl font-semibold">Más</h1>
      <ul>
        {links.map((l) => (
          <li key={l.href} className="border-t border-border">
            <Link href={l.href} className="block min-h-11 py-3">
              <span className="block font-semibold">{l.label}</span>
              <span className="block text-sm text-muted-foreground">{l.hint}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  )
}
