export const MENSAJE_POR_DEFECTO =
  'Hola, me gustaría información[ sobre {salon}][ para el {fecha}][ del paquete {paquete}].'

type Valores = { fecha?: string; salon?: string; paquete?: string }

const MARCA = /\{(fecha|salon|paquete)\}/g

/**
 * Diseño §3.5: un tramo `[ … ]` se quita entero si alguno de sus marcadores no tiene valor;
 * después se sustituyen los marcadores restantes (un marcador suelto sin valor queda vacío).
 */
export function mensajeWhatsapp(plantilla: string | null, v: Valores): string {
  const conTramos = (plantilla ?? MENSAJE_POR_DEFECTO).replace(
    /\[([^\]]*)\]/g,
    (_, tramo: string) => {
      const marcas = [...tramo.matchAll(MARCA)].map((m) => m[1] as keyof Valores)
      return marcas.every((k) => v[k]) ? tramo : ''
    },
  )
  return conTramos.replace(MARCA, (_, k: keyof Valores) => v[k] ?? '')
}

export function enlaceWhatsapp(telefono10: string, mensaje: string): string {
  return `https://wa.me/52${telefono10}?text=${encodeURIComponent(mensaje)}`
}
