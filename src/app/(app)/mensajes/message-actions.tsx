'use client'

import { useState } from 'react'
import { fieldClass, primaryButton } from '../eventos/[id]/form-styles'
import { FormError } from '@/components/ui/form-alert'
import { useSubmit } from '../use-submit'
import { reconcileMessageAction, retryMessageAction } from './actions'

const secondary = 'inline-flex min-h-11 w-fit items-center border border-border px-3.5'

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
  const [step, setStep] = useState<null | 'retry' | 'confirm' | 'resend'>(null)
  // Cerrar o reabrir un panel no arrastra el error del intento anterior.
  function done() {
    setStep(null)
    retry.clearError()
    confirm.clearError()
    resend.clearError()
  }
  const retry = useSubmit((fd) => retryMessageAction(messageId, fd), {
    idempotent: true,
    onSuccess: done,
  })
  const confirm = useSubmit((fd) => reconcileMessageAction(messageId, 'confirmSent', fd), {
    idempotent: true,
    onSuccess: done,
  })
  const resend = useSubmit((fd) => reconcileMessageAction(messageId, 'resendAsNew', fd), {
    idempotent: true,
    onSuccess: done,
  })
  const failed = status === 'FAILED' || status === 'FAILED_PROVIDER'
  const uncertain = status === 'UNCERTAIN'
  if (!failed && !uncertain) return null

  return (
    <div className="mt-2 grid gap-2">
      {step === null ? (
        <div className="flex flex-wrap gap-2">
          {canRetry ? (
            <button type="button" className={secondary} onClick={() => setStep('retry')}>
              Reintentar
            </button>
          ) : null}
          {uncertain ? (
            <>
              <button type="button" className={secondary} onClick={() => setStep('confirm')}>
                Confirmar enviado
              </button>
              {canResend ? (
                <button type="button" className={secondary} onClick={() => setStep('resend')}>
                  Reenviar como nuevo
                </button>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
      {step === null && hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}

      {step === 'retry' ? (
        <form onSubmit={retry.onSubmit} className="grid gap-2 border border-border p-3">
          <p className="text-sm" style={{ overflowWrap: 'anywhere' }}>
            Se vuelve a intentar {summary}.
          </p>
          <FormError message={retry.error} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} disabled={retry.pending}>
              {retry.pending ? 'Reintentando…' : 'Sí, reintentar'}
            </button>
            <button type="button" className="min-h-11 px-3" onClick={done}>
              No reintentar
            </button>
          </div>
        </form>
      ) : null}

      {step === 'confirm' ? (
        <form onSubmit={confirm.onSubmit} className="grid gap-2 border border-border p-3">
          <p className="text-sm" style={{ overflowWrap: 'anywhere' }}>
            Se marca como enviado {summary}. Escribe cómo lo confirmaste.
          </p>
          <label className="grid gap-1">
            <span>Cómo lo confirmaste</span>
            <input name="note" required minLength={3} maxLength={500} className={fieldClass} />
          </label>
          <FormError message={confirm.error} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} disabled={confirm.pending}>
              {confirm.pending ? 'Guardando…' : 'Sí, marcar enviado'}
            </button>
            <button type="button" className="min-h-11 px-3" onClick={done}>
              No marcar
            </button>
          </div>
        </form>
      ) : null}

      {step === 'resend' ? (
        <form onSubmit={resend.onSubmit} className="grid gap-2 border border-border p-3">
          <p className="text-sm" style={{ overflowWrap: 'anywhere' }}>
            Se envía otra vez {summary} como un mensaje nuevo. Si el primero sí llegó, el
            destinatario lo recibirá dos veces.
          </p>
          <FormError message={resend.error} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} disabled={resend.pending}>
              {resend.pending ? 'Enviando…' : 'Sí, reenviar'}
            </button>
            <button type="button" className="min-h-11 px-3" onClick={done}>
              No reenviar
            </button>
          </div>
        </form>
      ) : null}
    </div>
  )
}
