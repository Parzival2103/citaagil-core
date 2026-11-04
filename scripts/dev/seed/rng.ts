/**
 * RNG reproducible para la semilla local. `--seed` fija los conteos y patrones: misma semilla,
 * misma forma (no los mismos UUID).
 *
 * mulberry32: 32 bits de estado, suficiente para datos de prueba y sin dependencias.
 */
export type Rng = {
  /** Uniforme en `[0, 1)`. */
  next(): number
  /** Entero uniforme e **inclusivo** en `[min, max]`. */
  int(min: number, max: number): number
  /** Elemento uniforme; falla si el arreglo está vacío. */
  pick<T>(xs: readonly T[]): T
}

export function createRng(seed: number): Rng {
  if (!Number.isFinite(seed)) throw new Error(`Semilla inválida: ${seed}`)
  let a = seed >>> 0
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
  const int = (min: number, max: number): number => {
    if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
      throw new Error(`Rango inválido: [${min}, ${max}]`)
    }
    return min + Math.floor(next() * (max - min + 1))
  }
  const pick = <T>(xs: readonly T[]): T => {
    if (xs.length === 0) throw new Error('No se puede elegir de un arreglo vacío')
    return xs[int(0, xs.length - 1)]!
  }
  return { next, int, pick }
}
