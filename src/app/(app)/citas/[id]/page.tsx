import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  Ban,
  Camera,
  Check,
  Clock,
  MapPin,
  MessageCircle,
  Phone,
  PhoneCall,
  UserRound,
  UserX,
} from 'lucide-react'
import { Page } from '@/components/layout/page'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DateMark } from '@/components/ui/date-mark'
import { IllustratedEmpty } from '@/components/ui/illustrated-empty'
import { PageHeader } from '@/components/ui/page-header'
import { Section } from '@/components/ui/section'
import { can } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { formatLongDate } from '@/lib/calendar-format'
import { isAppError } from '@/lib/errors'
import { hasPhone, NO_PHONE_LABEL } from '@/lib/phone-mx'
import { areaOn, currentPlan } from '@/lib/plan'
import { instantToLocal } from '@/lib/time'
import { KIND_LABEL, STATUS_LABEL } from '@/modules/appointments/domain/labels'
import { appointmentsQueries } from '@/modules/appointments/queries'
import { notificationsQueries } from '@/modules/notifications/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { cn } from 'cn'
import { AppointmentActions } from './appointment-actions'
import { AppointmentMessages } from './appointment-messages'

export const instant = false

export const metadata = { title: 'Cita' }

const STATUS_TONE = {
  SCHEDULED: 'info',
  DONE: 'success',
  NO_SHOW: 'warning',
  CANCELLED: 'danger',
} as const

const STATUS_ICON = {
  SCHEDULED: Clock,
  DONE: Check,
  NO_SHOW: UserX,
  CANCELLED: Ban,
} as const

const contactLinkClass = cn(
  buttonVariants({ variant: 'ghost' }),
  'w-full bg-primary/10 font-semibold text-primary-on-page hover:bg-primary/15',
)

/**
 * Se llama durante el render; en un Server Component es aceptable. Va en función aparte
 * solo para aislar `Date.now()` de la regla de lint react-hooks/purity.
 */
function hasStarted(startsAt: Date): boolean {
  return Date.now() >= startsAt.getTime()
}

