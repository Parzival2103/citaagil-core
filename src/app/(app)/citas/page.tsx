import Link from 'next/link'
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { notFound } from 'next/navigation'
import { Page } from '@/components/layout/page'
import { buttonVariants } from '@/components/ui/button'
import { IllustratedEmpty } from '@/components/ui/illustrated-empty'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { cn } from 'cn'
import { AppointmentList, citaCount, rangeCaption } from './appointment-list'
import { SellerFilter } from './seller-filter'
import { requireCtx } from '@/lib/authz/server'
import { areaOn, currentPlan } from '@/lib/plan'
import { mondayOffset } from '@/lib/calendar-format'
import {
  addLocalDays,
  instantToLocal,
  isValidLocalDate,
  startOfLocalDay,
  type LocalDate,
} from '@/lib/time'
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
  if (!areaOn(currentPlan().name, 'appointments')) notFound()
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

  const currentStart = vista === 'dia' ? today : addLocalDays(today, -mondayOffset(today))
  const onCurrent = start === currentStart
  const step = cn(
    buttonVariants({ variant: 'outline' }),
    'w-full justify-center px-2 @min-[36rem]:w-auto',
  )
  const todayStep = cn(
    step,
    onCurrent &&
      'border-transparent bg-primary/10 font-semibold text-primary-on-page hover:bg-primary/15',
  )

  return (
    <Page>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">Citas</h1>
          <p className="mt-1 text-muted-foreground">Visitas y llamadas con clientes</p>
        </div>
        <Link href="/citas/nueva" className={cn(buttonVariants(), 'shrink-0')}>
          <Plus aria-hidden="true" />
          Nueva cita
        </Link>
      </div>
      <div className="@container mb-4">
        <div className="flex flex-col gap-2 @min-[40rem]:flex-row @min-[40rem]:flex-wrap @min-[40rem]:items-center @min-[56rem]:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              label="Periodo"
              appearance="soft"
              items={[
                { href: href({ vista: 'dia' }), label: 'Día', active: vista === 'dia' },
                { href: href({ vista: 'semana' }), label: 'Semana', active: vista === 'semana' },
              ]}
            />
            <nav aria-label="Rango" className="grid w-full grid-cols-3 gap-1 @min-[36rem]:w-auto">
              <Link href={href({ fecha: addLocalDays(start, -days) })} className={step}>
                <ChevronLeft aria-hidden="true" />
                Anterior
              </Link>
              <Link
                href={href({ fecha: today })}
                className={todayStep}
                aria-current={onCurrent ? 'true' : undefined}
              >
                Hoy
              </Link>
              <Link href={href({ fecha: addLocalDays(start, days) })} className={step}>
                Siguiente
                <ChevronRight aria-hidden="true" />
              </Link>
            </nav>
          </div>
          {manage ? (
            <SellerFilter
              sellers={sellers}
              value={vendedor}
              vista={vista}
              fecha={fecha}
              salon={salon}
            />
          ) : null}
        </div>
      </div>
      {rows.length === 0 ? (
        <IllustratedEmpty
          icon={<CalendarDays className="relative size-12" strokeWidth={1.5} />}
          title="Sin citas en estos días."
          description="Las citas de este periodo aparecerán aquí."
          action={
            <Link href="/citas/nueva" className={cn(buttonVariants(), 'w-fit')}>
              Agenda una
            </Link>
          }
        />
      ) : (
        <div className="grid gap-3">
          <div className="flex items-start justify-between gap-3 px-1 text-sm">
            <p className="flex min-w-0 items-start gap-2">
              <CalendarDays
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <span>{rangeCaption(vista, start)}</span>
            </p>
            <span className="shrink-0 text-muted-foreground">{citaCount(rows.length)}</span>
          </div>
          <AppointmentList rows={rows} showSeller={manage} />
        </div>
      )}
    </Page>
  )
}
