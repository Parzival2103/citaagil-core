'use client'

import { useRouter } from 'next/navigation'
import { UserRound } from 'lucide-react'
import { controlClass } from '@/components/ui/field'

export function SellerFilter({
  sellers,
  value,
  vista,
  fecha,
  salon,
}: {
  sellers: { id: string; name: string }[]
  value: string
  vista: string
  fecha: string
  salon: string
}) {
  const router = useRouter()

  return (
    <label className="grid min-w-0 gap-1.5 sm:min-w-56">
      <span className="sr-only">Vendedor</span>
      <span className="relative block">
        <UserRound
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <select
          aria-label="Vendedor"
          value={value}
          className={`${controlClass} pl-9`}
          onChange={(event) => {
            const params = new URLSearchParams({ vista, fecha })
            if (salon) params.set('salon', salon)
            if (event.target.value) params.set('vendedor', event.target.value)
            router.push(`/citas?${params.toString()}`)
          }}
        >
          <option value="">Todos</option>
          {sellers.map((seller) => (
            <option key={seller.id} value={seller.id}>
              {seller.name}
            </option>
          ))}
        </select>
      </span>
    </label>
  )
}
