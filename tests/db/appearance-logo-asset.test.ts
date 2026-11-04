import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { appearanceService } from '@/modules/appearance/service'
import { sha256 } from '@/modules/documents/domain/hash'
import { owner, resetScheduling } from '../helpers/scheduling-seed'

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)
const png = (bytes: Uint8Array) => ({ type: 'image/png', size: bytes.length, bytes })
const assetOf = (sha: string) => path.join(env.FILES_DIR, 'documents', 'assets', `${sha}.png`)

describe('logo por contenido para los PDF (decisión 12)', () => {
  beforeEach(resetScheduling)

  // No dejar brand/logo.png: appearance-logo-failure asume que el disco empieza limpio.
  afterEach(async () => {
    await rm(path.join(env.FILES_DIR, 'brand', 'logo.png'), { force: true })
  })

  it('guardar un logo deja su copia por hash y el hash en Company; la copia vieja se queda', async () => {
    await appearanceService.save(owner, {}, png(PNG_1PX))
    const first = sha256(PNG_1PX)
    expect((await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).logoSha256).toBe(first)
    expect(await readFile(assetOf(first))).toEqual(PNG_1PX)

    const other = Buffer.concat([PNG_1PX, Buffer.from([0])])
    await appearanceService.save(owner, {}, png(other))
    expect((await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).logoSha256).toBe(
      sha256(other),
    )
    expect(await readFile(assetOf(first))).toEqual(PNG_1PX)
  })

  it('restablecer quita el hash', async () => {
    await appearanceService.save(owner, {}, png(PNG_1PX))
    await appearanceService.reset(owner)
    expect((await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).logoSha256).toBeNull()
  })

  it('el worker rellena el hash de un logo anterior a V4; solo el sistema puede', async () => {
    await mkdir(path.join(env.FILES_DIR, 'brand'), { recursive: true })
    await writeFile(path.join(env.FILES_DIR, 'brand', 'logo.png'), PNG_1PX)
    await prisma.company.update({
      where: { id: 1 },
      data: { logoPath: 'brand/logo.png', logoSha256: null },
    })
    await expect(appearanceService.ensureLogoAsset(owner)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    expect(await appearanceService.ensureLogoAsset(systemCtx('worker:startup'))).toBe(
      sha256(PNG_1PX),
    )
    expect((await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).logoSha256).toBe(
      sha256(PNG_1PX),
    )
    expect(await readFile(assetOf(sha256(PNG_1PX)))).toEqual(PNG_1PX)
  })
  it('una ruta de logo fuera de brand/logo.<ext> no se acepta ni se lee del disco', async () => {
    for (const logoPath of [
      '../../etc/passwd',
      'brand/../../secreto.png',
      '/etc/hosts',
      'brand/logo.svg',
    ]) {
      await expect(appearanceService.update(owner, { logoPath })).rejects.toMatchObject({
        code: 'VALIDATION',
      })
    }
    await appearanceService.update(owner, { logoPath: null })
    // Una fila escrita a mano con una ruta ajena: el worker no la lee ni copia nada.
    const outside = path.join(env.FILES_DIR, 'brand', 'otro.png')
    await mkdir(path.dirname(outside), { recursive: true })
    await writeFile(outside, PNG_1PX)
    await prisma.company.update({
      where: { id: 1 },
      data: { logoPath: 'brand/../brand/otro.png', logoSha256: null },
    })
    expect(await appearanceService.ensureLogoAsset(systemCtx('worker:startup'))).toBeNull()
    expect((await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).logoSha256).toBeNull()
  })
})
