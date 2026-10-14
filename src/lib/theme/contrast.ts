import { ContrastError } from '../errors'

export { ContrastError }

export type BrandPaint = {
  primary: string
  primaryForeground: string
  onFill: number
  onPage: number
  adjusted: boolean
  /** `onPage >= 3`: si es `false`, este color NO debe pintar texto/borde plano sobre el fondo
   *  de página (WCAG 1.4.11, 3:1 para componentes de UI). Solo es seguro como RELLENO
   *  (`bg-primary` + `primaryForeground`), que ya garantiza `onFill >= 4.5` aparte. */
  safeAsForeground: boolean
}

const PAGE_LIGHT = '#EEF1F4'
const PAGE_DARK = '#14181E'
const INK = '#14181E'
const WHITE = '#FFFFFF'
const LIGHTEN_TO = '#E8EDF2'
const TEXT_MIN = 4.5

type Rgb = { r: number; g: number; b: number }

/** `#RRGGBB` en mayúsculas. Quita un `#` de más y expande `#RGB`. */
function normalizeHex(raw: string): string {
  let s = raw.trim().toUpperCase()
  if (s.startsWith('##')) s = s.slice(1)
  if (/^#[0-9A-F]{3}$/.test(s)) {
    const r = s.charAt(1)
    const g = s.charAt(2)
    const b = s.charAt(3)
    s = `#${r}${r}${g}${g}${b}${b}`
  }
  if (!/^#[0-9A-F]{6}$/.test(s)) throw new ContrastError()
  return s
}

function rgbOf(hex: string): Rgb {
  return {
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16),
  }
}

function hexOf(rgb: Rgb): string {
  const channel = (n: number) => Math.round(n).toString(16).toUpperCase().padStart(2, '0')
  return `#${channel(rgb.r)}${channel(rgb.g)}${channel(rgb.b)}`
}

function linearize(channel: number): number {
  const s = channel / 255
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

function luminance(hex: string): number {
  const { r, g, b } = rgbOf(hex)
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b)
}

/** Ratio WCAG 2.2 a partir de la luminancia relativa sRGB. */
export function contrastRatio(a: string, b: string): number {
  const l1 = luminance(normalizeHex(a))
  const l2 = luminance(normalizeHex(b))
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

function chroma(hex: string): number {
  const { r, g, b } = rgbOf(hex)
  return (Math.max(r, g, b) - Math.min(r, g, b)) / 255
}

/** El de blanco o tinta con mayor ratio, si ese ratio llega a 4.5. */
function pickForeground(fill: string): string | null {
  const onWhite = contrastRatio(fill, WHITE)
  const onInk = contrastRatio(fill, INK)
  if (Math.max(onWhite, onInk) < TEXT_MIN) return null
  return onWhite >= onInk ? WHITE : INK
}

function mixToward(from: string, to: string, step: number): string {
  const a = rgbOf(from)
  const b = rgbOf(to)
  const channel = (x: number, y: number) => x + ((y - x) * step) / 100
  return hexOf({ r: channel(a.r, b.r), g: channel(a.g, b.g), b: channel(a.b, b.b) })
}

function paint(primary: string, adjusted: boolean, page: string): BrandPaint {
  const primaryForeground = pickForeground(primary)
  if (!primaryForeground) throw new ContrastError()
  const onPage = contrastRatio(primary, page)
  return {
    primary,
    primaryForeground,
    onFill: contrastRatio(primary, primaryForeground),
    onPage,
    adjusted,
    safeAsForeground: onPage >= 3,
  }
}

export function deriveBrand(hex: string, scheme: 'LIGHT' | 'DARK'): BrandPaint {
  const primary = normalizeHex(hex)
  if (scheme === 'LIGHT') {
    const foreground = pickForeground(primary)
    if (!foreground) throw new ContrastError()
    const onPage = contrastRatio(primary, PAGE_LIGHT)
    if (onPage < 3 && chroma(primary) < 0.15) throw new ContrastError()
    return paint(primary, false, PAGE_LIGHT)
  }

  const asIs = pickForeground(primary)
  if (asIs && contrastRatio(primary, PAGE_DARK) >= TEXT_MIN) {
    return paint(primary, false, PAGE_DARK)
  }

  for (let step = 1; step <= 100; step++) {
    const mixed = mixToward(primary, LIGHTEN_TO, step)
    const foreground = pickForeground(mixed)
    if (!foreground) continue
    if (contrastRatio(mixed, PAGE_DARK) < TEXT_MIN) continue
    return paint(mixed, mixed !== primary, PAGE_DARK)
  }
  throw new ContrastError()
}
