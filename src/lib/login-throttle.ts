// Tope de intentos de inicio de sesión por correo (spec §10 «Seguridad»; revisión de seguridad M1).
// Complementa el rate limit por IP de Better Auth: quien rota IPs no puede probar contraseñas sin fin
// contra un mismo correo. Vive en memoria porque hay un solo proceso `web` por instalación.

const MAX_CLAVES = 10_000

type Entrada = { fallos: number; desde: number }

export type LoginThrottle = {
  /** Milisegundos que faltan para volver a intentar con este correo, o 0. */
  blockedFor(email: string): number
  fail(email: string): void
  succeed(email: string): void
  size(): number
}

export function createLoginThrottle({
  max = 10,
  windowMs = 15 * 60_000,
  now = Date.now,
}: { max?: number; windowMs?: number; now?: () => number } = {}): LoginThrottle {
  const mapa = new Map<string, Entrada>()
  const clave = (email: string) => email.trim().toLowerCase()
  const vencida = (e: Entrada, t: number) => t - e.desde >= windowMs

  // Una clave entra al final al empezar su ventana y no se mueve después: el mapa queda ordenado por
  // `desde`, y las vencidas están al principio. La poda se detiene en la primera que sigue viva.
  function podar(t: number) {
    for (const [k, e] of mapa) {
      if (!vencida(e, t)) break
      mapa.delete(k)
    }
    // Map recorre en orden de inserción: las primeras claves son las más viejas.
    for (const k of mapa.keys()) {
      if (mapa.size <= MAX_CLAVES) break
      mapa.delete(k)
    }
  }

  return {
    blockedFor(email) {
      const e = mapa.get(clave(email))
      const t = now()
      if (!e || vencida(e, t) || e.fallos < max) return 0
      return e.desde + windowMs - t
    },
    fail(email) {
      const k = clave(email)
      const t = now()
      const e = mapa.get(k)
      if (e && !vencida(e, t)) e.fallos++
      else {
        mapa.delete(k)
        mapa.set(k, { fallos: 1, desde: t })
      }
      podar(t)
    },
    succeed(email) {
      mapa.delete(clave(email))
    },
    size: () => mapa.size,
  }
}
