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
    const relative = await stageLogoBytes(root, {
      type: 'image/png',
      size: 5,
      bytes: Buffer.from('nuevo'),
    })
    expect(relative).toBe('brand/logo.png')
    expect(await readFile(path.join(dir, 'logo.png'), 'utf8')).toBe('png-viejo')
    expect(await readFile(path.join(dir, 'logo.jpg'), 'utf8')).toBe('jpg-viejo')
    await publishStagedLogo(root, 'png')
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
    await stageLogoBytes(root, { type: 'image/png', size: 5, bytes: Buffer.from('nuevo') })
    await discardStagedLogo(root, 'png')
    expect(await readFile(path.join(dir, 'logo.png'), 'utf8')).toBe('png-viejo')
    await expect(readFile(path.join(dir, '.incoming-logo.png'))).rejects.toThrow()
  })
})
