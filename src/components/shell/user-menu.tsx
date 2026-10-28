'use client'

import { Menu } from '@base-ui/react/menu'
import { UserRound } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { signOut } from '@/lib/auth-client'
import { cn } from 'cn'

/** Botón de cuenta. Hoy solo cierra la sesión; el menú queda listo para más opciones. */
export function UserMenu({ userName }: { userName?: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)

  function closeSession() {
    setPending(true)
    void signOut().then(({ error }) => {
      if (error) {
        setPending(false)
        return
      }
      router.replace('/login')
      router.refresh()
    })
  }

  return (
    <div className="flex items-center gap-2">
      {userName ? (
        <span className="hidden max-w-40 truncate text-sm text-muted-foreground md:inline">
          {userName}
        </span>
      ) : null}
      <Menu.Root>
        <Menu.Trigger
          aria-label="Cuenta"
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-border bg-card text-foreground data-popup-open:bg-muted"
        >
          <UserRound aria-hidden="true" className="size-5" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner
            side="bottom"
            align="end"
            sideOffset={8}
            collisionPadding={8}
            className="z-50"
          >
            <Menu.Popup
              aria-label="Cuenta"
              className="min-w-44 overflow-hidden rounded-lg border border-border-control bg-card py-1 text-card-foreground shadow-lg outline-none"
            >
              <Menu.Item
                disabled={pending}
                onClick={closeSession}
                className={cn(
                  'flex min-h-11 w-full cursor-pointer items-center px-3 text-left text-sm font-medium text-destructive outline-none data-highlighted:bg-muted',
                  pending && 'opacity-60',
                )}
              >
                {pending ? 'Cerrando sesión…' : 'Cerrar sesión'}
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </div>
  )
}
