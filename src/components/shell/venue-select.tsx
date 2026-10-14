'use client'

import { useRouter } from 'next/navigation'

export function VenueSelect({
  venues,
  venue,
  action,
  preserve,
}: {
  venues: { id: string; name: string }[]
  venue: string
  action: string
  preserve: Record<string, string>
}) {
  const router = useRouter()

  function go(next: string) {
    const params = new URLSearchParams()
    for (const [name, value] of Object.entries(preserve)) params.set(name, value)
    if (next !== 'todos') params.set('salon', next)
    const query = params.toString()
    router.push(query ? `${action}?${query}` : action)
  }

  return (
    <form action={action} method="get">
      {Object.entries(preserve).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <label>
        <span className="sr-only">Salón</span>
        <select
          name="salon"
          aria-label="Salón"
          key={venue}
          defaultValue={venue}
          onChange={(event) => go(event.target.value)}
          className="min-h-11 max-w-44 border border-border bg-card px-2 text-base"
        >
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
