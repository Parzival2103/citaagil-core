'use client'

import { CalendarDays, Minus, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Amount } from '@/components/ui/amount'
import { formatLongDate } from '@/lib/calendar-format'
import {
  acotarCantidad,
  CANTIDAD_MAX,
  cotizar,
  enlaceCotizacion,
  type CatalogoPublico,
  type Seleccion,
} from '@/modules/landing/domain/cotizacion'
import { cn } from 'cn'
import { ID_COTIZACION, ID_COTIZACION_TITULO, useFechaCotizacion } from './cotizacion-fecha'
import {
  banda,
  botonContorno,
  botonPrimario,
  contenedor,
  Encabezado,
  externo,
  WhatsAppIcono,
} from './estilo'

const LEYENDA =
  'Cálculo estimado; el salón confirma el precio y la fecha. Consultar no aparta la fecha.'

const paso =
  'inline-grid size-11 shrink-0 place-items-center rounded-full border-[1.5px] border-border-control bg-transparent text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-5'

const tarjeta = 'rounded-card bg-(--tarjeta) ring-1 ring-foreground/10'

/**
 * PUB-RN-16 a PUB-RN-19: el visitante elige un paquete y servicios con cantidad y ve un subtotal
 * estimado. Todo ocurre en memoria de React: sin `fetch`, sin cookies, sin `localStorage`; recargar
 * la página deja el bloque en blanco. Sin paquete no hay subtotal, servicios ni botón de WhatsApp.
 */
