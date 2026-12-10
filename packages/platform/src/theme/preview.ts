import { themeStyle, themeStyleToString } from './apply'
import { DEFAULT_PRIMARY, type MenuScheme } from './tokens'

export const PREVIEW_COOKIE = 'ca-appearance-preview'

export type AppearancePreview = { primaryColor: string; menuScheme: MenuScheme }

const HEX = /^#[0-9A-Fa-f]{6}$/
const FALLBACK: AppearancePreview = { primaryColor: DEFAULT_PRIMARY, menuScheme: 'LIGHT' }

export function encodePreview(p: AppearancePreview): string {
  return JSON.stringify({ primaryColor: p.primaryColor, menuScheme: p.menuScheme })
}

/** `null` si el JSON no trae `#RRGGBB` y `LIGHT|DARK`. No lanza. */
export function decodePreview(raw: string | undefined): AppearancePreview | null {
  if (!raw) return null
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  if (typeof record.primaryColor !== 'string' || !HEX.test(record.primaryColor)) return null
  if (record.menuScheme !== 'LIGHT' && record.menuScheme !== 'DARK') return null
  return { primaryColor: record.primaryColor, menuScheme: record.menuScheme }
}

function paintPair(pair: AppearancePreview): string | null {
  try {
    return themeStyleToString(themeStyle({ scheme: pair.menuScheme, primary: pair.primaryColor }))
  } catch {
    return null
  }
}

export type PaintedAppearance = AppearancePreview & { css: string }

/**
 * Resuelve el par (preview, luego el guardado, luego el sello) Y construye su CSS en una sola
 * pasada. `deriveBrand` es costoso y esta es la ruta caliente del layout raíz: antes se volvía
 * a resolver el par (y a derivar la marca) por cada llamada a `paintedAppearance`/`paintStyle`,
 * hasta 3 veces por request. Quien necesite ambos datos debe llamar esto una sola vez.
 */
export function paintedAppearance(
  saved: AppearancePreview,
  preview: AppearancePreview | null,
): PaintedAppearance {
  if (preview) {
    const css = paintPair(preview)
    if (css) return { ...preview, css }
  }
  const savedCss = paintPair(saved)
  if (savedCss) return { ...saved, css: savedCss }
  return { ...FALLBACK, css: paintPair(FALLBACK) ?? '' }
}

export function paintStyle(saved: AppearancePreview, preview: AppearancePreview | null): string {
  return paintedAppearance(saved, preview).css
}
