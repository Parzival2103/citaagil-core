import { Suspense } from 'react'
import type { Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { venuesQueries } from '@/modules/venues/queries'

export default async function InicioPage() {
  const ctx = await requireCtx()
  return (
    <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
      <Home ctx={ctx} />
    </Suspense>
  )
}

async function Home({ ctx }: { ctx: Ctx }) {
  const venues = await venuesQueries.listForCtx(ctx)
  return (
    <section className="grid gap-4">
      <h1 className="text-xl font-semibold">
        Hola, {ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
      </h1>
      <p className="text-muted-foreground">
        Salones a tu alcance:{' '}
        {venues.length === 0 ? 'ninguno todavía' : venues.map((v) => v.name).join(', ')}
      </p>
    </section>
  )
}
