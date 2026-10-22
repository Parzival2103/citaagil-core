import { Suspense, type ReactNode } from 'react'
import Link from 'next/link'
import type { Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { appearanceQueries } from '@/modules/appearance/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { SignOutButton } from './sign-out-button'

const NAV = [
  { href: '/inicio', label: 'Inicio' },
  { href: '/calendario', label: 'Calendario' },
  { href: '/clientes', label: 'Clientes' },
  { href: '/configuracion/empresa', label: 'Empresa' },
  { href: '/configuracion/apariencia', label: 'Apariencia' },
  { href: '/configuracion/salones', label: 'Salones' },
  { href: '/configuracion/equipo', label: 'Equipo' },
  { href: '/configuracion/plantillas-whatsapp', label: 'Plantillas WhatsApp' },
]

export default async function V0AppLayout({ children }: { children: ReactNode }) {
  const ctx = await requireCtx()
  const modules = await appearanceQueries.getModules(ctx)
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <Suspense fallback={null}>
        <CompanyHeader />
      </Suspense>
      <AppNav ctx={ctx} notifications={modules.notifications} />
      <main className="flex-1 p-4 md:p-8">{children}</main>
    </div>
  )
}

async function CompanyHeader() {
  const company = await settingsQueries.getCompany()
  return (
    <header className="flex items-center justify-between border-b p-4 md:hidden">
      <span className="font-semibold">{company.name}</span>
    </header>
  )
}

function AppNav({ ctx, notifications }: { ctx: Ctx; notifications: boolean }) {
  const isOwner = ctx.actor.kind === 'user' && ctx.actor.role === 'OWNER'
  const items = NAV.filter((item) => {
    if (item.href === '/inicio' || item.href === '/calendario' || item.href === '/clientes') {
      return true
    }
    if (item.href === '/configuracion/plantillas-whatsapp') return isOwner && notifications
    return isOwner
  })
  return (
    <nav
      aria-label="Principal"
      className="order-last flex flex-wrap justify-center gap-x-1 border-t bg-background p-2 md:order-first md:w-56 md:flex-col md:justify-start md:gap-1 md:border-r md:border-t-0 md:p-4"
    >
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          className="flex min-h-11 items-center rounded px-3 text-sm hover:bg-muted"
        >
          {i.label}
        </Link>
      ))}
      <div className="md:mt-auto">
        <SignOutButton />
      </div>
    </nav>
  )
}
