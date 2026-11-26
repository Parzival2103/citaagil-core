import { ImageIcon, Users } from 'lucide-react'
import type { LandingPublica } from '@/modules/landing/queries'
import { cn } from 'cn'
import { banda, contenedor, Encabezado } from './estilo'
import { Foto } from './foto'
import { BotonVerDisponibilidad } from './ver-disponibilidad'

/** Diseño §2.1 (4): una tarjeta por salón visible; «Hasta N personas» solo si hay capacidad; con más de un salón, «Ver disponibilidad» deja el salón elegido en la consulta. */
export function Espacios({
  salones,
  alterna,
}: {
  salones: LandingPublica['salones']
  alterna?: boolean
}) {
  const unico = salones.length === 1
  return (
    <section id="espacios" aria-labelledby="espacios-titulo" className={banda(alterna)}>
      <div className={contenedor}>
        <Encabezado id="espacios-titulo" titulo={unico ? 'El espacio' : 'Nuestros espacios'} />
        <ul className={cn('mt-10 grid gap-6', !unico && 'md:grid-cols-2 lg:grid-cols-3')}>
          {salones.map((s) => (
            <li
              key={s.id}
              className={cn(
                'flex flex-col overflow-hidden rounded-card bg-(--tarjeta) text-card-foreground shadow-sm ring-1 ring-foreground/10',
                // Un solo salón: foto y texto lado a lado desde `md`, para que la tarjeta no sea una torre.
                unico && 'md:grid md:grid-cols-[3fr_2fr] md:items-center',
              )}
            >
              {s.foto ? (
                <Foto
                  foto={s.foto}
                  sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw"
                  className={cn('aspect-[4/3] w-full object-cover', unico && 'md:h-full')}
                />
              ) : (
                // Sin foto: el mismo hueco con un ícono, para que la tarjeta no quede alta y vacía.
                <div
                  aria-hidden
                  className={cn(
                    'grid aspect-[4/3] w-full place-items-center bg-muted text-muted-foreground',
                    unico && 'md:h-full',
                  )}
                >
                  <ImageIcon className="size-10" />
                </div>
              )}
              <div className="grid gap-2 p-5">
                <h3 className="text-xl font-semibold [overflow-wrap:anywhere]">{s.name}</h3>
                {s.capacity > 0 ? (
                  <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                    <Users aria-hidden className="size-4 shrink-0" />
                    Hasta {s.capacity.toLocaleString('es-MX')} personas
                  </p>
                ) : null}
                {s.descripcion ? <p className="text-base text-pretty">{s.descripcion}</p> : null}
                {unico ? null : (
                  <div className="pt-2">
                    <BotonVerDisponibilidad salonId={s.id} nombre={s.name} />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
