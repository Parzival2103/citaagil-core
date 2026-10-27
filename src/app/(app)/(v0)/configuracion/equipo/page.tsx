import { Suspense } from 'react'
import { PageHeader } from '@/components/ui/page-header'
import { PageSkeleton } from '@/components/ui/skeleton'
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
      <ul className="grid gap-3 md:grid-cols-2">
        {users.map((u) => (
          <li key={u.id} className="rounded-lg bg-card p-4 ring-1 ring-foreground/10">
            <div className="font-semibold [overflow-wrap:anywhere]">
              {u.name} · {ROLE_LABEL[u.role] ?? u.role}
            </div>
            <div className="text-sm text-muted-foreground">
              {u.role === 'OWNER'
                ? 'Todos los salones'
                : u.venueAssignments.map((a) => a.venue.name).join(', ') || 'Sin salones asignados'}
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
        ))}
      </ul>
    </>
  )
}
