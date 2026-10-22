import Link from 'next/link'
import { can } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { AppShell } from '@/components/shell/app-shell'
import { appearanceQueries } from '@/modules/appearance/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'

export const instant = false

export default async function MasPage() {
  const ctx = await requireCtx()
  const [company, venueList, modules] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
    appearanceQueries.getModules(ctx),
  ])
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
    <AppShell
      venueCount={venueList.length}
      venues={[{ id: 'todos', name: 'Todos' }, ...venueList.map((v) => ({ id: v.id, name: v.name }))]}
      venue="todos"
      companyName={company.name}
      userName={ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
      current="mas"
      venueSelectAction="/mas"
    >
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
    </AppShell>
  )
}
