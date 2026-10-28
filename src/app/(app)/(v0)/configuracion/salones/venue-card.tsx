'use client'

import { Clock, Users, Wallet } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { cn } from 'cn'
import { EditVenue, type VenueFormValues } from './venue-form'

const AVATAR = [
  'bg-primary/15 text-primary-on-page',
  'bg-info/15 text-info',
  'bg-success/15 text-success',
  'bg-warning/20 text-warning',
  'bg-danger/15 text-[var(--danger)]',
]

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase()
  return `${words[0]![0] ?? ''}${words[1]![0] ?? ''}`.toUpperCase()
}

function avatarTone(name: string): string {
  let n = 0
  for (const char of name) n = (n * 33 + char.charCodeAt(0)) >>> 0
  return AVATAR[n % AVATAR.length] ?? AVATAR[0]!
}

export function VenueCard({
  id,
  name,
  capacity,
  rent,
  setupMin,
  cleanupMin,
  deposit,
  values,
}: {
  id: string
  name: string
  capacity: number
  rent: string
  setupMin: number
  cleanupMin: number
  deposit: string
  values: VenueFormValues
}) {
  const facts = [
    { icon: Users, text: `Capacidad: ${capacity} personas` },
    { icon: Clock, text: `Se renta: ${rent}` },
    { icon: Clock, text: `Montaje: ${setupMin} min · Limpieza: ${cleanupMin} min` },
    { icon: Wallet, text: `Anticipo: ${deposit}` },
  ]

  return (
    <li className="rounded-card bg-card shadow-sm ring-1 ring-foreground/10">
      <EditVenue
        id={id}
        values={values}
        actions={(openEdit) => (
          <div className="flex items-center gap-3 p-4">
            <span
              aria-hidden="true"
              className={cn(
                'grid size-11 shrink-0 place-items-center self-center rounded-full text-sm font-semibold',
                avatarTone(name),
              )}
            >
              {initials(name)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="min-w-0 flex-1 text-base font-semibold [overflow-wrap:anywhere]">
                  {name}
                </h2>
                <button
                  type="button"
                  className={cn(buttonVariants({ variant: 'outline' }), 'shrink-0')}
                  onClick={openEdit}
                >
                  Editar
                </button>
              </div>
              <ul className="mt-2 grid gap-1.5 text-sm text-muted-foreground">
                {facts.map((fact) => (
                  <li key={fact.text} className="flex items-center gap-2">
                    <fact.icon className="size-4 shrink-0" aria-hidden="true" />
                    <span>{fact.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      />
    </li>
  )
}
