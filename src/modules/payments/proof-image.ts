import sharp from 'sharp'
import { ValidationError } from '@/lib/errors'
import { createSemaphore } from '@/lib/limits'
import { logger } from '@/lib/logger'
import { PROOF_JPEG_QUALITY, PROOF_MAX_SIDE_PX } from './domain/proof-file'

// Decodificar una foto ocupa unos 3 bytes por píxel: 50 MP son ~150 MB. Con el tope de píxeles y
// como mucho 2 a la vez, el pico cabe en el tope de memoria de `web` (spec §10 «Seguridad»; revisión
// de seguridad M4). Una foto de celular anda en 12 a 48 MP.
export const PROOF_MAX_INPUT_PIXELS = 50_000_000
const compactSemaphore = createSemaphore(2)

/**
 * Decisión 12: se decodifica y se recodifica siempre. Eso compacta, aplica la orientación EXIF, quita
 * todos los metadatos (GPS incluido; `sharp` no los conserva si no se pide `withMetadata`) y
 * descarta lo que no sea una imagen real.
 */
export async function compactProofImage(input: Uint8Array): Promise<Uint8Array> {
  try {
    const out = await compactSemaphore.run(() =>
      sharp(input, { failOn: 'error', limitInputPixels: PROOF_MAX_INPUT_PIXELS })
        .rotate()
        .resize({
          width: PROOF_MAX_SIDE_PX,
          height: PROOF_MAX_SIDE_PX,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .flatten({ background: { r: 255, g: 255, b: 255 } })
        .jpeg({ quality: PROOF_JPEG_QUALITY })
        .toBuffer(),
    )
    return new Uint8Array(out)
  } catch (err) {
    // Una foto corrupta es un error del usuario, pero un fallo de memoria o de libvips no: queda en el registro (sin el contenido del archivo).
    logger.warn({ err, bytes: input.byteLength }, 'comprobante: no se pudo decodificar la imagen')
    throw new ValidationError(
      'No se pudo leer la imagen. Prueba con otra foto o con un PDF',
      'proof',
    )
  }
}
