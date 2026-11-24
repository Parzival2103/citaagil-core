'use client'

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { FechaCotizada } from '@/modules/landing/domain/cotizacion'

/** Ids del bloque «Arma tu cotización»: el scroll va a la sección y el foco al título. */
export const ID_COTIZACION = 'cotizacion'
export const ID_COTIZACION_TITULO = 'cotizacion-titulo'

type Valor = {
  /** La fecha que el visitante trajo de la consulta; `null` mientras no haya (o tras «Quitar»). */
  fecha: FechaCotizada | null
  /** Reemplaza la fecha anterior y lleva al visitante al bloque de la cotización. */
  elegir: (f: FechaCotizada) => void
  quitar: () => void
}

/**
 * `null` fuera del proveedor: sin cotización en la página, `Consulta` no ofrece «Cotizar evento aquí»
 * y `Cotizador` (que entonces tampoco se monta) no tiene fecha.
 */
const Contexto = createContext<Valor | null>(null)

/** Mueve la vista al bloque: scroll suave salvo que el visitante pida menos movimiento, y foco al título. */
function irAlBloque(): void {
  const bloque = document.getElementById(ID_COTIZACION)
  const titulo = document.getElementById(ID_COTIZACION_TITULO)
  const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  bloque?.scrollIntoView({ behavior: reducir ? 'auto' : 'smooth', block: 'start' })
  // `preventScroll`: el desplazamiento ya lo hizo `scrollIntoView`; el foco solo avisa a teclado y lector.
  titulo?.focus({ preventScroll: true })
}

/**
 * Comparte entre `Consulta` y `Cotizador` la fecha elegida. Solo estado de React: sin cookies,
 * `localStorage`, `fetch` ni cambios en la URL; recargar la página la borra (PUB-RN-18).
 */
export function FechaCotizacionProvider({
  children,
  inicial,
}: {
  children: ReactNode
  /** Fecha de arranque (pruebas); la página no lo pasa. */
  inicial?: FechaCotizada
}) {
  const [fecha, setFecha] = useState<FechaCotizada | null>(inicial ?? null)
  const elegir = useCallback((f: FechaCotizada) => {
    setFecha(f)
    irAlBloque()
  }, [])
  const quitar = useCallback(() => setFecha(null), [])
  const valor = useMemo(() => ({ fecha, elegir, quitar }), [fecha, elegir, quitar])
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useFechaCotizacion(): Valor | null {
  return useContext(Contexto)
}
