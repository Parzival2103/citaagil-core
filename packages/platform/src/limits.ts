// Límites en memoria para trabajo caro (spec §10 «Seguridad»; revisión de seguridad M4). Un solo
// proceso `web` por instalación: no hace falta guardarlos en la base.

const MAX_CLAVES = 10_000

export type Semaphore = { run<T>(fn: () => Promise<T>): Promise<T> }

/** Como mucho `n` tareas a la vez; las demás esperan en orden de llegada. */
export function createSemaphore(n: number): Semaphore {
  let activas = 0
  const cola: Array<() => void> = []
  const soltar = () => {
    const siguiente = cola.shift()
    if (siguiente) siguiente()
    else activas--
  }
  return {
    async run(fn) {
      if (activas < n) activas++
      // Quien sale le pasa su lugar al siguiente: `activas` no baja y nadie se cuela.
      else await new Promise<void>((resolve) => cola.push(resolve))
      try {
        return await fn()
      } finally {
        soltar()
      }
    },
  }
}

export type RateLimitHit = { ok: true } | { ok: false; retryAfterSec: number }

/** Ventana deslizante por usuario: como mucho `max` en `windowMs`. Un rechazo no cuenta. */
export function createUserRateLimit({
  max,
  windowMs,
  now = Date.now,
}: {
  max: number
  windowMs: number
  now?: () => number
}) {
  const mapa = new Map<string, number[]>()

  // Cada `hit` aceptado mueve su clave al final: el mapa queda ordenado por la última subida, y las
  // vencidas están al principio. La poda se detiene en la primera que sigue viva.
  function podar(t: number) {
    for (const [k, marcas] of mapa) {
      if (t - marcas[marcas.length - 1]! < windowMs) break
      mapa.delete(k)
    }
    for (const k of mapa.keys()) {
      if (mapa.size <= MAX_CLAVES) break
      mapa.delete(k)
    }
  }

  return {
    hit(userId: string): RateLimitHit {
      const t = now()
      const marcas = (mapa.get(userId) ?? []).filter((m) => t - m < windowMs)
      if (marcas.length >= max) {
        mapa.set(userId, marcas)
        return { ok: false, retryAfterSec: Math.ceil((marcas[0]! + windowMs - t) / 1000) }
      }
      marcas.push(t)
      mapa.delete(userId)
      mapa.set(userId, marcas)
      podar(t)
      return { ok: true }
    },
    size: () => mapa.size,
  }
}

/** «1 minuto», «15 minutos»: redondea hacia arriba. */
export function minutosParaVolver(ms: number): string {
  const m = Math.max(1, Math.ceil(ms / 60_000))
  return m === 1 ? '1 minuto' : `${m} minutos`
}

/** IP del visitante detrás de nginx (la misma cabecera que usa el login en `auth.ts`). */
export function ipKey(h: Headers): string {
  return h.get('x-real-ip')?.trim() || 'local'
}
