import { startTransition, type FormEvent } from 'react'

/**
 * `<form action={fn}>` en React 19 vacía los campos no controlados al terminar la acción aunque el
 * servidor responda con error (C-9). Este manejador envía el mismo FormData por `onSubmit`, sin
 * ese reinicio: lo capturado se conserva para corregirlo y reenviar.
 */
export function submitWithoutReset(
  dispatch: (fd: FormData) => void,
): (event: FormEvent<HTMLFormElement>) => void {
  return (event) => {
    event.preventDefault()
    const fd = new FormData(event.currentTarget)
    startTransition(() => dispatch(fd))
  }
}
