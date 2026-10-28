'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Building2 } from 'lucide-react'
import { controlClass } from '@/components/ui/field'
import { cn } from 'cn'
import { showsVenueSelect, venueHref } from './nav'

export function VenueSelect({
  venues,
  variant = 'inline',
}: {
  venues: { id: string; name: string }[]
  /** `bar`: fila completa bajo la identidad, en el teléfono. */
  variant?: 'inline' | 'bar'
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const search = searchParams.toString()
  const current = searchParams.get('salon')

  if (!showsVenueSelect(pathname) || venues.length < 2) return null

  const value = current && venues.some((v) => v.id === current) ? current : 'todos'
  const preserve = Array.from(searchParams.entries()).filter(([name]) => name !== 'salon')
  const bar = variant === 'bar'

  return (
    <form action={pathname} method="get" className={bar ? 'min-w-0' : undefined}>
      {preserve.map(([name, val]) => (
        <input key={`${name}:${val}`} type="hidden" name={name} value={val} />
      ))}
      <label className={bar ? 'relative block' : undefined}>
        <span className="sr-only">Salón</span>
        {bar ? (
          <Building2
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
        ) : null}
        <select
          name="salon"
          aria-label="Salón"
          key={value}
          defaultValue={value}
          onChange={(event) => {
            router.push(venueHref(pathname, search, event.target.value))
          }}
          className={cn(controlClass, bar ? 'w-full pl-10' : 'w-auto max-w-44')}
        >
          <option value="todos">Todos los salones</option>
          {venues.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="sr-only">
        Ver salón
      </button>
    </form>
  )
}
