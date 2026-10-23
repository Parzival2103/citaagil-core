'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { useSubmit } from '../use-submit'
import { reconcileMessageAction, retryMessageAction } from './actions'
import { useMessageFeedback } from './message-feedback'

/** Acciones irreversibles con resumen: nunca éxito antes de la respuesta del servidor (D-25). */
export function MessageActions({
  messageId,
  status,
  summary,
  retry: canRetry,
  resend: canResend,
  hint,
}: {
  messageId: string
  status: string
  summary: string
  /** Del servidor (`messageActionState`): solo se ofrece lo que el servidor no rechazará. */
  retry: boolean
  resend: boolean
  hint: string | null
}) {
  const { announce } = useMessageFeedback()
  const [step, setStep] = useState<null | 'retry' | 'confirm' | 'resend'>(null)
  // Cerrar o reabrir un panel no arrastra el error del intento anterior.
  function done() {
    setStep(null)
    retry.clearError()
    confirm.clearError()
    resend.clearError()
  }
  // El éxito se anuncia solo tras la respuesta del servidor (D-25), en la región de la lista.
  const retry = useSubmit((fd) => retryMessageAction(messageId, fd), {
    idempotent: true,
    onSuccess: () => {
      done()
      announce('Reintento programado: el aviso vuelve a Pendientes.')
    },
  })
  const confirm = useSubmit((fd) => reconcileMessageAction(messageId, 'confirmSent', fd), {
    idempotent: true,
    onSuccess: () => {
      done()
      announce('Marcado como enviado.')
    },
  })
  const resend = useSubmit((fd) => reconcileMessageAction(messageId, 'resendAsNew', fd), {
    idempotent: true,
    onSuccess: () => {
      done()
      announce('Se programó un aviso nuevo.')
    },
  })
  const failed = status === 'FAILED' || status === 'FAILED_PROVIDER'
  const uncertain = status === 'UNCERTAIN'
  if (!failed && !uncertain) return null

  return (
    <div className="mt-2 grid gap-2">
      {step === null ? (
        <div className="flex flex-wrap gap-2">
          {canRetry ? (
            <Button variant="outline" type="button" onClick={() => setStep('retry')}>
              Reintentar
            </Button>
          ) : null}
          {uncertain ? (
            <>
              <Button variant="outline" type="button" onClick={() => setStep('confirm')}>
                Confirmar enviado
              </Button>
              {canResend ? (
                <Button variant="outline" type="button" onClick={() => setStep('resend')}>
                  Reenviar como nuevo
                </Button>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
      {step === null && hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}

      {step === 'retry' ? (
        <form onSubmit={retry.onSubmit} className="grid gap-2 rounded-md border border-border p-3">
          <p className="text-sm [overflow-wrap:anywhere]">Se vuelve a intentar {summary}.</p>
          <FormError message={retry.error} />
          <div className="flex flex-wrap gap-2">
            <Button loading={retry.pending} type="submit">
              {retry.pending ? 'Reintentando…' : 'Sí, reintentar'}
            </Button>
            <Button variant="ghost" type="button" onClick={done}>
              No reintentar
            </Button>
          </div>
        </form>
      ) : null}

      {step === 'confirm' ? (
        <form
          onSubmit={confirm.onSubmit}
          className="grid gap-2 rounded-md border border-border p-3"
        >
          <p className="text-sm [overflow-wrap:anywhere]">
            Se marca como enviado {summary}. Escribe cómo lo confirmaste.
          </p>
          <Field label="Cómo lo confirmaste" htmlFor="aviso-nota">
            <input name="note" required minLength={3} maxLength={500} className={controlClass} />
          </Field>
          <FormError message={confirm.error} />
          <div className="flex flex-wrap gap-2">
            <Button loading={confirm.pending} type="submit">
              {confirm.pending ? 'Guardando…' : 'Sí, marcar enviado'}
            </Button>
            <Button variant="ghost" type="button" onClick={done}>
              No marcar
            </Button>
          </div>
        </form>
      ) : null}

      {step === 'resend' ? (
        <form onSubmit={resend.onSubmit} className="grid gap-2 rounded-md border border-border p-3">
          <p className="text-sm [overflow-wrap:anywhere]">
            Se envía otra vez {summary} como un mensaje nuevo. Si el primero sí llegó, el
            destinatario lo recibirá dos veces.
          </p>
          <FormError message={resend.error} />
          <div className="flex flex-wrap gap-2">
            <Button loading={resend.pending} type="submit">
              {resend.pending ? 'Enviando…' : 'Sí, reenviar'}
            </Button>
            <Button variant="ghost" type="button" onClick={done}>
              No reenviar
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  )
}