export default async function CitaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const ctx = await requireCtx()
  if (!areaOn(currentPlan().name, 'appointments')) notFound()
  const appt = await appointmentsQueries.getForView(ctx, id).catch((e: unknown) => {
    if (isAppError(e) && e.code === 'NOT_FOUND') return null
    throw e
  })
  if (!appt) notFound()

  const local = instantToLocal(appt.startsAt, appt.timeZone)
  const StatusIcon = STATUS_ICON[appt.status]

  if (appt.visibility === 'row') {
    return (
      <Page>
        <PageHeader
          title={appt.sellerName}
          backHref="/citas"
          backLabel="Volver a citas"
          titleAddon={
            <Badge tone={STATUS_TONE[appt.status]} filled>
              <StatusIcon className="size-3.5" aria-hidden="true" />
              {STATUS_LABEL[appt.status]}
            </Badge>
          }
        />
        <Card className="px-4">
          <div className="flex items-start gap-3">
            <DateMark date={local.date} className="h-[5.25rem] w-16" />
            <div className="grid min-w-0 gap-1.5 pt-0.5">
              <p className="sr-only">{formatLongDate(local.date)}. </p>
              <p className="flex items-center gap-2 text-sm font-semibold tabular-nums">
                <Clock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                {local.time}
              </p>
              <p className="flex items-center gap-2 text-sm">
                {appt.kind === 'CALL' ? (
                  <PhoneCall className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                ) : (
                  <Camera className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
                {KIND_LABEL[appt.kind]}
              </p>
              <p
                className={cn(
                  'flex items-start gap-2 text-sm [overflow-wrap:anywhere]',
                  appt.venueName ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                <MapPin
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                {appt.venueName ?? 'Sin salón'}
              </p>
              <p className="flex items-start gap-2 text-sm [overflow-wrap:anywhere]">
                <UserRound
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <span>
                  Atiende: <span className="font-medium">{appt.sellerName}</span>
                </span>
              </p>
            </div>
          </div>
        </Card>
      </Page>
    )
  }

  const manage = can(ctx, 'appointment.manage')
  const venueList = await venuesQueries.listForCtx(ctx)
  const showMessages = areaOn(currentPlan().name, 'whatsapp') && can(ctx, 'message.manage')
  const [sellers, messages] = await Promise.all([
    manage ? appointmentsQueries.sellerOptions(ctx, appt.venueId) : Promise.resolve(null),
    showMessages ? notificationsQueries.forAppointment(ctx, appt.id) : Promise.resolve([]),
  ])
  const summary = `la cita de ${appt.customer.name} del ${formatLongDate(local.date)} a las ${local.time}`
  const phone = appt.customer.phone.trim()
  const extras = [
    appt.interestDate ? `Fecha de interés: ${formatLongDate(appt.interestDate)}` : null,
    appt.notes ? `Notas: ${appt.notes}` : null,
    appt.overlapOverrideReason ? `Encimada con permiso: ${appt.overlapOverrideReason}` : null,
  ].filter((line): line is string => Boolean(line))

  const actions =
    appt.status === 'SCHEDULED' ? (
      <Section id="gestionar-cita" title="Gestionar cita">
        <Card className="px-4">
          <AppointmentActions
            appointmentId={appt.id}
            summary={summary}
            date={local.date}
            time={local.time}
            today={instantToLocal(new Date(), appt.timeZone).date}
            durationMin={appt.durationMin}
            kind={appt.kind}
            venueId={appt.venueId}
            interestDate={appt.interestDate}
            notes={appt.notes}
            venues={venueList.map((v) => ({ id: v.id, name: v.name }))}
            sellers={sellers?.map((s) => ({ id: s.id, name: s.name })) ?? null}
            sellerId={appt.sellerId}
            started={hasStarted(appt.startsAt)}
          />
        </Card>
      </Section>
    ) : null

  return (
    <Page>
      <PageHeader
        title={appt.customer.name}
        backHref="/citas"
        backLabel="Volver a citas"
        titleAddon={
          <Badge tone={STATUS_TONE[appt.status]} filled>
            <StatusIcon className="size-3.5" aria-hidden="true" />
            {STATUS_LABEL[appt.status]}
          </Badge>
        }
      />
      <div className="@container">
        <div className="grid items-start gap-4 @min-[52rem]:grid-cols-[minmax(0,1fr)_22rem] @min-[52rem]:gap-6">
          <div className="grid min-w-0 gap-4">
            <Card className="px-4">
              <div className="flex items-start gap-3">
                <DateMark date={local.date} className="h-[5.25rem] w-16" />
                <div className="grid min-w-0 gap-1.5 pt-0.5">
                  <p className="sr-only">{formatLongDate(local.date)}. </p>
                  <p className="flex items-center gap-2 text-sm font-semibold tabular-nums">
                    <Clock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    {local.time} · {appt.durationMin} minutos
                  </p>
                  <p className="flex items-center gap-2 text-sm">
                    {appt.kind === 'CALL' ? (
                      <PhoneCall
                        className="size-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    ) : (
                      <Camera
                        className="size-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    )}
                    {KIND_LABEL[appt.kind]}
                  </p>
                  <p
                    className={cn(
                      'flex items-start gap-2 text-sm [overflow-wrap:anywhere]',
                      appt.venue ? 'text-foreground' : 'text-muted-foreground',
                    )}
                  >
                    <MapPin
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    {appt.venue?.name ?? 'Sin salón'}
                  </p>
                  <p className="flex items-start gap-2 text-sm [overflow-wrap:anywhere]">
                    <UserRound
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span>
                      Atiende: <span className="font-medium">{appt.seller.name}</span>
                    </span>
                  </p>
                </div>
              </div>
              <div className="mt-4 grid gap-2">
                <Link href={`/clientes/${appt.customer.id}`} className={contactLinkClass}>
                  <UserRound aria-hidden="true" />
                  Ver ficha del cliente
                </Link>
                {hasPhone(phone) ? (
                  <a
                    href={`tel:${phone}`}
                    aria-label={`Llamar al ${phone}`}
                    className={contactLinkClass}
                  >
                    <Phone aria-hidden="true" />
                    {phone}
                  </a>
                ) : (
                  <p className="flex items-center gap-2 text-sm italic text-muted-foreground">
                    <Phone className="size-4 shrink-0" aria-hidden="true" />
                    {NO_PHONE_LABEL}
                  </p>
                )}
              </div>
            </Card>
            {actions}
          </div>

          {appt.cancelReason || extras.length > 0 || showMessages ? (
            <div className="grid min-w-0 gap-4">
              {appt.cancelReason ? (
                <section
                  aria-labelledby="motivo-cancelacion"
                  className="rounded-card border border-danger bg-danger/10 px-4 py-3"
                >
                  <h2
                    id="motivo-cancelacion"
                    className="flex items-center gap-2 font-semibold text-danger"
                  >
                    <Ban className="size-4 shrink-0" aria-hidden="true" />
                    Motivo de cancelación
                  </h2>
                  <p className="mt-1 text-sm text-foreground [overflow-wrap:anywhere]">
                    {appt.cancelReason}
                  </p>
                </section>
              ) : null}

              {extras.length > 0 ? (
                <Section id="datos-cita" title="Datos de la cita">
                  <ul className="grid gap-1 text-sm">
                    {extras.map((line) => (
                      <li key={line} className="[overflow-wrap:anywhere]">
                        {line}
                      </li>
                    ))}
                  </ul>
                </Section>
              ) : null}

              {showMessages ? (
                <Section
                  id="avisos"
                  title="Avisos por WhatsApp"
                  action={
                    <span className="text-sm text-muted-foreground">
                      {messages.length === 1 ? '1 registro' : `${messages.length} registros`}
                    </span>
                  }
                >
                  {messages.length === 0 ? (
                    <IllustratedEmpty
                      icon={<MessageCircle className="relative size-12" strokeWidth={1.5} />}
                      title="Sin avisos para esta cita."
                      description="Los avisos de WhatsApp de esta cita aparecerán aquí."
                    />
                  ) : (
                    <AppointmentMessages messages={messages} />
                  )}
                </Section>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </Page>
  )
}
