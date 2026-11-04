import Link from 'next/link'
import { notFound } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import type { Role } from '@/lib/authz'
import { areaOn, currentPlan } from '@/lib/plan'
import { authAccessQueries } from '@/modules/auth-access/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { cn } from 'cn'
import { loadWizard } from '../wizard'
import { WizardFooter } from '../wizard-footer'
import { WizardFrame } from '../wizard-frame'
import { TeamStepForm } from './team-step-form'

export const instant = false
export const metadata = { title: 'Tu equipo' }

const ROLE_LABEL: Record<Role, string> = {
  ADMIN: 'Administrador',
  SELLER: 'Vendedor',
  OWNER: 'Propietario',
}

export default async function TeamStepPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const plan = currentPlan()
  if (!areaOn(plan.name, 'catalog')) notFound()
  const q = await searchParams
  const volver = q.volver === 'inicio'
  const { ctx, bar, position, total, prev, next } = await loadWizard('equipo')
  const [users, venues] = await Promise.all([
    authAccessQueries.listUsers(ctx),
    venuesQueries.listForCtx(ctx),
  ])
  const members = users.filter((u) => u.role !== 'OWNER')
  const full = users.length >= plan.maxUsers
  const forward = volver ? '/inicio' : next
  return (
    <WizardFrame
      title="Tu equipo"
      description="Da de alta a quien te ayuda a vender. Entran con una contraseña temporal y eligen la suya al primer acceso."
      bar={bar}
      position={position}
      total={total}
    >
      <div className="grid gap-5">
        <p className="inline-flex w-fit items-center rounded-full bg-muted px-3 py-1 text-sm font-medium">
          {users.length} de {plan.maxUsers} usuarios
        </p>
        {members.length > 0 ? (
          <ul className="grid gap-2" aria-label="Usuarios agregados">
            {members.map((m) => (
              <li
                key={m.id}
                className="flex items-center gap-3 rounded-card border border-border bg-card px-4 py-3"
              >
                <span
                  aria-hidden="true"
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-semibold text-primary"
                >
                  {m.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="grid min-w-0">
                  <span className="truncate text-sm font-medium">{m.name}</span>
                  <span className="truncate text-sm text-muted-foreground">
                    {ROLE_LABEL[m.role as Role]} · {m.email}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <TeamStepForm venues={venues.map((v) => ({ id: v.id, name: v.name }))} disabled={full} />
      </div>
      <WizardFooter backHref={volver ? '/inicio' : prev}>
        <Link
          href={forward}
          className={cn(
            buttonVariants({ variant: members.length ? 'default' : 'ghost' }),
            'min-w-32 justify-center',
          )}
        >
          {members.length ? 'Continuar' : 'Hacerlo después'}
        </Link>
      </WizardFooter>
    </WizardFrame>
  )
}
