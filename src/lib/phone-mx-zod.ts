import { z } from 'zod'
import { PHONE_MX_MESSAGE, tryNormalizeMxPhone } from './phone-mx'

/**
 * Campo de teléfono para los esquemas: recorta, normaliza con `tryNormalizeMxPhone` y entrega los
 * 10 dígitos. El error conserva el mensaje y la ruta del campo.
 *
 * `allowEmpty` deja pasar el texto vacío (ya recortado) y lo entrega como `''`: es el teléfono
 * opcional del personal, donde vacío lo borra. Se resuelve dentro de este mismo esquema y no con
 * `z.union([z.literal(''), mxPhoneSchema()])`: en Zod 4 el error de un `transform` aborta, y una
 * unión con las dos ramas fallidas pierde el mensaje y devuelve «Invalid input».
 */
export function mxPhoneSchema(options: { allowEmpty?: boolean } = {}) {
  const { allowEmpty = false } = options
  return z
    .string()
    .trim()
    .transform((value, ctx) => {
      if (allowEmpty && value === '') return ''
      const digits = tryNormalizeMxPhone(value)
      if (digits === null) {
        ctx.addIssue({ code: 'custom', message: PHONE_MX_MESSAGE })
        return z.NEVER
      }
      return digits
    })
}
