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

/** El par que sí se puede pintar: preview, luego el guardado, luego el sello. */
export function paintedAppearance(
  saved: AppearancePreview,
  preview: AppearancePreview | null,
): AppearancePreview {
  if (preview && paintPair(preview)) return preview
  if (paintPair(saved)) return saved
  return FALLBACK
}

export function paintStyle(saved: AppearancePreview, preview: AppearancePreview | null): string {
  return paintPair(paintedAppearance(saved, preview)) ?? paintPair(FALLBACK) ?? ''
}
