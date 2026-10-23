'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { controlClass } from '@/components/ui/field'
import { showsVenueSelect, venueHref } from './nav'

export function VenueSelect({ venues }: { venues: { id: string; name: string }[] }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const search = searchParams.toString()
  const current = searchParams.get('salon')

  if (!showsVenueSelect(pathname) || venues.length < 2) return null

  const value = current && venues.some((v) => v.id === current) ? current : 'todos'
  const preserve = Array.from(searchParams.entries()).filter(([name]) => name !== 'salon')

  return (
    <form action={pathname} method="get">
      {preserve.map(([name, val]) => (
        <input key={`${name}:${val}`} type="hidden" name={name} value={val} />
      ))}
      <label>
        <span className="sr-only">Salón</span>
        <select
          name="salon"
          aria-label="Salón"
          key={value}
          defaultValue={value}
          onChange={(event) => {
            router.push(venueHref(pathname, search, event.target.value))
          }}
          className={`${controlClass} w-auto max-w-44`}
        >
          <option value="todos">Todos</option>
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
