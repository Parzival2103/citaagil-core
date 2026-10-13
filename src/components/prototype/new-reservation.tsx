'use client'

import { useState } from 'react'
import Link from 'next/link'

const sheetFrame =
  'fixed inset-x-0 bottom-14 z-30 max-h-[70%] overflow-auto border-t border-foreground bg-card p-4 md:static md:inset-auto md:z-auto md:max-h-none md:overflow-visible md:border-t-0 md:border-l md:border-border md:bg-transparent md:p-0 md:pl-5'

const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'
const primaryButton =
  'block min-h-11 w-full bg-primary px-3.5 py-2 text-left font-semibold whitespace-normal text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-100'

const PENDING = 'Sin respuesta del servidor todavía. La fecha sigue libre.'

export function NewReservation({
  closeHref,
  date,
  chooseVenue,
  defaultVenue,
}: {
  closeHref: string
  date: string
  chooseVenue: boolean
  defaultVenue: 'lago' | 'roble'
}) {
  const [pending, setPending] = useState(false)

  return (
    <aside role="dialog" aria-labelledby="reserva-titulo" className={sheetFrame}>
      <Link
        href={closeHref}
        className="inline-flex min-h-11 items-center font-semibold text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        Cerrar
      </Link>
      <h2 id="reserva-titulo" className="text-xl font-semibold">
        Nueva reserva
      </h2>
      <form
        className="mt-3 grid gap-3"
        method="post"
        onSubmit={(event) => {
          event.preventDefault()
          setPending(true)
        }}
      >
        <label className="grid gap-1">
          <span>Nombre</span>
          <input name="nombre" required autoComplete="name" className={fieldClass} />
        </label>
        <label className="grid gap-1">
          <span>Teléfono</span>
          <input
            name="telefono"
            required
            inputMode="tel"
            autoComplete="tel"
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1">
          <span>Fecha de interés</span>
          <input
            name="fecha"
            required
            type="date"
            {...(date ? { defaultValue: date } : {})}
            className={fieldClass}
          />
        </label>
        {chooseVenue ? (
          <label className="grid gap-1">
            <span>Salón</span>
            <select name="salon" defaultValue={defaultVenue} className={fieldClass}>
              <option value="lago">Jardín del Lago</option>
              <option value="roble">Salón Roble</option>
            </select>
          </label>
        ) : (
          <p>Salón: Jardín del Lago. Queda elegido porque es el único a tu alcance.</p>
        )}
        <p className="text-sm text-muted-foreground">
          Al guardar queda como borrador. La fecha no queda apartada.
        </p>
        <button type="submit" className={primaryButton} disabled={pending} aria-live="polite">
          {pending ? PENDING : 'Guardar borrador'}
        </button>
      </form>
    </aside>
  )
}
