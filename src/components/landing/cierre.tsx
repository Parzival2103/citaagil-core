import { cn } from 'cn'
import { contenedor, externo, WhatsAppIcono } from './estilo'

/** Diseño §2.1 (10): banda con el color de marca (texto con su par `primary-foreground`). */
export function Cierre({
  titulo,
  texto,
  whatsapp,
}: {
  titulo: string
  texto: string | null
  whatsapp: string
}) {
  return (
    <section
      // Sin `aria-labelledby`: el título es texto libre del contenido y no debe nombrar la región.
      className="bg-primary py-16 text-primary-foreground md:py-20"
    >
      <div className={cn(contenedor, 'flex flex-col items-center text-center')}>
        <h2
          id="cierre-titulo"
          className="max-w-3xl text-3xl font-semibold tracking-tight text-balance [overflow-wrap:anywhere] md:text-4xl"
        >
          {titulo}
        </h2>
        {texto ? <p className="mt-4 max-w-2xl text-lg text-pretty opacity-90">{texto}</p> : null}
        <a
          href={whatsapp}
          {...externo}
          className="mt-8 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-background px-6 text-base font-semibold text-foreground shadow-sm transition-colors hover:bg-card focus-visible:outline-primary-foreground [&_svg]:size-5"
        >
          <WhatsAppIcono />
          Cotizar por WhatsApp
        </a>
      </div>
    </section>
  )
}
