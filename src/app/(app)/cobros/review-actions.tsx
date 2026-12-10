'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { cn } from 'cn'
import { Button, buttonVariants } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import type { ResultError } from '@/lib/result'
import { useSubmit } from '../use-submit'
import {
  acceptGuaranteeAction,
  acceptPaymentAction,
  rejectGuaranteeAction,
  rejectPaymentAction,
} from './actions'
import { isAlreadyReviewed } from './review-errors'
import { useReviewNotice } from './review-notice'

/**
 * Aceptar, Rechazar o Saltar (decisiones 6, 7 y 9). Aceptar y rechazar piden confirmación con el
 * resumen y nunca anuncian éxito antes de la respuesta del servidor; al tenerlo, la página se vuelve
 * a pintar con el siguiente abono. Saltar es un enlace: no cambia nada.
 */
export function ReviewActions({
  kind,
  id,
  subject,
  effectText,
  blockedMessage,
  skipHref,
}: {
  kind: 'payment' | 'guarantee'
  id: string
  /** «el abono de $…», «la garantía de $…» o ambos: lo que se está decidiendo. */
  subject: string
  effectText: string
  blockedMessage: string | null
  skipHref: string | null
}) {
  const [mode, setMode] = useState<'idle' | 'accept' | 'reject'>('idle')
  const router = useRouter()
  const notice = useReviewNotice()
  // Otra persona ya decidió este abono: el aviso sube fuera de la tarjeta y la cola se vuelve a
  // leer, así la tarjeta vieja se va sola (y no hace falta recargar si era la última).
  const common = {
    idempotent: true,
    onSuccess: () => {
      notice.clear()
      setMode('idle')
    },
    onError: (error: ResultError) => {
      if (!isAlreadyReviewed(error)) return false
      notice.notify(error.message)
      router.refresh()
      return true
    },
  }
  const guarantee = kind === 'guarantee'
  const accept = useSubmit<unknown>(
    (fd) => (guarantee ? acceptGuaranteeAction(id, fd) : acceptPaymentAction(id, fd)),
    common,
  )
  const reject = useSubmit<unknown>(
    (fd) => (guarantee ? rejectGuaranteeAction(id, fd) : rejectPaymentAction(id, fd)),
    common,
  )
  return (
    <div className="grid gap-3">
      {blockedMessage ? <Callout tone="warning">{blockedMessage}</Callout> : null}
      {mode === 'idle' ? (
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            disabled={blockedMessage !== null}
            onClick={() => setMode('accept')}
          >
            Aceptar
          </Button>
          <Button type="button" variant="destructive" onClick={() => setMode('reject')}>
            Rechazar
          </Button>
          {skipHref ? (
            <Link
              href={skipHref}
              className={cn(buttonVariants({ variant: 'outline' }), 'col-span-2')}
            >
              Saltar
            </Link>
          ) : null}
        </div>
      ) : null}
      {mode === 'accept' ? (
        <form onSubmit={accept.onSubmit} className="grid gap-2 border border-border p-3">
          <p className="font-semibold">Aceptar {subject}</p>
          <p className="text-sm">{effectText}</p>
          <FormError message={accept.error} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" loading={accept.pending}>
              {accept.pending ? 'Aceptando…' : 'Confirmar aceptación'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setMode('idle')}>
              Todavía no
            </Button>
          </div>
        </form>
      ) : null}
      {mode === 'reject' ? (
        <form onSubmit={reject.onSubmit} className="grid gap-2 border border-destructive p-3">
          <p className="font-semibold">Rechazar {subject}</p>
          <p className="text-sm">
            {guarantee
              ? 'La garantía no queda en custodia y queda en el historial.'
              : 'El abono no cuenta como cobrado y queda en el historial.'}{' '}
            El motivo es interno: no se imprime en el recibo.
          </p>
          <Field label="Motivo del rechazo" htmlFor="review-reason" required>
            <input
              name="reason"
              required
              minLength={3}
              maxLength={500}
              autoComplete="off"
              className={controlClass}
            />
          </Field>
          <FormError message={reject.error} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="destructive" loading={reject.pending}>
              {reject.pending ? 'Rechazando…' : 'Confirmar rechazo'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setMode('idle')}>
              No rechazar
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  )
}
