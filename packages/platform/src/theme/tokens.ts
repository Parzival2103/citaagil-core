/** Color de fábrica de la marca (el del logo actual). Cada instalación puede cambiarlo. */
export const DEFAULT_PRIMARY = '#366EDD'

/** Verde oficial de WhatsApp. Es marca de un tercero: no se deriva del primario ni cambia con el esquema. */
export const WHATSAPP = '#25D366'

export type MenuScheme = 'LIGHT' | 'DARK'

type ProductPalette = {
  background: string
  foreground: string
  card: string
  muted: string
  mutedForeground: string
  border: string
  borderControl: string
  success: string
  warning: string
  danger: string
  info: string
  /**
   * Rojo y amarillo vivos solo para marcas de color sin texto (puntos y franjas del calendario).
   * `danger` y `warning` son oscuros para que el texto se lea; estos no se usan para texto.
   */
  markDanger: string
  markWarning: string
  /** Colores vivos solo para las tarjetas KPI de Inicio (fondo, círculo del icono y glifo). Nunca para texto suelto. */
  kpiSuccessBg: string
  kpiSuccessTile: string
  kpiSuccessFg: string
  kpiLilacBg: string
  kpiLilacTile: string
  kpiLilacFg: string
  kpiWarningBg: string
  kpiWarningTile: string
  kpiWarningFg: string
  /** Lavanda reservada. No es estado, botón ni enlace. */
  lilac: string
}

export const PRODUCT_LIGHT: ProductPalette = {
  background: '#EEF1F4',
  foreground: '#1B2430',
  card: '#F8F9FB',
  muted: '#E2E7EC',
  mutedForeground: '#4E5966',
  border: '#D5DCE3',
  borderControl: '#7E8A96',
  success: '#145C38',
  warning: '#6E4A12',
  danger: '#8C2F2F',
  info: '#1E3A5F',
  markDanger: '#DC2626',
  markWarning: '#EAB308',
  kpiSuccessBg: '#D1FACF',
  kpiSuccessTile: '#A8F0A4',
  kpiSuccessFg: '#15803D',
  kpiLilacBg: '#EDE9FE',
  kpiLilacTile: '#DDD6FE',
  kpiLilacFg: '#6D28D9',
  kpiWarningBg: '#FCEEB3',
  kpiWarningTile: '#F9DC6E',
  kpiWarningFg: '#A35400',
  lilac: '#6B538F',
}

export const PRODUCT_DARK: ProductPalette = {
  background: '#14181E',
  foreground: '#E8EDF2',
  card: '#1C222B',
  muted: '#2A313B',
  mutedForeground: '#B7C0CA',
  border: '#343D49',
  borderControl: '#66727F',
  success: '#8FCBB0',
  warning: '#E2C48A',
  danger: '#F0B4B0',
  info: '#B9D0EA',
  markDanger: '#F87171',
  markWarning: '#FACC15',
  kpiSuccessBg: '#173A27',
  kpiSuccessTile: '#1F5236',
  kpiSuccessFg: '#4ADE80',
  kpiLilacBg: '#2A2440',
  kpiLilacTile: '#3B3163',
  kpiLilacFg: '#C4B5FD',
  kpiWarningBg: '#3A3115',
  kpiWarningTile: '#5A4A12',
  kpiWarningFg: '#FACC15',
  lilac: '#D9C8F2',
}
