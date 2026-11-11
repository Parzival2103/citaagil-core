import type { ReactNode } from 'react'
import { hasPhone, NO_PHONE_LABEL } from '@/lib/phone-mx'
import type { DuplicateMatch } from '@/modules/customers/queries'

/**
 * Coincidencias por teléfono. `live` = sugerencia mientras se escribe (`role="status"`, no
 * interrumpe); sin `live` = aviso del servidor al guardar (`role="alert"`).
 */
export function DuplicateMatches({
  matches,
  live,
  renderAction,
  children,
}: {
  matches: DuplicateMatch[]
  live: boolean
  renderAction: (match: DuplicateMatch) => ReactNode
  children?: ReactNode
}) {
  return (
    <div className="border border-warning bg-card p-3" role={live ? 'status' : 'alert'}>
      <p className="font-semibold">Ya existe un cliente con este teléfono:</p>
      <ul className="mt-1 grid gap-2">
        {matches.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-2">
            <span className="break-words">
              {m.name} ·{' '}
              {hasPhone(m.phone) ? (
                m.phone
              ) : (
                <span className="text-muted-foreground italic">{NO_PHONE_LABEL}</span>
              )}
            </span>
            {renderAction(m)}
          </li>
        ))}
      </ul>
      {children}
    </div>
  )
}
