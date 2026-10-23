import sharp from 'sharp'
import { ValidationError } from '@/lib/errors'
import { logger } from '@/lib/logger'
import { PROOF_JPEG_QUALITY, PROOF_MAX_SIDE_PX } from './domain/proof-file'

/**
 * Decisión 12: se decodifica y se recodifica siempre. Eso compacta, aplica la orientación EXIF, quita
 * todos los metadatos (GPS incluido; `sharp` no los conserva si no se pide `withMetadata`) y
 * descarta lo que no sea una imagen real.
 */
export async function compactProofImage(input: Uint8Array): Promise<Uint8Array> {
  try {
    const out = await sharp(input, { failOn: 'error', limitInputPixels: 100_000_000 })
      .rotate()
      .resize({
        width: PROOF_MAX_SIDE_PX,
        height: PROOF_MAX_SIDE_PX,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .flatten({ background: { r: 255, g: 255, b: 255 } })
      .jpeg({ quality: PROOF_JPEG_QUALITY })
      .toBuffer()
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
