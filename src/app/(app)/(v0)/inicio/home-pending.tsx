import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Section } from '@/components/ui/section'
import { cn } from 'cn'
import type { HomePending } from './home-kpis'

const TONE = {
  warning: 'text-warning',
  danger: 'text-danger',
} as const

/** Solo P/A. El orden lo arma `loadHomePending`; aquí solo cambia la jerarquía visual. */
export function HomePendingPanel({ items }: { items: HomePending[] }) {
  if (items.length === 0) return null
  return (
    <div className="mt-section md:mt-page">
      <Section id="pendientes" title="Pendientes">
        <div className="overflow-hidden rounded-card bg-card shadow-sm ring-1 ring-foreground/10">
          <ul className="divide-y divide-border">
            {items.map((item) => {
              const secondary = [item.context, item.when].filter(Boolean).join(' · ')
              return (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    className="flex min-h-[4.5rem] items-center gap-3 px-3 py-2"
                  >
                    <span className="min-w-0 flex-1">
                      {item.person ? (
                        <>
                          <span className="block font-semibold [overflow-wrap:anywhere]">
                            {item.person}
                          </span>
                          <span className={cn('block text-sm', TONE[item.tone])}>{item.title}</span>
                          {secondary ? (
                            <span className="block text-sm text-muted-foreground">{secondary}</span>
                          ) : null}
                        </>
                      ) : (
                        <>
                          <span
                            className={cn(
                              'block font-semibold [overflow-wrap:anywhere]',
                              TONE[item.tone],
                            )}
                          >
                            {item.title}
                          </span>
                          <span className="block text-sm text-muted-foreground">{item.detail}</span>
                        </>
                      )}
                    </span>
                    <ChevronRight
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      </Section>
    </div>
  )
}
