/** Tope de la imagen del QR que llega al navegador (diseño §3). */
export const QR_MAX_BYTES = 200 * 1024

export type QrImage = { ok: true; image: string } | { ok: false }

/** Valida el QR del proveedor: base64 crudo se envuelve como PNG; un data URL de imagen se conserva. */
export function toQrDataUrl(raw: string): QrImage {
  const value = raw.trim()
  if (!value) return { ok: false }
  const image = value.startsWith('data:image/') ? value : `data:image/png;base64,${value}`
  return image.length > QR_MAX_BYTES ? { ok: false } : { ok: true, image }
}
