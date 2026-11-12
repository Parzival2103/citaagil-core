import type { FotoGuardada } from '@/modules/landing/schemas'

/** Diseño §2.3 y §4: dos anchos recodificados, nombrados por hash; tamaño fijo para no mover la página. */
export function srcsetFoto(f: FotoGuardada) {
  const url = (w: 800 | 1600) => `/api/publico/fotos/${f.id}-${w}.webp`
  return {
    src: url(1600),
    srcSet: `${url(800)} 800w, ${url(1600)} 1600w`,
    width: f.ancho,
    height: f.alto,
  }
}

export function Foto({
  foto,
  sizes,
  prioridad = false,
  className,
}: {
  foto: FotoGuardada
  sizes: string
  prioridad?: boolean
  className?: string
}) {
  const s = srcsetFoto(foto)
  return (
    // eslint-disable-next-line @next/next/no-img-element -- las fotos ya vienen recodificadas y con srcset propio
    <img
      {...s}
      sizes={sizes}
      alt={foto.alt}
      className={className}
      loading={prioridad ? 'eager' : 'lazy'}
      fetchPriority={prioridad ? 'high' : 'auto'}
      decoding="async"
    />
  )
}
