import { Suspense } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AlertTriangle, CheckCircle2, Clock, FlaskConical, Loader2, Unplug } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Card, CardContent } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page-header'
import { PageSkeleton } from '@/components/ui/skeleton'
import { authorize } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { areaOn, currentPlan } from '@/lib/plan'
import { cn } from 'cn'
import { describeWhatsApp } from '@/modules/notifications/providers'
import { ConnectionRefresher } from './connection-refresher'
import { connectionView, type ConnectionView } from './connection-view'

export const metadata = { title: 'WhatsApp' }

/**
 * Diseño WhatsApp §4: el Propietario ve si el número está conectado y, si no, escanea el QR.
 * `Cache-Control: no-store` para esta ruta vive en `next.config.ts` (el QR vincula el número).
 */
export default async function WhatsAppConnectionPage() {
  const ctx = await requireCtx()
  authorize(ctx, 'whatsapp.connect')
  if (!areaOn(currentPlan().name, 'whatsapp')) notFound()
  return (
    <>
      <PageHeader title="WhatsApp" description="Número que manda los avisos" />
      <Suspense fallback={<PageSkeleton />}>
        <Connection />
      </Suspense>
    </>
  )
}

const ICON = {
  connected: CheckCircle2,
  waiting_qr: Clock,
  starting: Loader2,
  error: AlertTriangle,
  unconfigured: Unplug,
  simulated: FlaskConical,
} as const

async function Connection() {
  // Llamada al proveedor en servidor, fuera de transacción; nunca lanza. Al navegador solo llega
  // el QR (data URL ya validada), nunca el token ni la URL de la instancia.
  const view = connectionView(await describeWhatsApp())
  if (view.kind === 'connected') return <ConnectedPanel view={view} />
  const Icon = ICON[view.kind]
  return (
    <Card>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Badge tone={view.badge.tone} filled>
            <Icon aria-hidden="true" className="size-4" />
            {view.badge.label}
          </Badge>
        </div>
        <Body view={view} />
      </CardContent>
    </Card>
  )
}

/** Estado «Conectado»: icono grande, título, qué sale desde aquí y accesos. Sin datos que el proveedor no entrega. */
function ConnectedPanel({ view }: { view: Extract<ConnectionView, { kind: 'connected' }> }) {
  return (
    <Card className="w-full max-w-2xl">
      <CardContent className="grid gap-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="flex size-24 items-center justify-center rounded-full bg-success/15 text-success">
            <CheckCircle2 aria-hidden="true" className="size-14" />
          </span>
          <div className="grid justify-items-center gap-2">
            <h2 className="text-xl font-semibold">WhatsApp conectado</h2>
            <Badge tone={view.badge.tone} filled>
              {view.badge.label}
            </Badge>
          </div>
          <p>{view.message}</p>
        </div>
        <section aria-labelledby="whatsapp-sale" className="grid gap-2 border-t pt-4">
          <h3 id="whatsapp-sale" className="font-semibold">
            Qué sale desde aquí
          </h3>
          <ul className="grid list-disc gap-1 pl-5">
            <li>
              Avisos de citas para el personal: al registrar, 1 hora antes, 30 minutos antes, al
              inicio y al reprogramar.
            </li>
            <li>Cada aviso se puede editar o apagar en las plantillas.</li>
          </ul>
        </section>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Link
            href="/configuracion/plantillas-whatsapp"
            className={cn(buttonVariants({ variant: 'outline' }), 'w-full sm:w-fit')}
          >
            Editar plantillas
          </Link>
          <Link
            href="/mensajes"
            className={cn(buttonVariants({ variant: 'outline' }), 'w-full sm:w-fit')}
          >
            Ver mensajes enviados
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}

function Body({ view }: { view: ConnectionView }) {
  switch (view.kind) {
    case 'waiting_qr':
      return (
        <div className="grid gap-4">
          <h2 className="text-lg font-semibold">{view.message}</h2>
          <ol className="grid list-decimal gap-1 pl-5">
            {view.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          {view.qr ? (
            // data URL generada al pedir la página y sin caché: `next/image` no aplica. El fondo
            // claro se queda en modo oscuro porque el lector del teléfono lo necesita.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={view.qr}
              alt="Código QR para vincular WhatsApp"
              width={280}
              height={280}
              className="mx-auto aspect-square h-auto w-full max-w-[280px] rounded-md bg-white p-2"
            />
          ) : (
            <Callout tone="info">{view.pending}</Callout>
          )}
          <ConnectionRefresher key={view.kind} label="Actualizar código" />
        </div>
      )
    case 'starting':
      return (
        <div className="grid gap-4">
          <p>{view.message}</p>
          <ConnectionRefresher key={view.kind} label="Actualizar" />
        </div>
      )
    case 'error':
      return (
        <Callout tone="danger" className="grid gap-1">
          <p className="font-semibold [overflow-wrap:anywhere]">{view.message}</p>
          <p>{view.help}</p>
        </Callout>
      )
    default:
      return <p>{view.message}</p>
  }
}
