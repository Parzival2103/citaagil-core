import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { hasPhone, NO_PHONE_LABEL } from '@/lib/phone-mx'
import { cn } from 'cn'

export const STAGE_LABEL: Record<string, string> = {
  CONTACTADO: 'Contactado',
  COTIZADO: 'Cotizado',
  SEGUIMIENTO: 'Seguimiento',
  GANADO: 'Ganado',
  PERDIDO: 'Perdido',
}

export const STAGE_TONE = {
  CONTACTADO: 'info',
  COTIZADO: 'neutral',
  SEGUIMIENTO: 'warning',
  GANADO: 'success',
  PERDIDO: 'danger',
} as const

const AVATAR = [
  'bg-primary/15 text-primary-on-page',
  'bg-info/15 text-info',
  'bg-success/15 text-success',
  'bg-warning/20 text-warning',
  'bg-danger/15 text-[var(--danger)]',
]

export function customerInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase()
  return `${words[0]![0] ?? ''}${words[1]![0] ?? ''}`.toUpperCase()
}

export function customerAvatarClass(name: string): string {
  let n = 0
  for (const char of name) n = (n * 33 + char.charCodeAt(0)) >>> 0
  return AVATAR[n % AVATAR.length] ?? AVATAR[0]!
}

export function CustomerList({
  customers,
}: {
  customers: { id: string; name: string; phone: string; pipelineStage: string }[]
}) {
  return (
    <ul aria-label="Clientes" className="grid gap-2">
      {customers.map((customer) => {
        const stage = STAGE_LABEL[customer.pipelineStage] ?? customer.pipelineStage
        const tone = STAGE_TONE[customer.pipelineStage as keyof typeof STAGE_TONE] ?? 'neutral'
        return (
          <li key={customer.id}>
            <Link
              href={`/clientes/${customer.id}`}
              className="flex min-h-16 items-center gap-3 rounded-card bg-card px-3 py-3 shadow-sm ring-1 ring-foreground/10"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'grid size-11 shrink-0 place-items-center rounded-full text-sm font-semibold',
                  customerAvatarClass(customer.name),
                )}
              >
                {customerInitials(customer.name)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold leading-snug [overflow-wrap:anywhere]">
                  {customer.name}
                </span>
                <span className="block text-sm text-muted-foreground">
                  {hasPhone(customer.phone) ? (
                    customer.phone
                  ) : (
                    <span className="italic">{NO_PHONE_LABEL}</span>
                  )}
                </span>
              </span>
              <Badge tone={tone} filled className="shrink-0">
                <span className="size-2 rounded-full bg-current" aria-hidden="true" />
                {stage}
              </Badge>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
