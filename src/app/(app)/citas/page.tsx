import Link from 'next/link'
import { requireCtx } from '@/lib/authz/server'
import { AppShell } from '@/components/shell/app-shell'
import { formatLongDate, mondayOffset } from '@/lib/calendar-format'
import {
  addLocalDays,
  instantToLocal,
  isValidLocalDate,
  startOfLocalDay,
  type LocalDate,
} from '@/lib/time'
import { KIND_LABEL, STATUS_LABEL } from '@/modules/appointments/domain/labels'
import { appointmentsQueries } from '@/modules/appointments/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { fieldClass, primaryButton } from '../eventos/[id]/form-styles'
import { SinSalones, sinSalones } from './sin-salones'

export const instant = false

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

export default async function CitasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const q = await searchParams
  const ctx = await requireCtx()
  const [company, venueList] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
  ])
  const tz = company.timeZone
  const today = instantToLocal(new Date(), tz).date
  const fecha = isValidLocalDate(one(q.fecha)) ? (one(q.fecha) as LocalDate) : today
  const vista = one(q.vista) === 'dia' ? 'dia' : 'semana'
  const start = vista === 'dia' ? fecha : addLocalDays(fecha, -mondayOffset(fecha))
  const days = vista === 'dia' ? 1 : 7
  const salon = venueList.some((v) => v.id === one(q.salon)) ? one(q.salon) : ''
  const manage = appointmentsQueries.canManage(ctx)
  if (sinSalones(ctx, manage)) {
    return (
      <AppShell
        venueCount={venueList.length}
        venues={[{ id: 'todos', name: 'Todos' }]}
        venue="todos"
        companyName={company.name}
        userName={ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
        current="mas"
        venueSelectAction="/citas"
      >
        <SinSalones />
      </AppShell>
    )
  }
  const vendedor = manage ? one(q.vendedor) : ''
  const [rows, sellers] = await Promise.all([
    appointmentsQueries.listRange(ctx, {
      from: startOfLocalDay(start, tz),
      to: startOfLocalDay(addLocalDays(start, days), tz),
      ...(vendedor ? { sellerId: vendedor } : {}),
      ...(salon ? { venueId: salon } : {}),
    }),
    manage ? appointmentsQueries.sellerOptions(ctx, null) : Promise.resolve([]),
  ])
  const dayList = Array.from({ length: days }, (_, i) => addLocalDays(start, i))
  const href = (p: Record<string, string>) => {
    const params = new URLSearchParams({
      vista,
      fecha,
      ...(salon ? { salon } : {}),
      ...(vendedor ? { vendedor } : {}),
      ...p,
    })
    return `/citas?${params.toString()}`
  }

  return (
    <AppShell
      venueCount={venueList.length}
      venues={[
        { id: 'todos', name: 'Todos' },
        ...venueList.map((v) => ({ id: v.id, name: v.name })),
      ]}
      venue={salon || 'todos'}
      companyName={company.name}
      userName={ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
      current="mas"
      venueSelectAction="/citas"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Citas</h1>
        <Link href="/citas/nueva" className={primaryButton}>
          Nueva cita
        </Link>
      </div>
      <nav aria-label="Periodo" className="mb-4 flex flex-wrap gap-2">
        <Link
          href={href({ vista: 'dia' })}
          aria-current={vista === 'dia' ? 'page' : undefined}
          className="inline-flex min-h-11 items-center border border-border px-3"
        >
          Día
        </Link>
        <Link
          href={href({ vista: 'semana' })}
          aria-current={vista === 'semana' ? 'page' : undefined}
          className="inline-flex min-h-11 items-center border border-border px-3"
        >
          Semana
        </Link>
        <Link
          href={href({ fecha: addLocalDays(start, -days) })}
          className="inline-flex min-h-11 items-center border border-border px-3"
        >
          Anterior
        </Link>
        <Link
          href={href({ fecha: today })}
          className="inline-flex min-h-11 items-center border border-border px-3"
        >
          Hoy
        </Link>
        <Link
          href={href({ fecha: addLocalDays(start, days) })}
          className="inline-flex min-h-11 items-center border border-border px-3"
        >
          Siguiente
        </Link>
      </nav>
      {manage ? (
        <form action="/citas" method="get" className="mb-4 flex flex-wrap items-end gap-2">
          <input type="hidden" name="vista" value={vista} />
          <input type="hidden" name="fecha" value={fecha} />
          {salon ? <input type="hidden" name="salon" value={salon} /> : null}
          <label className="grid gap-1">
            <span>Vendedor</span>
            <select name="vendedor" defaultValue={vendedor} className={fieldClass}>
              <option value="">Todos</option>
              {sellers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="min-h-11 border border-border px-3">
            Filtrar
          </button>
        </form>
      ) : null}
      {rows.length === 0 ? (
        <p className="flex flex-wrap items-center gap-x-1 text-muted-foreground">
          <span>Sin citas en estos días.</span>
          <Link
            href="/citas/nueva"
            className="inline-flex min-h-11 items-center font-semibold underline"
          >
            Agenda una
          </Link>
          <span aria-hidden="true">.</span>
        </p>
      ) : (
        dayList.map((day) => {
          const ofDay = rows.filter((r) => instantToLocal(r.startsAt, r.timeZone).date === day)
          if (ofDay.length === 0) return null
          return (
            <section key={day} className="mb-4" aria-labelledby={`dia-${day}`}>
              <h2 id={`dia-${day}`} className="text-sm font-semibold">
                {formatLongDate(day)}
              </h2>
              <ul>
                {ofDay.map((r) => (
                  <li key={r.id} className="border-t border-border">
                    <Link href={`/citas/${r.id}`} className="block min-h-11 py-3">
                      <span className="block font-semibold" style={{ overflowWrap: 'anywhere' }}>
                        {instantToLocal(r.startsAt, r.timeZone).time} · {r.customer.name}
                      </span>
                      <span className="block text-sm text-muted-foreground">
                        {KIND_LABEL[r.kind]} · {r.venue?.name ?? 'Sin salón'} ·{' '}
                        {STATUS_LABEL[r.status]}
                        {manage ? ` · ${r.seller.name}` : ''}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )
        })
      )}
    </AppShell>
  )
}
