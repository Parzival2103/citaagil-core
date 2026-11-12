import { Check } from 'lucide-react'
import { Amount } from '@/components/ui/amount'
import type { LandingContent } from '@/modules/landing/schemas'
import { cn } from 'cn'
import { banda, botonContorno, contenedor, Encabezado, externo, WhatsAppIcono } from './estilo'

type Paquete = LandingContent['paquetes']['items'][number] & { enlace: string }

/** Diseño §2.1 (5): tarjetas con «Desde», lo que incluye y «Cotizar este paquete»; nota y extras. */
export function Paquetes({
  items,
  nota,
  extras,
  alterna,
}: {
  items: Paquete[]
  nota: string | null
  extras: string | null
  alterna?: boolean
}) {
  return (
    <section id="paquetes" aria-labelledby="paquetes-titulo" className={banda(alterna)}>
      <div className={contenedor}>
        <Encabezado id="paquetes-titulo" titulo="Paquetes">
          Precios de referencia; te cotizamos según tu fecha y número de invitados.
        </Encabezado>
        {items.length > 0 ? (
          <ul className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {items.map((p, i) => (
              <li
                key={`${p.titulo}-${i}`}
                className="flex flex-col rounded-card bg-(--tarjeta) p-6 ring-1 ring-foreground/10"
              >
                <h3 className="text-lg font-semibold [overflow-wrap:anywhere]">{p.titulo}</h3>
                {p.desde ? (
                  <p className="mt-3">
                    <span className="block text-sm text-muted-foreground">Desde</span>
                    <Amount
                      value={p.desde}
                      className="block text-3xl font-semibold tracking-tight"
                    />
                  </p>
                ) : null}
                {p.detalle ? (
                  <p className="mt-2 text-sm text-pretty text-muted-foreground">{p.detalle}</p>
                ) : null}
                {p.incluye.length > 0 ? (
                  <ul className="mt-5 grid gap-2 text-sm">
                    {p.incluye.map((x, j) => (
                      <li key={j} className="flex items-start gap-2">
                        <Check
                          aria-hidden
                          className="mt-0.5 size-4 shrink-0 text-primary-on-page"
                        />
                        <span className="[overflow-wrap:anywhere]">{x}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <div className="mt-auto pt-6">
                  <a href={p.enlace} {...externo} className={cn(botonContorno, 'w-full')}>
                    <WhatsAppIcono />
                    Cotizar este paquete
                    <span className="sr-only">: {p.titulo}</span>
                  </a>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        {nota ? (
          <p className="mt-6 max-w-3xl text-sm text-pretty text-muted-foreground">{nota}</p>
        ) : null}
        {extras ? (
          <p className="mt-6 max-w-3xl rounded-card bg-(--tarjeta) p-4 text-base text-pretty ring-1 ring-foreground/10">
            <span className="font-semibold">Extras: </span>
            {extras}
          </p>
        ) : null}
      </div>
    </section>
  )
}
