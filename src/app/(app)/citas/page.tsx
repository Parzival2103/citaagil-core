import Link from 'next/link'
import { Clock } from 'lucide-react'
import { Page } from '@/components/layout/page'
import { Button, buttonVariants } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Field, controlClass } from '@/components/ui/field'
import { PageHeader } from '@/components/ui/page-header'
import { ScheduleRow } from '@/components/ui/schedule-row'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { listStackClass } from '@/components/ui/surface'
import { cn } from 'cn'
import { requireCtx } from '@/lib/authz/server'
import { mondayOffset } from '@/lib/calendar-format'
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
import { SinSalones, sinSalones } from './sin-salones'

export const instant = false

export const metadata = { title: 'Citas' }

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
      <Page>
        <SinSalones />
      </Page>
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

  const step = cn(buttonVariants({ variant: 'outline' }))
  return (
    <Page>
      <PageHeader
        title="Citas"
        description="Visitas y llamadas con clientes"
        actions={
          <Link href="/citas/nueva" className={buttonVariants()}>
            Nueva cita
          </Link>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SegmentedControl
          label="Periodo"
          items={[
            { href: href({ vista: 'dia' }), label: 'Día', active: vista === 'dia' },
            { href: href({ vista: 'semana' }), label: 'Semana', active: vista === 'semana' },
          ]}
        />
        <Link href={href({ fecha: addLocalDays(start, -days) })} className={step}>
          Anterior
        </Link>
        <Link href={href({ fecha: today })} className={step}>
          Hoy
        </Link>
        <Link href={href({ fecha: addLocalDays(start, days) })} className={step}>
          Siguiente
        </Link>
      </div>
      {manage ? (
        <form action="/citas" method="get" className="mb-4 flex flex-wrap items-end gap-2">
          <input type="hidden" name="vista" value={vista} />
          <input type="hidden" name="fecha" value={fecha} />
          {salon ? <input type="hidden" name="salon" value={salon} /> : null}
          <Field label="Vendedor" htmlFor="filtro-vendedor">
            <select name="vendedor" defaultValue={vendedor} className={controlClass}>
              <option value="">Todos</option>
              {sellers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Button type="submit" variant="outline">
            Filtrar
          </Button>
        </form>
      ) : null}
      {rows.length === 0 ? (
        <EmptyState
          title="Sin citas en estos días."
          action={
            <Link href="/citas/nueva" className={cn(buttonVariants(), 'w-fit')}>
              Agenda una
            </Link>
          }
        />
      ) : (
        <ul className={listStackClass}>
          {rows.map((r) => {
            const at = instantToLocal(r.startsAt, r.timeZone)
            return (
              <ScheduleRow
                key={r.id}
                href={`/citas/${r.id}`}
                date={at.date}
                title={r.customer.name}
                meta={`${at.time} · ${KIND_LABEL[r.kind]}`}
                metaIcon={<Clock />}
                detail={[
                  r.venue?.name ?? 'Sin salón',
                  STATUS_LABEL[r.status],
                  manage ? r.seller.name : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
            )
          })}
        </ul>
      )}
    </Page>
  )
}
