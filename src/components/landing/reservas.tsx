import { banda, contenedor, Encabezado } from './estilo'

/** Diseño §2.1 (7): reglas de reserva y pago en viñetas de texto libre. */
export function Reservas({ items, alterna }: { items: string[]; alterna?: boolean }) {
  return (
    <section id="reservas" aria-labelledby="reservas-titulo" className={banda(alterna)}>
      <div className={contenedor}>
        <Encabezado id="reservas-titulo" titulo="Reservas y pagos" />
        <ul className="mt-10 grid max-w-3xl gap-4 rounded-card bg-(--tarjeta) p-6 ring-1 ring-foreground/10 md:p-8">
          {items.map((x, i) => (
            <li key={i} className="flex items-start gap-3 text-base text-pretty">
              <span aria-hidden className="mt-2 size-2 shrink-0 rounded-full bg-primary-on-page" />
              <span className="[overflow-wrap:anywhere]">{x}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
