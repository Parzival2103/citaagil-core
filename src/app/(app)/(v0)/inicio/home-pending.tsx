import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Section } from '@/components/ui/section'
import { listStackClass, raisedRowClass, surfacePanelClass } from '@/components/ui/surface'
import type { HomePending } from './home-kpis'

/** Solo P/A. V6a lo llena con abonos por revisar y apartados vencidos en revisión. */
export function HomePendingPanel({ items }: { items: HomePending[] }) {
  if (items.length === 0) return null
  return (
    <div className="mt-section md:mt-page">
      <Section id="pendientes" title="Pendientes" className={surfacePanelClass}>
        <ul className={listStackClass}>
          {items.map((item) => (
            <li key={item.id}>
              <Link href={item.href} className={raisedRowClass}>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold [overflow-wrap:anywhere]">
                    {item.title}
                  </span>
                  <span
                    className={
                      item.tone === 'danger'
                        ? 'block text-sm text-danger'
                        : 'block text-sm text-warning'
                    }
                  >
                    {item.detail}
                  </span>
                </span>
                <ChevronRight
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  )
}