export function Cotizador({
  catalogo,
  empresa,
  whatsapp,
  alterna,
  inicial,
}: {
  catalogo: CatalogoPublico
  empresa: string
  /** Teléfono de 10 dígitos; sin él no se pinta el botón. */
  whatsapp: string | null
  alterna?: boolean
  /** Estado de arranque (pruebas); la página no lo pasa. */
  inicial?: Seleccion
}) {
  const [paqueteId, setPaqueteId] = useState<string | null>(inicial?.paqueteId ?? null)
  const [cantidades, setCantidades] = useState<Record<string, number>>(inicial?.cantidades ?? {})

  // La fecha viene de `Consulta` por el proveedor; «Empezar de nuevo» no la toca, solo «Quitar».
  const conFecha = useFechaCotizacion()
  const fecha = conFecha?.fecha ?? null
  const cot = cotizar(catalogo, { paqueteId, cantidades })
  const hayAlgo = paqueteId !== null || Object.values(cantidades).some((n) => n > 0)

  // La barra inferior (solo bajo `lg`) se ve con la sección en pantalla y el resumen completo fuera de ella.
  const seccionRef = useRef<HTMLElement>(null)
  const resumenRef = useRef<HTMLElement>(null)
  const [enSeccion, setEnSeccion] = useState(false)
  const [enResumen, setEnResumen] = useState(false)
  useEffect(() => {
    const seccion = seccionRef.current
    const resumen = resumenRef.current
    if (!seccion || !resumen || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver((entradas) => {
      for (const e of entradas) {
        if (e.target === seccion) setEnSeccion(e.isIntersecting)
        else setEnResumen(e.isIntersecting || e.boundingClientRect.top < 0)
      }
    })
    io.observe(seccion)
    io.observe(resumen)
    return () => io.disconnect()
  }, [])
  const barraVisible = cot !== null && enSeccion && !enResumen

  function cambiar(id: string, delta: number) {
    setCantidades((prev) => ({ ...prev, [id]: acotarCantidad((prev[id] ?? 0) + delta) }))
  }
  function reiniciar() {
    setPaqueteId(null)
    setCantidades({})
  }

  return (
    <section
      ref={seccionRef}
      id={ID_COTIZACION}
      aria-labelledby={ID_COTIZACION_TITULO}
      className={banda(alterna)}
    >
      <div className={contenedor}>
        <Encabezado id={ID_COTIZACION_TITULO} titulo="Arma tu cotización" enfocable>
          Elige un paquete y, si quieres, servicios extra. Verás un subtotal estimado al instante.
        </Encabezado>
        <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
          <div className="grid gap-8">
            <fieldset className="grid gap-3">
              <legend className="mb-1 text-lg font-semibold">1. Elige un paquete</legend>
              <ul className="grid gap-3">
                {catalogo.paquetes.map((p) => (
                  <li key={p.id}>
                    <label
                      className={cn(
                        tarjeta,
                        'flex min-h-11 cursor-pointer items-start justify-between gap-3 p-4 has-checked:ring-2 has-checked:ring-primary-on-page has-focus-visible:outline-3 has-focus-visible:outline-primary-on-page',
                      )}
                    >
                      <span className="flex min-w-0 items-start gap-3">
                        <input
                          type="radio"
                          name="cotizacion-paquete"
                          value={p.id}
                          checked={paqueteId === p.id}
                          onChange={() => setPaqueteId(p.id)}
                          className="mt-0.5 size-5 shrink-0"
                        />
                        <span className="font-semibold [overflow-wrap:anywhere]">{p.nombre}</span>
                      </span>
                      <Amount value={p.precio} className="shrink-0 font-semibold" />
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>

            {cot && catalogo.servicios.length > 0 ? (
              <fieldset className="grid gap-3">
                <legend className="mb-1 text-lg font-semibold">
                  2. Servicios extra (opcional)
                </legend>
                <ul className="grid gap-3">
                  {catalogo.servicios.map((s) => {
                    const cantidad = acotarCantidad(cantidades[s.id] ?? 0)
                    return (
                      <li
                        key={s.id}
                        className={cn(
                          tarjeta,
                          'flex flex-wrap items-center justify-between gap-3 p-4',
                        )}
                      >
                        <div className="min-w-0">
                          <p className="font-semibold [overflow-wrap:anywhere]">{s.nombre}</p>
                          <p className="text-sm text-muted-foreground">
                            <Amount value={s.precio} tone="muted" /> cada uno
                          </p>
                        </div>
                        <div
                          role="group"
                          aria-label={`Cantidad de ${s.nombre}`}
                          className="flex items-center gap-2"
                        >
                          <button
                            type="button"
                            aria-label={`Quitar uno: ${s.nombre}`}
                            disabled={cantidad === 0}
                            onClick={() => cambiar(s.id, -1)}
                            className={paso}
                          >
                            <Minus aria-hidden="true" />
                          </button>
                          <span className="min-w-16 text-center">
                            <span className="block text-xs text-muted-foreground">Cantidad</span>
                            <span className="block text-lg font-semibold tabular-nums">
                              {cantidad}
                            </span>
                          </span>
                          <button
                            type="button"
                            aria-label={`Agregar uno: ${s.nombre}`}
                            disabled={cantidad >= CANTIDAD_MAX}
                            onClick={() => cambiar(s.id, 1)}
                            className={paso}
                          >
                            <Plus aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </fieldset>
            ) : null}
          </div>

          <aside
            ref={resumenRef}
            aria-labelledby="cotizacion-resumen"
            className={cn(tarjeta, 'p-6 lg:sticky lg:top-24')}
          >
            <h3 id="cotizacion-resumen" className="text-lg font-semibold">
              Tu cotización
            </h3>
            {fecha ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-control bg-background px-4 py-3">
                <p className="flex min-w-0 flex-1 items-start gap-2 text-sm">
                  <CalendarDays aria-hidden className="mt-0.5 size-4 shrink-0" />
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    <span className="font-semibold">Fecha:</span> {formatLongDate(fecha.fecha)}
                    {fecha.salon ? (
                      <span className="block text-muted-foreground">{fecha.salon}</span>
                    ) : null}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={conFecha?.quitar}
                  aria-label={`Quitar la fecha ${formatLongDate(fecha.fecha)}`}
                  className={cn(botonContorno, 'px-4 text-sm')}
                >
                  Quitar
                </button>
              </div>
            ) : null}
            {cot ? (
              <>
                {/* En escritorio el panel es pegajoso: la lista se desplaza dentro de él para que el subtotal y
                    el botón de WhatsApp queden siempre a la vista, aun con muchos servicios. */}
                <ul
                  tabIndex={0}
                  aria-label="Detalle de tu cotización"
                  className={cn(
                    'mt-4 grid gap-2 text-sm lg:overflow-y-auto lg:pr-1',
                    // Con la fecha puesta el panel es más alto: la lista cede espacio para que todo quepa en pantalla.
                    fecha
                      ? 'lg:max-h-[max(8rem,calc(100dvh-38rem))]'
                      : 'lg:max-h-[max(8rem,calc(100dvh-30rem))]',
                  )}
                >
                  <li className="flex items-start justify-between gap-3">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{cot.paquete.nombre}</span>
                    <Amount value={cot.paquete.importe} className="shrink-0" />
                  </li>
                  {cot.servicios.map((s, i) => (
                    <li key={`${i}-${s.nombre}`} className="flex items-start justify-between gap-3">
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        {s.cantidad} × {s.nombre}
                      </span>
                      <Amount value={s.importe} className="shrink-0" />
                    </li>
                  ))}
                </ul>
                <p role="status" className="mt-5 border-t border-border-control pt-4">
                  <span className="block text-sm text-muted-foreground">Subtotal estimado</span>
                  <Amount
                    value={cot.subtotal}
                    className="block text-3xl font-semibold tracking-tight"
                  />
                </p>
              </>
            ) : (
              <p className="mt-4 text-base text-muted-foreground">
                Elige un paquete para ver tu subtotal.
              </p>
            )}
            <p className="mt-4 text-sm text-pretty text-muted-foreground">{LEYENDA}</p>
            {cot && whatsapp ? (
              <a
                href={enlaceCotizacion(whatsapp, empresa, cot, fecha)}
                {...externo}
                className={cn(
                  botonPrimario,
                  'mt-5 w-full py-2.5 text-center leading-tight text-balance',
                )}
              >
                <WhatsAppIcono />
                Enviar mi cotización por WhatsApp
              </a>
            ) : null}
            <button
              type="button"
              onClick={reiniciar}
              disabled={!hayAlgo}
              className={cn(
                botonContorno,
                'mt-3 w-full disabled:cursor-not-allowed disabled:opacity-50',
              )}
            >
              Empezar de nuevo
            </button>
          </aside>
        </div>
      </div>
      {cot ? (
        <div
          data-testid="barra-cotizacion"
          data-visible={barraVisible}
          aria-hidden="true"
          className={cn(
            'fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-3 border-t border-border-control bg-background px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-lg transition-[opacity,translate] duration-(--motion-fast) lg:hidden',
            !barraVisible && 'pointer-events-none translate-y-full opacity-0',
          )}
        >
          <p className="shrink-0">
            <span className="block text-xs text-muted-foreground">Tu subtotal</span>
            <Amount value={cot.subtotal} className="block text-xl font-semibold tracking-tight" />
          </p>
          {whatsapp ? (
            <a
              href={enlaceCotizacion(whatsapp, empresa, cot, fecha)}
              {...externo}
              tabIndex={-1}
              className={cn(
                botonPrimario,
                'px-4 py-2 text-center text-sm leading-tight text-balance',
              )}
            >
              <WhatsAppIcono />
              Enviar mi cotización por WhatsApp
            </a>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
