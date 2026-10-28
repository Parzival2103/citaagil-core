import { Suspense } from 'react'
import { Users } from 'lucide-react'
import { PageHeader } from '@/components/ui/page-header'
import { PageSkeleton } from '@/components/ui/skeleton'
import { authorize, isRole, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { authAccessQueries } from '@/modules/auth-access/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { SettingsEmpty } from '../settings-empty'
import { TeamMemberCard } from './team-member-card'
import { NewUser } from './user-form'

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
  const venueOptions = venues.map((v) => ({ id: v.id, name: v.name }))
  const create = <NewUser venues={venueOptions} />
  return (
    <>
      <PageHeader
        title="Equipo"
        description="Usuarios, roles y teléfonos de aviso."
        titleAction={create}
      />
      {users.length === 0 ? (
        <SettingsEmpty
          icon={<Users className="relative size-12" strokeWidth={1.5} />}
          title="Aún no tienes usuarios en tu equipo"
          description="Agrega usuarios para que te ayuden a gestionar tus salones, citas y cobros."
          action={<NewUser venues={venueOptions} />}
        />
      ) : (
        <ul className="grid gap-3">
          {users.map((u) => (
            <TeamMemberCard
              key={u.id}
              userId={u.id}
              name={u.name}
              role={isRole(u.role) ? u.role : 'SELLER'}
              roleLabel={ROLE_LABEL[u.role] ?? u.role}
              venuesLabel={
                u.role === 'OWNER'
                  ? 'Todos los salones'
                  : u.venueAssignments.map((a) => a.venue.name).join(', ') ||
                    'Sin salones asignados'
              }
              commissionBps={u.defaultCommissionBps}
              phone={u.phone}
              venueIds={u.venueAssignments.map((a) => a.venueId)}
              venues={venueOptions}
              canArchive={ctx.actor.kind === 'user' && u.id !== ctx.actor.id}
            />
          ))}
        </ul>
      )}
    </>
  )
}
