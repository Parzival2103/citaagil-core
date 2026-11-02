import type { ReactNode } from 'react'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { cn } from 'cn'

/**
 * Pie del paso. En móvil queda fijo al borde inferior; en escritorio vive dentro de la
 * tarjeta, separado por una línea y pegado abajo. Va dentro del `<form>` del paso, así que
 * el botón principal lo envía.
 */
export function WizardFooter({
  backHref,
  children,
}: {
  backHref: string | null
  children: ReactNode
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-card/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur md:static md:z-auto md:-mx-10 md:mt-auto md:border-t md:bg-transparent md:px-10 md:pb-6 md:pt-5 md:backdrop-blur-none">
      <div className="mx-auto flex w-full max-w-lg items-center gap-3 md:max-w-none">
        {backHref ? (
          <Link
            href={backHref}
            className={cn(buttonVariants({ variant: 'outline' }), 'min-w-24 justify-center px-5')}
          >
            Atrás
          </Link>
        ) : null}
        <div className="flex min-w-0 flex-1 justify-end gap-3">{children}</div>
      </div>
    </div>
  )
}
