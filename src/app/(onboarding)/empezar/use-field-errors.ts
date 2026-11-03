'use client'

import { useState, type SyntheticEvent } from 'react'
import { editedKey, visibleFieldError, type FieldError } from './field-errors'

/**
 * Recuerda qué campos se editaron después del último envío. Si llega un error nuevo (otro
 * envío), el conjunto empieza vacío para que el mensaje vuelva a mostrarse.
 */
export function useFieldErrors(error: FieldError) {
  const [state, setState] = useState<{ error: FieldError; edited: Set<string> }>(() => ({
    error,
    edited: new Set(),
  }))

  // Ajuste durante el render: el error de un envío nuevo no hereda lo editado del anterior.
  if (state.error !== error) {
    setState({ error, edited: new Set() })
  }

  const edited = state.error === error ? state.edited : new Set<string>()

  function onInput(event: SyntheticEvent<HTMLFormElement>) {
    const key = editedKey(event.target)
    if (!key) return
    setState((prev) => {
      if (prev.error !== error) return { error, edited: new Set([key]) }
      if (prev.edited.has(key)) return prev
      const next = new Set(prev.edited)
      next.add(key)
      return { error, edited: next }
    })
  }

  return {
    fieldError: (field: string) => visibleFieldError(error, edited, field),
    onInput,
  }
}
