import Link from 'next/link'
import { Suspense, type ReactNode } from 'react'
import { requireCtx } from '@/lib/authz/server'
import { settingsQueries } from '@/modules/settings/queries'

const NAV = [
  { href: '/inicio', label: 'Inicio' },
  { href: '/configuracion/empresa', label: 'Empresa' },
  { href: '/configuracion/salones', label: 'Salones' },
  { href: '/configuracion/equipo', label: 'Equipo' },
]

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-background" />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  )
}

async function AppShell({ children }: { children: ReactNode }) {
  const ctx = await requireCtx()
  const company = await settingsQueries.getCompany()
  const isOwner = ctx.actor.kind === 'user' && ctx.actor.role === 'OWNER'
  const items = isOwner ? NAV : NAV.slice(0, 1)
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <header className="flex items-center justify-between border-b p-4 md:hidden">
        <span className="font-semibold">{company.name}</span>
      </header>
      <nav
        aria-label="Principal"
        className="order-last flex justify-around border-t bg-background p-2 md:order-first md:w-56 md:flex-col md:justify-start md:gap-1 md:border-r md:border-t-0 md:p-4"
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
        <form action="/api/auth/sign-out" method="post" className="md:mt-auto">
          <button className="flex min-h-11 items-center px-3 text-sm text-muted-foreground">
            Salir
          </button>
        </form>
      </nav>
      <main className="flex-1 p-4 md:p-8">{children}</main>
    </div>
  )
}
