import type { ReactNode } from 'react'
import { cn } from 'cn'

/** Piezas de estilo compartidas por las secciones de la página pública (diseño §2.4). */

export const contenedor = 'mx-auto w-full max-w-(--content-max) px-4 md:px-8'

/**
 * Banda de sección: espacio generoso y ancla bajo la cabecera fija. Las bandas alternan fondo
 * según las secciones que sí se pintan; `--tarjeta` es el fondo de las tarjetas dentro de la banda
 * (`bg-(--tarjeta)`), siempre el contrario al de la banda.
 */
export function banda(alterna = false): string {
  return cn(
    'scroll-mt-20 py-16 md:py-24',
    alterna ? 'bg-card [--tarjeta:var(--background)]' : '[--tarjeta:var(--card)]',
  )
}

const boton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-6 text-base font-semibold transition-colors [&_svg]:size-5 [&_svg]:shrink-0'

export const botonPrimario = cn(
  boton,
  // Al pasar el puntero se oscurece (no se aclara): el texto no pierde contraste.
  'bg-primary text-primary-foreground shadow-sm hover:bg-[color-mix(in_oklch,var(--primary),black_12%)]',
)

export const botonContorno = cn(
  boton,
  'border-[1.5px] border-border-control bg-transparent text-foreground hover:bg-muted',
)

/** Contorno sobre la foto del hero (velo oscuro): texto y borde blancos, foco blanco. */
export const botonSobreFoto = cn(
  boton,
  'border-[1.5px] border-white/80 bg-transparent text-white hover:bg-white/10 focus-visible:outline-white',
)

/** Abrir en otra pestaña sin pasar `window.opener`; WhatsApp no necesita el `Referer`. */
export const externo = { target: '_blank', rel: 'noopener noreferrer' } as const

export function Encabezado({
  id,
  titulo,
  children,
  className,
  enfocable,
}: {
  id: string
  titulo: string
  children?: ReactNode
  className?: string
  /** `tabIndex={-1}`: un enlace interno o el código pueden llevarle el foco sin meterlo en el orden del Tab. */
  enfocable?: boolean
}) {
  return (
    <div className={cn('max-w-2xl', className)}>
      {/* `primary-on-page`: con una marca clara cae al texto neutro y la barra se sigue viendo. */}
      <span aria-hidden className="block h-1.5 w-12 rounded-full bg-primary-on-page" />
      <h2
        id={id}
        tabIndex={enfocable ? -1 : undefined}
        className="mt-4 text-3xl font-semibold tracking-tight text-balance [overflow-wrap:anywhere] md:text-4xl"
      >
        {titulo}
      </h2>
      {children ? (
        <p className="mt-3 text-base text-pretty text-muted-foreground md:text-lg">{children}</p>
      ) : null}
    </div>
  )
}

/** Glifo de WhatsApp en el color del texto que lo rodea (sin el verde de la marca: el contraste lo da el token). */
export function WhatsAppIcono({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="currentColor"
      className={className}
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413" />
    </svg>
  )
}
