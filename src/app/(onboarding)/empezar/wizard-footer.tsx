import type { ReactNode } from 'react'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { cn } from 'cn'

/** Barra fija abajo. Va dentro del `<form>` del paso, así que el botón principal lo envía. */
export function WizardFooter({
  backHref,
  children,
}: {
  backHref: string | null
  children: ReactNode
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 border-t border-border bg-background px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
      <div className="mx-auto flex w-full max-w-lg items-center gap-3">
        {backHref ? (
          <Link href={backHref} className={cn(buttonVariants({ variant: 'outline' }), 'px-5')}>
            Atrás
          </Link>
        ) : null}
        <div className="flex min-w-0 flex-1 justify-end gap-3">{children}</div>
      </div>
    </div>
  )
}
