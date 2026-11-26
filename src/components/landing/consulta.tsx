'use client'

import {
  CalendarSearch,
  CircleAlert,
  CircleCheck,
  CircleX,
  Clock,
  Loader2,
  Receipt,
} from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { controlClass } from '@/components/ui/field'
import { formatLongDate } from '@/lib/calendar-format'
import { enlaceWhatsapp, mensajeWhatsapp } from '@/modules/landing/domain/whatsapp'
import { cn } from 'cn'
import {
  ID_CONSULTA,
  ID_CONSULTA_FECHA,
  irALaConsulta,
  useFechaCotizacion,
  useSalonConsulta,
} from './cotizacion-fecha'
import { botonContorno, botonPrimario, contenedor, externo, WhatsAppIcono } from './estilo'

type Salon = { id: string; name: string }
type Respuesta = {
  fecha: string
  estado: 'disponible' | 'ocupado' | 'parcial'
  sugerencias: string[]
}
/** La respuesta guarda el salón consultado: los enlaces de «Apartar» lo usan aunque el select cambie. */
type Resultado = Respuesta & { salonNombre: string }

const FALLA_RED = 'No pudimos consultar; intenta de nuevo'

// Texto e ícono en cada estado; el color solo acompaña (D-25).
const ESTADOS = {
  disponible: {
    Icono: CircleCheck,
    titulo: 'Disponible',
    detalle: null,
    tono: 'bg-success/10 text-success ring-success/30',
  },
  ocupado: {
    Icono: CircleX,
    titulo: 'Ocupada',
    detalle: null,
    tono: 'bg-danger/10 text-danger ring-danger/30',
  },
  parcial: {
    Icono: Clock,
    titulo: 'Hay eventos ese día',
    detalle: 'Pregunta por otro horario.',
    tono: 'bg-warning/10 text-warning ring-warning/30',
  },
} as const

