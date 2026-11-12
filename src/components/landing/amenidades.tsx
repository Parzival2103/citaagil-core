import { Check } from 'lucide-react'
import { banda, contenedor, Encabezado } from './estilo'

/** Diseño §2.1 (6): palomita (decorativa) y el texto de cada amenidad; nota al final. */
export function Amenidades({
  items,
  nota,
  alterna,
}: {
  items: string[]
  nota: string | null
  alterna?: boolean
}) {
  return (
    <section id="amenidades" aria-labelledby="amenidades-titulo" className={banda(alterna)}>
      <div className={contenedor}>
        <Encabezado id="amenidades-titulo" titulo="Amenidades" />
        {items.length > 0 ? (
          <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((x, i) => (
              <li
                key={i}
                className="flex min-h-14 items-center gap-3 rounded-control bg-(--tarjeta) px-4 py-3 ring-1 ring-foreground/10"
              >
                <span
                  aria-hidden
                  className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
                >
                  <Check className="size-4" />
                </span>
                <span className="[overflow-wrap:anywhere]">{x}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {nota ? (
          <p className="mt-6 max-w-3xl text-base text-pretty text-muted-foreground">{nota}</p>
        ) : null}
      </div>
    </section>
  )
}
