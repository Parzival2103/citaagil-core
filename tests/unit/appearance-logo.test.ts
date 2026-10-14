import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { ValidationError } from '@/lib/errors'
import {
  assertLogo,
  discardStagedLogo,
  publishStagedLogo,
  stageLogoBytes,
} from '@/modules/appearance/logo'

describe('assertLogo', () => {
  it('rechaza un tipo que no es imagen', () => {
    expect(() => assertLogo({ type: 'text/plain', size: 10 })).toThrow(ValidationError)
  })
  it('rechaza más de 1 MB', () => {
    expect(() => assertLogo({ type: 'image/png', size: 1_000_001 })).toThrow(ValidationError)
  })
  it('acepta png pequeño', () => {
    expect(assertLogo({ type: 'image/png', size: 100 })).toBe('png')
  })
})

describe('stageLogoBytes', () => {
  let root = ''
  afterEach(async () => {
    if (root) await rm(root, { recursive: true, force: true })
  })

  it('no sustituye ni borra el logo vigente hasta publicar', async () => {
    root = await mkdtemp(path.join(tmpdir(), 'ca-logo-'))
    const dir = path.join(root, 'brand')
    await mkdir(dir)
    await writeFile(path.join(dir, 'logo.png'), 'png-viejo')
    await writeFile(path.join(dir, 'logo.jpg'), 'jpg-viejo')
    const staged = await stageLogoBytes(root, {
      type: 'image/png',
      size: 5,
      bytes: Buffer.from('nuevo'),
    })
    expect(staged.ext).toBe('png')
    expect(await readFile(path.join(dir, 'logo.png'), 'utf8')).toBe('png-viejo')
    expect(await readFile(path.join(dir, 'logo.jpg'), 'utf8')).toBe('jpg-viejo')
    await publishStagedLogo(root, staged)
    expect(await readFile(path.join(dir, 'logo.png'), 'utf8')).toBe('nuevo')
    await expect(readFile(path.join(dir, 'logo.jpg'))).rejects.toThrow()
  })

  it('un tipo inválido no escribe archivos', async () => {
    root = await mkdtemp(path.join(tmpdir(), 'ca-logo-'))
    await expect(
      stageLogoBytes(root, { type: 'text/plain', size: 4, bytes: Buffer.from('nope') }),
    ).rejects.toThrow(ValidationError)
    await expect(readFile(path.join(root, 'brand', 'logo.png'))).rejects.toThrow()
  })

  it('descartar solo borra el archivo entrante', async () => {
    root = await mkdtemp(path.join(tmpdir(), 'ca-logo-'))
    const dir = path.join(root, 'brand')
    await mkdir(dir)
    await writeFile(path.join(dir, 'logo.png'), 'png-viejo')
    const staged = await stageLogoBytes(root, {
      type: 'image/png',
      size: 5,
      bytes: Buffer.from('nuevo'),
    })
    await discardStagedLogo(root, staged)
    expect(await readFile(path.join(dir, 'logo.png'), 'utf8')).toBe('png-viejo')
  })

  it('dos guardados a la vez con la misma extensión no comparten archivo de staging', async () => {
    root = await mkdtemp(path.join(tmpdir(), 'ca-logo-'))
    const [a, b] = await Promise.all([
      stageLogoBytes(root, { type: 'image/png', size: 3, bytes: Buffer.from('AAA') }),
      stageLogoBytes(root, { type: 'image/png', size: 3, bytes: Buffer.from('BBB') }),
    ])
    // Si compartieran nombre, el segundo stage habría pisado los bytes del primero.
    expect(a.token).not.toBe(b.token)
    const dir = path.join(root, 'brand')
    await publishStagedLogo(root, a)
    expect(await readFile(path.join(dir, 'logo.png'), 'utf8')).toBe('AAA')
    // El staging de `b` sigue intacto y publicable, sin importar lo que le pasó a `a`.
    await publishStagedLogo(root, b)
    expect(await readFile(path.join(dir, 'logo.png'), 'utf8')).toBe('BBB')
  })
})
