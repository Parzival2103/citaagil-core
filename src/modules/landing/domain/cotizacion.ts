import { formatMoney } from '@/lib/money'
import { enlaceWhatsapp } from './whatsapp'

/** Cantidad máxima de un servicio en la cotización (0 equivale a no elegirlo). */
export const CANTIDAD_MAX = 99

/** Un paquete o servicio público: `precio` son centavos como cadena (nunca `number`). */
export type ItemPublico = { id: string; nombre: string; precio: string }
export type CatalogoPublico = { paquetes: ItemPublico[]; servicios: ItemPublico[] }

/** Lo que el visitante eligió: un paquete y la cantidad de cada servicio por su id. */
export type Seleccion = { paqueteId: string | null; cantidades: Record<string, number> }

export type LineaCotizada = { nombre: string; cantidad: number; importe: bigint }
export type Cotizacion = { paquete: LineaCotizada; servicios: LineaCotizada[]; subtotal: bigint }

/** Entero de 0 a `CANTIDAD_MAX`; lo que no es un número finito cuenta como 0. */
export function acotarCantidad(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.min(CANTIDAD_MAX, Math.max(0, Math.trunc(n)))
}

/**
 * Paquete más Σ(precio × cantidad), todo en `bigint`. Sin paquete elegido (o con un id que no
 * existe) no hay cotización. Un servicio con cantidad 0 o un id desconocido no cuentan.
 */
export function cotizar(catalogo: CatalogoPublico, sel: Seleccion): Cotizacion | null {
  const elegido = catalogo.paquetes.find((p) => p.id === sel.paqueteId)
  if (!elegido) return null
  const paquete: LineaCotizada = {
    nombre: elegido.nombre,
    cantidad: 1,
    importe: BigInt(elegido.precio),
  }
  const servicios = catalogo.servicios.flatMap((s): LineaCotizada[] => {
    const cantidad = acotarCantidad(sel.cantidades[s.id] ?? 0)
    if (cantidad === 0) return []
    return [{ nombre: s.nombre, cantidad, importe: BigInt(s.precio) * BigInt(cantidad) }]
  })
  const subtotal = servicios.reduce((total, l) => total + l.importe, paquete.importe)
  return { paquete, servicios, subtotal }
}

/** Texto del mensaje (diseño §4.4); no usa la plantilla del operador. */
export function mensajeCotizacion(empresa: string, c: Cotizacion): string {
  return [
    `Hola, quiero cotizar con ${empresa}:`,
    `• ${c.paquete.nombre} — ${formatMoney(c.paquete.importe)}`,
    ...c.servicios.map((s) => `• ${s.cantidad} × ${s.nombre} — ${formatMoney(s.importe)}`),
    `Subtotal estimado: ${formatMoney(c.subtotal)}`,
    '¿Me confirman disponibilidad y el precio final?',
  ].join('\n')
}

export function enlaceCotizacion(telefono10: string, empresa: string, c: Cotizacion): string {
  return enlaceWhatsapp(telefono10, mensajeCotizacion(empresa, c))
}
