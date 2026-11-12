import { MapPin } from 'lucide-react'
import { cn } from 'cn'
import { banda, botonPrimario, contenedor, Encabezado, externo } from './estilo'

/** Diseño §2.1 (9) y §4: texto, mapa incrustado (carga diferida, sin clave) y «Cómo llegar». */
export function Ubicacion({
  texto,
  consulta,
  direccion,
  alterna,
}: {
  texto: string | null
  consulta: string
  direccion: string | null
  alterna?: boolean
}) {
  const q = encodeURIComponent(consulta)
  return (
    <section id="ubicacion" aria-labelledby="ubicacion-titulo" className={banda(alterna)}>
      <div className={cn(contenedor, 'grid items-center gap-8 md:grid-cols-[2fr_3fr] md:gap-12')}>
        <div>
          <Encabezado id="ubicacion-titulo" titulo="Ubicación">
            {texto}
          </Encabezado>
          {direccion ? (
            <p className="mt-4 flex items-start gap-2 text-base">
              <MapPin aria-hidden className="mt-1 size-4 shrink-0 text-muted-foreground" />
              <span className="[overflow-wrap:anywhere]">{direccion}</span>
            </p>
          ) : null}
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${q}`}
            {...externo}
            className={cn(botonPrimario, 'mt-6')}
          >
            <MapPin aria-hidden />
            Cómo llegar
          </a>
        </div>
        <div className="overflow-hidden rounded-card bg-muted ring-1 ring-foreground/10">
          <iframe
            src={`https://www.google.com/maps?q=${q}&output=embed`}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            title="Mapa de ubicación"
            className="block h-72 w-full border-0 md:h-96"
          />
        </div>
      </div>
    </section>
  )
}
