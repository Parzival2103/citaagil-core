'use client'

import { useEffect, useState } from 'react'
import { tryNormalizeMxPhone } from '@/lib/phone-mx'
import type { DuplicateMatch } from '@/modules/customers/queries'
import { lookupPhoneAction } from './phone-lookup'

/**
 * Consulta en vivo de clientes con el mismo teléfono mientras se escribe. Dispara con rebote cuando
 * el texto es un teléfono de México (se normaliza a 10 dígitos: máscara, `+52`, `01`); es una
 * ayuda: la comprobación al guardar (`quickCapture`, `customersService.create`) sigue siendo la
 * autoridad. El resultado se guarda junto al teléfono consultado, así un resultado viejo nunca se
 * muestra para otro número (y no hay `setState` síncrono en el efecto).
 */
export function usePhoneMatches(
  phone: string,
  delayMs = 300,
): { matches: DuplicateMatch[]; checking: boolean } {
  const [result, setResult] = useState<{ phone: string; matches: DuplicateMatch[] } | null>(null)
  const digits = tryNormalizeMxPhone(phone)
  const valid = digits !== null
  useEffect(() => {
    if (digits === null) return
    let cancelled = false
    const timer = setTimeout(() => {
      void lookupPhoneAction(digits).then((r) => {
        if (!cancelled) setResult({ phone: digits, matches: r.ok ? r.data : [] })
      })
    }, delayMs)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [digits, delayMs])
  const fresh = valid && result !== null && result.phone === digits
  return { matches: fresh && result ? result.matches : [], checking: valid && !fresh }
}
