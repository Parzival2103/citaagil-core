'use client'

import Link from 'next/link'
import { useState } from 'react'
import { cn } from 'cn'
import { Button, buttonVariants } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { useSubmit } from '../use-submit'
import { acceptPaymentAction, rejectPaymentAction } from './actions'

/**
 * Aceptar, Rechazar o Saltar (decisiones 6, 7 y 9). Aceptar y rechazar piden confirmación con el
 * resumen y nunca anuncian éxito antes de la respuesta del servidor; al tenerlo, la página se vuelve
 * a pintar con el siguiente abono. Saltar es un enlace: no cambia nada.
 */
export function ReviewActions({
  paymentId,
  amount,
  effectText,
  blockedMessage,
  skipHref,
}: {
  paymentId: string
  amount: string
  effectText: string
  blockedMessage: string | null
  skipHref: string | null
}) {
  const [mode, setMode] = useState<'idle' | 'accept' | 'reject'>('idle')
  const accept = useSubmit((fd) => acceptPaymentAction(paymentId, fd), {
    idempotent: true,
    onSuccess: () => setMode('idle'),
  })
  const reject = useSubmit((fd) => rejectPaymentAction(paymentId, fd), {
    idempotent: true,
    onSuccess: () => setMode('idle'),
  })
  return (
    <div className="grid gap-3">
      {blockedMessage ? <Callout tone="warning">{blockedMessage}</Callout> : null}
      {mode === 'idle' ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={blockedMessage !== null} onClick={() => setMode('accept')}>
            Aceptar
          </Button>
          <Button type="button" variant="destructive" onClick={() => setMode('reject')}>
            Rechazar
          </Button>
          {skipHref ? (
            <Link href={skipHref} className={cn(buttonVariants({ variant: 'outline' }))}>
              Saltar
            </Link>
          ) : null}
        </div>
      ) : null}
      {mode === 'accept' ? (
        <form onSubmit={accept.onSubmit} className="grid gap-2 border border-border p-3">
          <p className="font-semibold">Aceptar el abono de {amount}</p>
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
          <p className="font-semibold">Rechazar el abono de {amount}</p>
          <p className="text-sm">
            El abono no cuenta como cobrado y queda en el historial. El motivo es interno: no se
            imprime en el recibo.
          </p>
          <Field label="Motivo del rechazo" htmlFor="review-reason">
            <input name="reason" required minLength={3} maxLength={500} autoComplete="off" className={controlClass} />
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
