import { deriveBrand } from './contrast'
import { DEFAULT_PRIMARY, PRODUCT_DARK, PRODUCT_LIGHT, WHATSAPP, type MenuScheme } from './tokens'

export { DEFAULT_PRIMARY }
export type { MenuScheme }

export function themeStyle(input: { scheme: MenuScheme; primary: string }): Record<string, string> {
  const palette = input.scheme === 'LIGHT' ? PRODUCT_LIGHT : PRODUCT_DARK
  const brand = deriveBrand(input.primary, input.scheme)
  return {
    '--background': palette.background,
    '--foreground': palette.foreground,
    '--card': palette.card,
    '--primary': brand.primary,
    '--primary-foreground': brand.primaryForeground,
    // Texto/borde plano sobre la página: el primario solo si tiene 3:1 o más contra ella
    // (`safeAsForeground`); si no, cae al texto neutro, que siempre es legible.
    '--primary-on-page': brand.safeAsForeground ? brand.primary : palette.foreground,
    '--muted': palette.muted,
    '--muted-foreground': palette.mutedForeground,
    '--border': palette.border,
    '--border-control': palette.borderControl,
    '--success': palette.success,
    '--warning': palette.warning,
    '--danger': palette.danger,
    '--info': palette.info,
    '--mark-danger': palette.markDanger,
    '--mark-warning': palette.markWarning,
    '--kpi-success-bg': palette.kpiSuccessBg,
    '--kpi-success-tile': palette.kpiSuccessTile,
    '--kpi-success-fg': palette.kpiSuccessFg,
    '--kpi-lilac-bg': palette.kpiLilacBg,
    '--kpi-lilac-tile': palette.kpiLilacTile,
    '--kpi-lilac-fg': palette.kpiLilacFg,
    '--kpi-warning-bg': palette.kpiWarningBg,
    '--kpi-warning-tile': palette.kpiWarningTile,
    '--kpi-warning-fg': palette.kpiWarningFg,
    '--lilac': palette.lilac,
    '--whatsapp': WHATSAPP,
  }
}

/** `clave:valor;clave:valor` sin espacios, para el atributo `style` de `<html>`. */
export function themeStyleToString(vars: Record<string, string>): string {
  return Object.entries(vars)
    .map(([key, value]) => `${key}:${value}`)
    .join(';')
}
