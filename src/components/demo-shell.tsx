import Link from 'next/link'
import type { ReactNode } from 'react'
import { PlatformShell } from '@citaagil/platform/shell'
import { cn } from 'cn'
import { SignOutButton } from '@/app/sign-out-button'

const NAV = [
  { href: '/', label: 'Inicio' },
  { href: '/componentes', label: 'Componentes' },
  { href: '/usuario', label: 'Mi usuario' },
  { href: '/configuracion', label: 'Configuración' },
] as const

function NavLinks({
  pathname,
  className,
  itemClassName,
}: {
  pathname: string
  className?: string
  itemClassName?: string
}) {
  return (
    <ul className={className}>
      {NAV.map((item) => {
        const active = pathname === item.href
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              className={cn(
                'flex min-h-11 items-center rounded-control px-3 text-sm font-medium',
                active
                  ? 'bg-muted text-foreground'
                  : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                itemClassName,
              )}
              aria-current={active ? 'page' : undefined}
            >
              {item.label}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

export function DemoShell({
  pathname,
  userName,
  userEmail,
  children,
}: {
  pathname: string
  userName: string
  userEmail: string
  children: ReactNode
}) {
  return (
    <PlatformShell
      brand={
        <div className="space-y-1 px-2 py-3">
          <div className="text-lg font-semibold tracking-tight">citaagil-core</div>
          <p className="text-xs text-muted-foreground">Platform demo</p>
        </div>
      }
      sideNav={<NavLinks pathname={pathname} className="mt-2 grid gap-1" />}
      headerMobile={
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate font-semibold">citaagil-core</div>
            <div className="truncate text-xs text-muted-foreground">{userEmail}</div>
          </div>
          <SignOutButton />
        </div>
      }
      headerDesktop={
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <span className="truncate">
            {userName} · {userEmail}
          </span>
          <SignOutButton />
        </div>
      }
      bottomNav={
        <NavLinks
          pathname={pathname}
          className="grid h-full w-full grid-cols-4"
          itemClassName="h-full justify-center rounded-none px-0.5 text-center text-[0.6875rem] leading-tight sm:text-xs"
        />
      }
    >
      {children}
    </PlatformShell>
  )
}
