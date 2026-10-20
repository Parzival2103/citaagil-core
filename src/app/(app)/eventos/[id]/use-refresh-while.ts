'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

export const REFRESH_EVERY_MS = 3_000
export const REFRESH_LIMIT = 20

/** §7.2 "Generando…": vuelve a pedir la página cada 3 s mientras haga falta, un minuto como máximo. */
export function useRefreshWhile(active: boolean): { timedOut: boolean; refresh: () => void } {
  const router = useRouter()
  const [ticks, setTicks] = useState(0)
  useEffect(() => {
    if (!active || ticks >= REFRESH_LIMIT) return
    const timer = setTimeout(() => {
      setTicks((n) => n + 1)
      router.refresh()
    }, REFRESH_EVERY_MS)
    return () => clearTimeout(timer)
  }, [active, ticks, router])
  return {
    timedOut: active && ticks >= REFRESH_LIMIT,
    refresh: () => {
      setTicks(0)
      router.refresh()
    },
  }
}
