'use client'

import { useEffect, useState } from 'react'
import type { DuplicateMatch } from '@/modules/customers/queries'
import { lookupPhoneAction } from './phone-lookup'

const PHONE_RE = /^\d{10}$/

/**
 * Consulta en vivo de clientes con el mismo teléfono mientras se escribe. Dispara con 10 dígitos y
 * rebote; es una ayuda: la comprobación al guardar (`quickCapture`, `customersService.create`)
 * sigue siendo la autoridad. El resultado se guarda junto al teléfono consultado, así un
 * resultado viejo nunca se muestra para otro número (y no hay `setState` síncrono en el efecto).
 */
export function usePhoneMatches(
  phone: string,
  delayMs = 300,
): { matches: DuplicateMatch[]; checking: boolean } {
  const [result, setResult] = useState<{ phone: string; matches: DuplicateMatch[] } | null>(null)
  const valid = PHONE_RE.test(phone)
  useEffect(() => {
    if (!valid) return
    let cancelled = false
    const timer = setTimeout(() => {
      void lookupPhoneAction(phone).then((r) => {
        if (!cancelled) setResult({ phone, matches: r.ok ? r.data : [] })
      })
    }, delayMs)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [phone, valid, delayMs])
  const fresh = valid && result !== null && result.phone === phone
  return { matches: fresh && result ? result.matches : [], checking: valid && !fresh }
}