/** Diseño §3.4: salón (si hay más de uno) y fecha → estado y fechas libres con «Apartar por WhatsApp». */
export function Consulta({
  salones,
  hoy,
  tope,
  whatsapp,
  plantilla,
}: {
  salones: Salon[]
  hoy: string
  tope: string
  whatsapp: string
  plantilla: string | null
}) {
  const [salon, setSalon] = useState(salones[0]!.id)
  const [fecha, setFecha] = useState('')
  const [estado, setEstado] = useState<'inicio' | 'cargando' | 'error' | Resultado>('inicio')
  const [error, setError] = useState({ texto: '', ofrecerWhatsapp: true })
  // Número de la consulta vigente: cambiar fecha o salón invalida la que siga en curso.
  const vigente = useRef(0)
  const cargando = estado === 'cargando'
  // Un salón pedido desde una tarjeta: se adopta al renderizar (sin efecto que fije estado) y el
  // efecto solo sube a la consulta y deja el foco en la fecha. Invalida la respuesta vigente.
  const pedido = useSalonConsulta()?.pedido ?? null
  const [pedidoAtendido, setPedidoAtendido] = useState(0)
  if (pedido && pedido.n !== pedidoAtendido) {
    setPedidoAtendido(pedido.n)
    if (salones.some((s) => s.id === pedido.id)) setSalon(pedido.id)
    setEstado('inicio')
  }
  useEffect(() => {
    if (!pedido) return
    vigente.current++
    irALaConsulta()
  }, [pedido])

  async function consultar(e: FormEvent) {
    e.preventDefault()
    if (!fecha) return
    const n = ++vigente.current
    const salonNombre = salones.find((s) => s.id === salon)?.name ?? ''
    setEstado('cargando')
    try {
      const r = await fetch(
        `/api/disponibilidad?salon=${encodeURIComponent(salon)}&fecha=${encodeURIComponent(fecha)}`,
        { cache: 'no-store' },
      )
      const body = (await r.json()) as Partial<Respuesta> & { mensaje?: string }
      if (n !== vigente.current) return
      if (!r.ok) {
        // 400 = fecha fuera de rango: el mensaje ya dice qué hacer.
        setError({ texto: body.mensaje ?? FALLA_RED, ofrecerWhatsapp: r.status !== 400 })
        setEstado('error')
        return
      }
      setEstado({ ...(body as Respuesta), salonNombre })
    } catch {
      if (n !== vigente.current) return
      setError({ texto: FALLA_RED, ofrecerWhatsapp: true })
      setEstado('error')
    }
  }

  // Una respuesta vieja (o en curso) no debe quedar junto a otra fecha o salón.
  const cambiar =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v)
      vigente.current++
      setEstado('inicio')
    }

  return (
    <section
      id={ID_CONSULTA}
      aria-labelledby="consulta-titulo"
      className={cn(contenedor, 'relative z-20 -mt-12 scroll-mt-24 md:-mt-16')}
    >
      <div className="rounded-surface bg-card p-5 text-card-foreground shadow-lg ring-1 ring-foreground/10 md:p-8">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
            <CalendarSearch aria-hidden className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 id="consulta-titulo" className="text-xl font-semibold tracking-tight md:text-2xl">
              Consulta tu fecha
            </h2>
            <p className="text-sm text-muted-foreground">Te decimos al momento si está libre.</p>
          </div>
        </div>

        <form
          onSubmit={consultar}
          className={cn(
            'mt-6 grid gap-4 md:items-end',
            salones.length > 1 ? 'md:grid-cols-[1fr_1fr_auto]' : 'md:grid-cols-[1fr_auto]',
          )}
        >
          {salones.length > 1 ? (
            <label className="grid gap-1.5 text-sm font-medium">
              Salón
              <select
                value={salon}
                onChange={(e) => cambiar(setSalon)(e.target.value)}
                disabled={cargando}
                className={controlClass}
              >
                {salones.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="grid gap-1.5 text-sm font-medium">
            Fecha
            <input
              type="date"
              min={hoy}
              max={tope}
              id={ID_CONSULTA_FECHA}
              value={fecha}
              onChange={(e) => cambiar(setFecha)(e.target.value)}
              required
              className={controlClass}
            />
          </label>
          <button
            type="submit"
            disabled={cargando}
            aria-busy={cargando || undefined}
            // Mismo color en carga (el texto es el único aviso) y ancho fijo para que el campo no salte.
            className={cn(botonPrimario, 'disabled:cursor-wait md:min-w-44')}
          >
            {cargando ? (
              <>
                <Loader2 aria-hidden className="animate-spin" />
                Consultando…
              </>
            ) : (
              'Consultar'
            )}
          </button>
        </form>

        <div aria-live="polite">
          {estado === 'error' ? (
            <AvisoError
              mensaje={error.texto}
              ofrecerWhatsapp={error.ofrecerWhatsapp}
              whatsapp={whatsapp}
              plantilla={plantilla}
            />
          ) : null}
          {typeof estado === 'object' ? (
            <ResultadoConsulta
              r={estado}
              whatsapp={whatsapp}
              plantilla={plantilla}
              conSalon={salones.length > 1}
            />
          ) : null}
        </div>

        <p className="mt-5 text-sm text-muted-foreground">
          La disponibilidad se confirma con el salón; consultar no aparta la fecha.
        </p>
      </div>
    </section>
  )
}

/** Salida cuando la página no puede resolver la fecha: el mensaje general, sin fecha ni salón (no hay certeza de disponibilidad). */
export function EnlaceEscribenos({
  whatsapp,
  plantilla,
}: {
  whatsapp: string
  plantilla: string | null
}) {
  return (
    <a
      href={enlaceWhatsapp(whatsapp, mensajeWhatsapp(plantilla, {}))}
      {...externo}
      className={botonContorno}
    >
      <WhatsAppIcono />
      Escríbenos por WhatsApp
    </a>
  )
}

/** Error de la consulta. `ofrecerWhatsapp` es falso en el 400 de fecha fuera de rango, que ya dice qué hacer. */
export function AvisoError({
  mensaje,
  ofrecerWhatsapp,
  whatsapp,
  plantilla,
}: {
  mensaje: string
  ofrecerWhatsapp: boolean
  whatsapp: string
  plantilla: string | null
}) {
  return (
    <div className="mt-5 grid justify-items-start gap-3">
      <p
        role="alert"
        className="flex w-full items-start gap-2 rounded-card bg-danger/10 p-4 font-medium text-danger ring-1 ring-danger/30"
      >
        <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
        <span>{mensaje}</span>
      </p>
      {ofrecerWhatsapp ? <EnlaceEscribenos whatsapp={whatsapp} plantilla={plantilla} /> : null}
    </div>
  )
}

/**
 * `conSalon`: la instalación tiene más de un salón, así que la fecha que se lleva a la cotización
 * menciona el consultado. Sin el proveedor de la fecha (la página no tiene cotización) no hay
 * «Cotizar evento aquí».
 */
export function ResultadoConsulta({
  r,
  whatsapp,
  plantilla,
  conSalon,
}: {
  r: Resultado
  whatsapp: string
  plantilla: string | null
  conSalon: boolean
}) {
  const cotizacion = useFechaCotizacion()
  const e = ESTADOS[r.estado]
  // `compacto`: en la lista de sugeridas, con el nombre accesible que dice cuál fecha es.
  const cotizarAqui = (f: string, compacto = false) =>
    cotizacion ? (
      <button
        type="button"
        onClick={() => cotizacion.elegir({ fecha: f, salon: conSalon ? r.salonNombre : null })}
        className={cn(botonContorno, compacto && 'px-4 text-sm')}
      >
        <Receipt aria-hidden />
        Cotizar evento aquí
        {compacto ? <span className="sr-only"> el {formatLongDate(f)}</span> : null}
      </button>
    ) : null
  const apartar = (f: string) =>
    enlaceWhatsapp(
      whatsapp,
      mensajeWhatsapp(plantilla, { fecha: formatLongDate(f), salon: r.salonNombre }),
    )
  return (
    <div className="mt-5 grid gap-4">
      <div
        className={cn(
          // En el teléfono, el texto arriba y el botón abajo; desde `sm`, en una fila que puede partirse.
          'flex flex-col gap-3 rounded-card p-4 ring-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4',
          e.tono,
        )}
      >
        <div className="flex items-start gap-2 sm:min-w-56 sm:flex-1">
          <e.Icono aria-hidden className="mt-0.5 size-5 shrink-0" />
          <div className="min-w-0">
            <p className="font-semibold">{e.titulo}</p>
            {conSalon ? (
              <p className="text-sm font-medium text-foreground [overflow-wrap:anywhere]">
                {r.salonNombre}
              </p>
            ) : null}
            <p className="text-sm text-foreground">
              {formatLongDate(r.fecha)}
              {e.detalle ? ` · ${e.detalle}` : null}
            </p>
          </div>
        </div>
        {r.estado === 'disponible' ? (
          <div className="flex flex-col gap-2">
            <a href={apartar(r.fecha)} {...externo} className={botonPrimario}>
              <WhatsAppIcono />
              Apartar por WhatsApp
            </a>
            {cotizarAqui(r.fecha)}
          </div>
        ) : null}
      </div>

      {r.estado !== 'disponible' ? (
        r.sugerencias.length > 0 ? (
          <div>
            <p className="text-sm font-semibold">Fechas libres cercanas</p>
            <ul className="mt-2 grid gap-2">
              {r.sugerencias.map((f) => (
                <li
                  key={f}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-control bg-background px-4 py-2"
                >
                  <span className="font-medium">{formatLongDate(f)}</span>
                  <div className="flex flex-wrap gap-2">
                    <a href={apartar(f)} {...externo} className={cn(botonContorno, 'px-4 text-sm')}>
                      <WhatsAppIcono />
                      Apartar por WhatsApp
                      <span className="sr-only"> el {formatLongDate(f)}</span>
                    </a>
                    {cotizarAqui(f, true)}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="grid justify-items-start gap-3">
            <p className="text-sm">
              No encontramos fechas libres cercanas; escríbenos y lo vemos juntos.
            </p>
            <EnlaceEscribenos whatsapp={whatsapp} plantilla={plantilla} />
          </div>
        )
      ) : null}
    </div>
  )
}
