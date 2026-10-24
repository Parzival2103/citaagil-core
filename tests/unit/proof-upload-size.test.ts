import { describe, expect, it } from 'vitest'
import { PROOF_MAX_UPLOAD_BYTES } from '@/modules/payments/domain/proof-file'
import { checkDeclaredSize, MULTIPART_OVERHEAD } from '@/modules/payments/domain/proof-upload-size'

describe('checkDeclaredSize (tope de 25 MB antes de leer el cuerpo)', () => {
  it('sin Content-Length o con basura responde 411', () => {
    for (const bad of [
      null,
      '',
      'abc',
      'NaN',
      '-1',
      '1.5',
      '1e9',
      '0x10',
      'Infinity',
      '99999999999999999999',
    ]) {
      expect(checkDeclaredSize(bad)).toEqual({ ok: false, status: 411 })
    }
  })

  it('sobre el límite más el margen responde 413', () => {
    expect(checkDeclaredSize(String(PROOF_MAX_UPLOAD_BYTES + MULTIPART_OVERHEAD + 1))).toEqual({
      ok: false,
      status: 413,
    })
  })

  it('dentro del límite pasa (incluido el margen exacto y el cero)', () => {
    expect(checkDeclaredSize(String(PROOF_MAX_UPLOAD_BYTES + MULTIPART_OVERHEAD))).toEqual({
      ok: true,
    })
    expect(checkDeclaredSize('0')).toEqual({ ok: true })
    expect(checkDeclaredSize('1024')).toEqual({ ok: true })
  })
})
