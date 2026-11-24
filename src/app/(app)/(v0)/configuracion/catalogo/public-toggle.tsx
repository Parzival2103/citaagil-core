'use client'

import { useActionState } from 'react'
import { submitWithoutReset } from '@/app/(app)/submit-without-reset'
import { useToast, withToast } from '@/components/toast'
import { FormAlert } from '@/components/ui/form-alert'
import { cn } from 'cn'
import { setCatalogItemPublicAction } from './actions'

type Kind = 'package' | 'service'

/**
 * «Mostrar en la página pública» (CFG-RN-22). Lo que se pinta es `isPublic`, que viene del
 * servidor: el cambio se ve cuando el servidor lo confirmó y la lista se recargó, nunca antes.
 * Etiqueta y estado («Sí» / «No») van en texto, además del color; el toque mide al menos 44 px.
 */
export function PublicToggle({
  kind,
  id,
  name,
  isPublic,
}: {
  kind: Kind
  id: string
  name: string
  isPublic: boolean
}) {
  const toast = useToast()
  const [state, action, pending] = useActionState(
    withToast(setCatalogItemPublicAction, toast, (result) =>
      result.ok
        ? result.data.isPublic
          ? 'Se muestra en la página pública'
          : 'Ya no se muestra en la página pública'
        : null,
    ),
    null,
  )
  const hintId = `${kind}-${id}-publico-ayuda`
  return (
    <form onSubmit={submitWithoutReset(action)} className="grid gap-1">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="isPublic" value={String(!isPublic)} />
      <button
        type="submit"
        role="switch"
        aria-checked={isPublic}
        aria-busy={pending || undefined}
        aria-label={`Mostrar en la página pública: ${name}`}
        aria-describedby={hintId}
        disabled={pending}
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-control text-left disabled:opacity-60"
      >
        <span className="text-sm font-medium">Mostrar en la página pública</span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-sm text-muted-foreground">{isPublic ? 'Sí' : 'No'}</span>
          <span
            aria-hidden="true"
            className={cn(
              'relative inline-block h-7 w-12 rounded-full border-[1.5px] transition-colors motion-reduce:transition-none',
              isPublic ? 'border-primary bg-primary' : 'border-border-control bg-muted',
            )}
          >
            <span
              className={cn(
                'absolute top-0.5 left-0.5 size-5 rounded-full shadow-sm ring-1 ring-foreground/20 transition-transform motion-reduce:transition-none',
                isPublic ? 'translate-x-5 bg-primary-foreground' : 'bg-card',
              )}
            />
          </span>
        </span>
      </button>
      <p id={hintId} className="text-sm text-muted-foreground">
        Los visitantes de tu página verán este nombre y precio.
      </p>
      <FormAlert tone="error" message={state && !state.ok ? state.error.message : null} />
    </form>
  )
}
