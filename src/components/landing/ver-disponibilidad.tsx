'use client'

import { useSalonConsulta } from './cotizacion-fecha'
import { botonContorno } from './estilo'

/** Botón de la tarjeta de un salón (solo hay con más de uno): deja ese salón elegido en la consulta. */
export function BotonVerDisponibilidad({ salonId, nombre }: { salonId: string; nombre: string }) {
  const salon = useSalonConsulta()
  if (!salon) return null
  return (
    <button type="button" onClick={() => salon.elegirSalon(salonId)} className={botonContorno}>
      Ver disponibilidad
      <span className="sr-only"> de {nombre}</span>
    </button>
  )
}
