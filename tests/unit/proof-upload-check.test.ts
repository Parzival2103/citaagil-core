import { describe, expect, it } from 'vitest'
import { checkProofFile } from '@/app/(app)/eventos/[id]/upload-proof'
import {
  PROOF_MAX_UPLOAD_BYTES,
  PROOF_TOO_LARGE_MESSAGE,
} from '@/modules/payments/domain/proof-file'

describe('revisión del archivo antes de subirlo', () => {
  it('acepta imágenes JPEG, PNG y WebP y PDF dentro del peso', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']) {
      expect(checkProofFile({ size: 1_000_000, type })).toBeNull()
    }
    expect(checkProofFile({ size: 11 * 1024 * 1024, type: 'image/png' })).toBeNull()
  })

  it('rechaza vacío, más de 25 MB y otros tipos (el servidor decide por los bytes igualmente)', () => {
    expect(checkProofFile({ size: 0, type: 'image/png' })).toBe('El archivo está vacío')
    expect(checkProofFile({ size: PROOF_MAX_UPLOAD_BYTES + 1, type: 'image/png' })).toBe(
      PROOF_TOO_LARGE_MESSAGE,
    )
    expect(checkProofFile({ size: 100, type: 'image/heic' })).toBe(
      'Usa una imagen JPEG, PNG o WebP, o un PDF',
    )
    expect(checkProofFile({ size: 100, type: '' })).toBe(
      'Usa una imagen JPEG, PNG o WebP, o un PDF',
    )
  })
})
