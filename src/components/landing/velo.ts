/**
 * Velo de la portada (H-0028). Criterio: texto blanco ≥ 4.5:1 (D-25, CA-26) sobre la foto más clara
 * posible, que es blanco puro. Se mezcla en sRGB, igual que el navegador: con alfa `a` de negro el
 * fondo queda en (1 - a) y el contraste del blanco es 1.05 / (L + 0.05).
 */
export const CONTRASTE_MIN = 4.5

function luminancia(canal: number): number {
  return canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4
}

export function contrasteBlancoSobreBlanco(alfaNegro: number): number {
  const l = luminancia(1 - alfaNegro)
  return 1.05 / (l + 0.05)
}

function alfaMinimo(): number {
  let a = 0
  while (contrasteBlancoSobreBlanco(a) < CONTRASTE_MIN) a = Math.round((a + 0.01) * 100) / 100
  return a
}

export const ALFA_MIN_TEXTO = alfaMinimo()

/** Opacidad del negro donde va el texto. Debe ser ≥ ALFA_MIN_TEXTO. */
export const ALFA_TEXTO = 0.6

// Móvil (< sm): el texto ocupa casi todo el ancho, así que el degradado vertical cubre todo el ancho.
export const VELO_MOVIL =
  'pointer-events-none absolute inset-0 bg-gradient-to-b from-black/60 via-black/60 to-black/80 sm:hidden'

// Desde sm: elipse anclada abajo a la izquierda. Plató de 0.6 hasta el 80 % del radio (cubre el título
// de hasta max-w-3xl y los botones) y se aclara hasta 0.12 en el resto, para que se vea la foto.
export const VELO_SM =
  'pointer-events-none absolute inset-0 max-sm:hidden bg-[radial-gradient(ellipse_140%_140%_at_0%_100%,rgb(0_0_0/0.68)_0%,rgb(0_0_0/0.6)_80%,rgb(0_0_0/0.12)_100%)]'
