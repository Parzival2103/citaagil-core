import { mkdtemp, readdir, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  PROOFS_DIR,
  proofRelativePath,
  readProofFile,
  removeProofFile,
  writeProofFile,
} from '@/modules/payments/proof-storage'

let root = ''
beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'citaagil-proofs-'))
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('archivos de comprobantes (escritura atómica)', () => {
  it('escribe, relee los mismos bytes y no deja temporales', async () => {
    const bytes = new Uint8Array([1, 2, 3, 4])
    const rel = await writeProofFile(root, 'abc', 'jpg', bytes)
    expect(rel).toBe(proofRelativePath('abc', 'jpg'))
    expect(rel).toBe('proofs/abc.jpg')
    expect(new Uint8Array((await readProofFile(root, rel))!)).toEqual(bytes)
    expect(await readdir(path.join(root, PROOFS_DIR))).toEqual(['abc.jpg'])
  })

  it('leer un archivo que falta devuelve null y borrar dos veces no falla', async () => {
    expect(await readProofFile(root, 'proofs/nada.pdf')).toBeNull()
    const rel = await writeProofFile(root, 'x', 'pdf', new Uint8Array([9]))
    await removeProofFile(root, rel)
    await removeProofFile(root, rel)
    expect(await readProofFile(root, rel)).toBeNull()
  })

  it('no sale de la carpeta de comprobantes', async () => {
    await expect(readProofFile(root, '../etc/passwd')).rejects.toThrow()
    await expect(readProofFile(root, 'documents/x.pdf')).rejects.toThrow()
    await expect(removeProofFile(root, 'proofs/../../x')).rejects.toThrow()
  })
})
