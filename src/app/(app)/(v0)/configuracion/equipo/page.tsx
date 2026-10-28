import { Suspense } from 'react'
import { Badge } from '@/components/ui/badge'
import { PageHeader } from '@/components/ui/page-header'
import { PageSkeleton } from '@/components/ui/skeleton'
import { listStackClass } from '@/components/ui/surface'
import { cn } from 'cn'
import { authorize, isRole, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { authAccessQueries } from '@/modules/auth-access/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { UserAccessActions } from './access-form'
import { NewUser } from './user-form'
import { UserCommissionForm } from './user-commission-form'
import { UserPhoneForm } from './user-phone-form'

const ROLE_LABEL: Record<string, string> = {
  OWNER: 'Propietario',
  ADMIN: 'Administrador',
  SELLER: 'Vendedor',
}

export const metadata = { title: 'Equipo' }

export default async function TeamPage() {
  const ctx = await requireCtx()
  authorize(ctx, 'user.manage')
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TeamSettings ctx={ctx} />
    </Suspense>
  )
}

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

async function TeamSettings({ ctx }: { ctx: Ctx }) {
  const [users, venues] = await Promise.all([
    authAccessQueries.listUsers(ctx),
    venuesQueries.listForCtx(ctx),
  ])
  return (
    <>
      <PageHeader
        title="Equipo"
        description="Usuarios, roles y teléfonos de aviso"
        actions={<NewUser venues={venues.map((v) => ({ id: v.id, name: v.name }))} />}
      />
      <ul className={listStackClass}>
        {users.map((u) => {
          const role = ROLE_LABEL[u.role] ?? u.role
          const venuesLabel =
            u.role === 'OWNER'
              ? 'Todos los salones'
              : u.venueAssignments.map((a) => a.venue.name).join(', ') || 'Sin salones asignados'
          return (
            <li
              key={u.id}
              className="grid min-w-0 gap-3 rounded-card bg-card p-card shadow-sm ring-1 ring-foreground/10"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden="true"
                  className={cn(
                    'grid size-11 shrink-0 place-items-center rounded-full text-sm font-semibold',
                    avatarTone(u.name),
                  )}
                >
                  {initials(u.name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold [overflow-wrap:anywhere]">{u.name}</span>
                  <span className="block text-sm text-muted-foreground [overflow-wrap:anywhere]">
                    {venuesLabel}
                  </span>
                </span>
                <Badge className="shrink-0">{role}</Badge>
              </div>
              <UserCommissionForm userId={u.id} defaultCommissionBps={u.defaultCommissionBps} />
              <UserPhoneForm userId={u.id} name={u.name} phone={u.phone} />
              <UserAccessActions
                userId={u.id}
                name={u.name}
                role={isRole(u.role) ? u.role : 'SELLER'}
                venueIds={u.venueAssignments.map((a) => a.venueId)}
                venues={venues.map((v) => ({ id: v.id, name: v.name }))}
                canArchive={ctx.actor.kind === 'user' && u.id !== ctx.actor.id}
              />
            </li>
          )
        })}
      </ul>
    </>
  )
}
