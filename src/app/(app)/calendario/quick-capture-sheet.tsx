'use client'

import { useActionState, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { DuplicateMatch } from '@/modules/customers/queries'
import type { Result } from '@/lib/result'
import type { QuickCaptureResult } from '@/usecases/quick-capture'
import { panelFrame } from '@/components/calendar/day-sheet'
import { PanelHeader, closeCalendarPanel } from '@/components/calendar/panel-header'
import { Button, buttonVariants } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { ContinueDialog } from '@/components/ui/floating-dialog'
import { PhoneField } from '@/components/phone-field'
import { samePhone } from '@/lib/phone-mx'
import { FormError } from '@/components/ui/form-alert'
import { cn } from 'cn'
import { DuplicateMatches } from '../duplicate-matches'
import { submitFailedResult } from '../submit-failure'
import { usePhoneMatches } from '../use-phone-matches'
import { createDraftAction } from './actions'

/** Qué botón guardó: «Guardar y continuar» abre el evento; «Guardar borrador» abre la ventana. */
type SaveIntent = 'draft' | 'continue'

/**
 * `duplicate` es el último aviso de teléfono repetido que respondió el servidor. Un rechazo
 * posterior (por ejemplo, fecha tomada) no lo borra: así el aviso y «Crear uno nuevo de todos
 * modos» siguen ahí al corregir la fecha.
 */
type SheetState = {
  result: Result<QuickCaptureResult> | null
  duplicate: DuplicateMatch[] | null
  intent: SaveIntent
}

const INITIAL_STATE: SheetState = { result: null, duplicate: null, intent: 'draft' }

export function QuickCaptureSheet({
  closeHref,
  date,
  today,
  venues,
  showVenueField,
  defaultVenueId,
  blockHref,
}: {
  closeHref: string
  date: string
  /** Hoy en la zona de la empresa: el servidor no registra días anteriores (Hallazgo 22). */
  today: string
  venues: { id: string; name: string }[]
  showVenueField: boolean
  defaultVenueId: string
  blockHref: string | null
}) {
  const router = useRouter()
  const [state, action, pending] = useActionState(
    async (prev: SheetState, formData: FormData): Promise<SheetState> => {
      // Sin `intent` (Enter, «Usar este cliente») vale «Guardar borrador» (P6).
      const intent: SaveIntent = formData.get('intent') === 'continue' ? 'continue' : 'draft'
      let result: Result<QuickCaptureResult>
      try {
        result = await createDraftAction(prev.result, formData)
      } catch (e) {
        result = await submitFailedResult(e)
      }
      // «Guardar y continuar»: abre el evento solo con la respuesta del servidor ya en la mano.
      if (intent === 'continue' && result.ok && result.data.kind === 'created')
        router.push(`/eventos/${result.data.eventId}`)
      const duplicate = result.ok
        ? result.data.kind === 'duplicate'
          ? result.data.matches
          : null
        : prev.duplicate
      return { result, duplicate, intent }
    },
    INITIAL_STATE,
  )
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  // Controlados, como nombre y teléfono: `<form action>` vacía en React 19 los campos no
  // controlados al terminar la acción, aunque el servidor responda con error (C-9).
  const [interestDate, setInterestDate] = useState(date)
  const [venueId, setVenueId] = useState(defaultVenueId)
  // Estado derivado de props: la página no remonta la hoja al tocar otro día o cambiar el filtro
  // de salón (navegación suave), así que la fecha y el salón siguen al prop cuando este cambia.
  // Nombre, teléfono y el resultado del servidor no se tocan.
  const [seenProps, setSeenProps] = useState({ date, defaultVenueId })
  if (seenProps.date !== date || seenProps.defaultVenueId !== defaultVenueId) {
    setSeenProps({ date, defaultVenueId })
    setInterestDate(date)
    setVenueId(defaultVenueId)
  }
  const [confirmedPhone, setConfirmedPhone] = useState<string | null>(null)
  const live = usePhoneMatches(phone)
  const result = state.result

  // Guardado: el servidor respondió `created`. Desde aquí el formulario no admite otro envío
  // (otro borrador en la misma fecha chocaría con EVT-RN-03).
  const createdId = result?.ok && result.data.kind === 'created' ? result.data.eventId : null
  const saved = createdId !== null
  const [dismissed, setDismissed] = useState(false)
  const dialogOpen = saved && state.intent === 'draft' && !dismissed
  // Con «Guardar y continuar» el envío termina al navegar: no queda bloqueado si se vuelve atrás.
  const busy = pending || (saved && state.intent === 'draft')

  const duplicate = state.duplicate
  const alertPhone =
    duplicate && duplicate.length > 0 && duplicate.every((m) => m.phone === duplicate[0]?.phone)
      ? (duplicate[0]?.phone ?? null)
      : null
  const confirmDuplicate =
    confirmedPhone !== null && samePhone(phone, confirmedPhone) && samePhone(phone, alertPhone)

  // C-7: el aviso del servidor vale solo para el teléfono con que se guardó. Si el usuario lo
  // cambió, manda la sugerencia en vivo del número nuevo.
  const serverMatches =
    duplicate && duplicate.length > 0 && alertPhone !== null && samePhone(phone, alertPhone)
      ? duplicate
      : null

  // Botón de envío del mismo formulario: el FormData lleva `customerId` y no se valida `required`
  // (el nombre no hace falta cuando se elige un cliente existente). Guarda como «Guardar borrador».
  const renderUseCustomer = (m: DuplicateMatch) => (
    <Button
      type="submit"
      variant="outline"
      name="customerId"
      value={m.id}
      formNoValidate
      disabled={busy}
      aria-label={`Usar este cliente: ${m.name}`}
    >
      Usar este cliente
    </Button>
  )

  return (
    <aside role="dialog" aria-labelledby="reserva-titulo" className={panelFrame}>
      <PanelHeader titleId="reserva-titulo" title="Nueva reserva" closeHref={closeHref} />
      <form action={action} className="mt-3 grid gap-3">
        {/* Primer submit del formulario: Enter guarda como «Guardar borrador». "Usar este cliente" solo entra al pulsar ese botón. */}
        <button type="submit" name="intent" value="draft" hidden disabled={busy}>
          {pending ? 'Guardando…' : 'Guardar borrador'}
        </button>
        <input type="hidden" name="confirmDuplicate" value={confirmDuplicate ? '1' : ''} />
        <Field label="Nombre" htmlFor="reserva-nombre">
          <input
            name="name"
            required
            autoComplete="name"
            className={controlClass}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="Teléfono" htmlFor="reserva-telefono">
          <PhoneField
            name="phone"
            required
            value={phone}
            onValueChange={(next) => {
              setPhone(next)
              if (confirmedPhone !== null && !samePhone(next, confirmedPhone))
                setConfirmedPhone(null)
            }}
          />
        </Field>
        {serverMatches ? (
          <DuplicateMatches matches={serverMatches} live={false} renderAction={renderUseCustomer}>
            <Button
              type="button"
              variant="outline"
              className="mt-2"
              onClick={() => {
                if (alertPhone && samePhone(phone, alertPhone)) setConfirmedPhone(alertPhone)
              }}
            >
              Crear uno nuevo de todos modos
            </Button>
          </DuplicateMatches>
        ) : live.matches.length > 0 ? (
          <DuplicateMatches matches={live.matches} live renderAction={renderUseCustomer} />
        ) : null}
        <Field label="Fecha de interés" htmlFor="reserva-fecha">
          <input
            name="interestDate"
            required
            type="date"
            min={today}
            value={interestDate}
            onChange={(event) => setInterestDate(event.target.value)}
            className={controlClass}
          />
        </Field>
        {showVenueField ? (
          <Field label="Salón" htmlFor="reserva-salon">
            <select
              name="venueId"
              value={venueId}
              onChange={(event) => setVenueId(event.target.value)}
              className={controlClass}
            >
              {venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <p className="text-sm text-muted-foreground">
          Al guardar queda como borrador. La fecha no queda apartada.
        </p>
        <FormError message={result && !result.ok ? result.error.message : null} />
        <div className="grid gap-2" aria-live="polite">
          <Button
            type="submit"
            name="intent"
            value="continue"
            loading={pending}
            disabled={busy}
            className="w-full"
          >
            {pending ? 'Guardando…' : 'Guardar y continuar'}
          </Button>
          <Button
            type="submit"
            name="intent"
            value="draft"
            variant="outline"
            disabled={busy}
            className="w-full"
          >
            {pending ? 'Guardando…' : 'Guardar borrador'}
          </Button>
        </div>
      </form>
      {blockHref ? (
        <Link href={blockHref} className={cn(buttonVariants({ variant: 'outline' }), 'mt-3 w-fit')}>
          Bloquear esta fecha
        </Link>
      ) : null}
      {createdId !== null ? (
        <ContinueDialog
          open={dialogOpen}
          // La cruz, Esc y el fondo cierran la ventana y la hoja y vuelven al calendario (P2).
          onClose={() => {
            setDismissed(true)
            closeCalendarPanel(closeHref, (href) => router.push(href))
          }}
          title="Guardado como borrador"
          description="La fecha no está apartada."
          continueLabel="Completar"
          continueHref={`/eventos/${createdId}`}
        />
      ) : null}
    </aside>
  )
}
