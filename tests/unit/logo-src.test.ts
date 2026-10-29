import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// `env.FILES_DIR` se fija al importar la configuración; el test lo apunta a un temporal.
const fakeEnv = vi.hoisted(() => ({ FILES_DIR: '' }))
vi.mock('@/lib/config', () => ({ env: fakeEnv }))

import { logoDataUrl } from '@/modules/appearance/logo-src'

// PNG mínimo de 1x1 píxel.
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAHnOcQAAAAABJRU5ErkJggg==',
  'base64',
)

describe('logo de la cabecera', () => {
  let root = ''
  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'ca-logo-src-'))
    fakeEnv.FILES_DIR = root
  })
  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('sin ruta guardada no hay logo', async () => {
    expect(await logoDataUrl(null)).toBeNull()
  })

  it('una ruta que sale de FILES_DIR no se lee', async () => {
    await writeFile(path.join(path.dirname(root), 'ca-fuera.png'), PNG_1X1)
    expect(await logoDataUrl('../etc/passwd')).toBeNull()
    expect(await logoDataUrl('../ca-fuera.png')).toBeNull()
    await rm(path.join(path.dirname(root), 'ca-fuera.png'), { force: true })
  })

  it('un archivo que no existe da null', async () => {
    expect(await logoDataUrl('brand/logo.png')).toBeNull()
  })

  it('un png dentro de FILES_DIR se devuelve como data URL', async () => {
    await mkdir(path.join(root, 'brand'))
    await writeFile(path.join(root, 'brand', 'logo.png'), PNG_1X1)
    const src = await logoDataUrl('brand/logo.png')
    expect(src).toBe(`data:image/png;base64,${PNG_1X1.toString('base64')}`)
  })

  it('una extensión que no es de imagen soportada da null', async () => {
    await mkdir(path.join(root, 'brand'))
    await writeFile(path.join(root, 'brand', 'logo.svg'), '<svg/>')
    expect(await logoDataUrl('brand/logo.svg')).toBeNull()
  })
})
