import { z } from 'zod'
import { PHONE_MX_MESSAGE, tryNormalizeMxPhone } from './phone-mx'

/**
 * Campo de teléfono para los esquemas: recorta, normaliza con `tryNormalizeMxPhone` y entrega los
 * 10 dígitos. El error conserva el mensaje y la ruta del campo.
 */
export function mxPhoneSchema() {
  return z
    .string()
    .trim()
    .transform((value, ctx) => {
      const digits = tryNormalizeMxPhone(value)
      if (digits === null) {
        ctx.addIssue({ code: 'custom', message: PHONE_MX_MESSAGE })
        return z.NEVER
      }
      return digits
    })
}
