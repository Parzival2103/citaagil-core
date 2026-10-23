import Link from 'next/link'
import { Section } from '@/components/ui/section'
import type { HomePending } from './home-kpis'

/** Solo P/A. V5.5 lo llama con `[]`; V6 lo llena primero con «Mensajes inciertos». */
export function HomePendingPanel({ items }: { items: HomePending[] }) {
  if (items.length === 0) return null
  return (
    <div className="mt-6 md:mt-8">
      <Section id="pendientes" title="Pendientes">
        <ul>
          {items.map((item) => (
            <li key={item.id} className="border-t border-border">
              <Link href={item.href} className="block min-h-11 py-3">
                <span className="block font-semibold [overflow-wrap:anywhere]">{item.title}</span>
                <span
                  className={
                    item.tone === 'danger'
                      ? 'block text-sm text-danger'
                      : 'block text-sm text-warning'
                  }
                >
                  {item.detail}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  )
}
