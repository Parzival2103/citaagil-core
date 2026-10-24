import { describe, expect, it } from 'vitest'
import {
  assertProofBytes,
  PROOF_ACCEPT,
  PROOF_MAX_PDF_BYTES,
  PROOF_MAX_UPLOAD_BYTES,
  PROOF_TOO_LARGE_MESSAGE,
  sniffProof,
} from '@/modules/payments/domain/proof-file'

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0]
const WEBP = [0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]
const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]

const withHeader = (header: number[], size: number) => {
  const out = new Uint8Array(size)
  out.set(header)
  return out
}
const rejection = (fn: () => unknown): unknown => {
  try {
    fn()
  } catch (error) {
    return error
  }
  return null
}

describe('tipo del comprobante por sus primeros bytes (decisión 12 de V6a)', () => {
  it('reconoce JPEG, PNG, WebP y PDF', () => {
    expect(sniffProof(new Uint8Array(JPEG))).toBe('IMAGE')
    expect(sniffProof(new Uint8Array(PNG))).toBe('IMAGE')
    expect(sniffProof(new Uint8Array(WEBP))).toBe('IMAGE')
    expect(sniffProof(new Uint8Array(PDF))).toBe('PDF')
  })

  it('no se fía del nombre ni del tipo declarado: HTML, SVG y texto no pasan', () => {
    const enc = (text: string) => new TextEncoder().encode(text)
    expect(sniffProof(enc('<html><script>alert(1)</script></html>'))).toBeNull()
    expect(sniffProof(enc('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull()
    expect(sniffProof(enc('hola'))).toBeNull()
    expect(sniffProof(new Uint8Array(0))).toBeNull()
    // RIFF que no es WebP (por ejemplo, un WAV)
    expect(
      sniffProof(new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45])),
    ).toBeNull()
  })

  it('el selector del navegador anuncia solo los cuatro tipos', () => {
    expect(PROOF_ACCEPT).toBe('image/jpeg,image/png,image/webp,application/pdf')
  })
})

describe('límites del comprobante', () => {
  it('acepta una imagen por encima de 10 MB y un PDF dentro del límite', () => {
    expect(assertProofBytes(withHeader(JPEG, 11 * 1024 * 1024))).toBe('IMAGE')
    expect(assertProofBytes(withHeader(PDF, PROOF_MAX_PDF_BYTES))).toBe('PDF')
  })

  it('rechaza vacío, más de 25 MB, PDF de más de 5 MB y tipos desconocidos', () => {
    expect(rejection(() => assertProofBytes(new Uint8Array(0)))).toMatchObject({
      code: 'VALIDATION',
      field: 'proof',
      message: 'El archivo está vacío',
    })
    expect(
      rejection(() => assertProofBytes(withHeader(PDF, PROOF_MAX_UPLOAD_BYTES + 1))),
    ).toMatchObject({ code: 'VALIDATION', message: PROOF_TOO_LARGE_MESSAGE })
    expect(
      rejection(() => assertProofBytes(withHeader(PDF, PROOF_MAX_PDF_BYTES + 1))),
    ).toMatchObject({ code: 'VALIDATION', message: 'El PDF no puede pasar de 5 MB' })
    expect(
      rejection(() => assertProofBytes(new TextEncoder().encode('no soy imagen'))),
    ).toMatchObject({
      code: 'VALIDATION',
      field: 'proof',
    })
  })
})
