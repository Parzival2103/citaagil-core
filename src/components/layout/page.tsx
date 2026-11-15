import type { ReactNode } from 'react'
import { cn } from 'cn'

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn('mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 md:py-6 lg:px-8', className)}
    >
      {children}
    </div>
  )
}

export function PageGrid({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="grid gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div className="min-w-0">{children}</div>
      {aside ? <div className="min-w-0 lg:sticky lg:top-6">{aside}</div> : null}
    </div>
  )
}
