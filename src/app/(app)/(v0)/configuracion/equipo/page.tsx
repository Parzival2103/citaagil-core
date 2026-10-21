import { Suspense } from 'react'
import { authorize, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { authAccessQueries } from '@/modules/auth-access/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { UserForm } from './user-form'
import { UserPhoneForm } from './user-phone-form'

const ROLE_LABEL: Record<string, string> = {
  OWNER: 'Propietario',
  ADMIN: 'Administrador',
  SELLER: 'Vendedor',
}

export default async function TeamPage() {
  const ctx = await requireCtx()
  authorize(ctx, 'user.manage')
  return (
    <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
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
    <section className="grid max-w-xl gap-6">
      <h1 className="text-xl font-semibold">Equipo</h1>
      <ul className="grid gap-2">
        {users.map((u) => (
          <li key={u.id} className="rounded border p-3">
            <div>
              {u.name} · {ROLE_LABEL[u.role] ?? u.role}
            </div>
            <div className="text-sm text-muted-foreground">
              {u.role === 'OWNER'
                ? 'Todos los salones'
                : u.venueAssignments.map((a) => a.venue.name).join(', ') || 'Sin salones asignados'}
            </div>
            <UserPhoneForm userId={u.id} name={u.name} phone={u.phone} />
          </li>
        ))}
      </ul>
      <UserForm venues={venues.map((v) => ({ id: v.id, name: v.name }))} />
    </section>
  )
}
