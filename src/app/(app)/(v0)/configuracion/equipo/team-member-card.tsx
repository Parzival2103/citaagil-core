'use client'

import { Building2, Percent, Phone } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { Role } from '@/lib/authz'
import { cn } from 'cn'
import { UserAccessActions } from './access-form'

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

const ROLE_BADGE = {
  OWNER: { tone: 'neutral', filled: false },
  ADMIN: { tone: 'warning', filled: true },
  SELLER: { tone: 'info', filled: true },
} as const

export function TeamMemberCard({
  userId,
  name,
  role,
  roleLabel,
  venuesLabel,
  commissionBps,
  phone,
  venueIds,
  venues,
  canArchive,
}: {
  userId: string
  name: string
  role: Role
  roleLabel: string
  venuesLabel: string
  commissionBps: number
  phone: string | null
  venueIds: string[]
  venues: { id: string; name: string }[]
  canArchive: boolean
}) {
  const badge = ROLE_BADGE[role]
  const commission = `${commissionBps / 100} %`

  return (
    <li className="flex items-center gap-3 rounded-card bg-card p-4 shadow-sm ring-1 ring-foreground/10">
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
          <span className="min-w-0 flex-1">
            <span className="block font-semibold [overflow-wrap:anywhere]">{name}</span>
          </span>
          <Badge tone={badge.tone} filled={badge.filled} className="shrink-0">
            {roleLabel}
          </Badge>
          <UserAccessActions
            userId={userId}
            name={name}
            role={role}
            venueIds={venueIds}
            venues={venues}
            canArchive={canArchive}
            commissionBps={commissionBps}
            phone={phone}
          />
        </div>
        <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
          <Building2 className="size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 [overflow-wrap:anywhere]">{venuesLabel}</span>
        </div>
        <div className="mt-1 flex items-center gap-2 text-sm">
          <Percent className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1">Comisión por defecto</span>
          <span className="font-medium tabular-nums">{commission}</span>
        </div>
        <div className="mt-1 flex items-center gap-2 text-sm">
          <Phone className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1">Teléfono de aviso</span>
          <span className="font-medium tabular-nums">{phone || 'Sin teléfono'}</span>
        </div>
      </div>
    </li>
  )
}
