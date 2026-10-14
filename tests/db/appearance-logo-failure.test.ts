import { access } from 'node:fs/promises'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { settingsService } from '@/modules/settings/service'
import { truncateAll } from '../helpers/db'

/**
 * Riesgo (hallazgo 2): `appearanceService.save()` confirmaba la transacción de Prisma
 * (con `logoPath` apuntando a la ruta final) ANTES de que `publishStagedLogo` moviera el
 * archivo ahí. Si el rename fallaba después del commit, la fila quedaba con un `logoPath`
 * que nunca se publicó. Ahora `publishStagedLogo` se intenta antes de confirmar: si falla,
 * la transacción nunca corre y la fila queda exactamente como estaba.
 */
vi.mock('@/modules/appearance/logo', async () => {
  const actual = await vi.importActual<typeof import('@/modules/appearance/logo')>(
    '@/modules/appearance/logo',
  )
  return {
    ...actual,
    publishStagedLogo: vi.fn(async () => {
      throw new Error('fallo simulado al publicar el logo')
    }),
  }
})

const { appearanceService } = await import('@/modules/appearance/service')

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }

describe('appearance.save cuando publishStagedLogo falla', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })

  it('no deja logoPath apuntando a un archivo que nunca se publicó', async () => {
    const publishedLogo = path.join(env.FILES_DIR, 'brand', 'logo.png')

    await expect(
      appearanceService.save(
        owner,
        { name: 'Norte', primaryColor: '#0B5FFF', menuScheme: 'DARK' },
        { documents: false },
        { type: 'image/png', size: 4, bytes: Buffer.from('logo') },
      ),
    ).rejects.toThrow('fallo simulado al publicar el logo')

    const row = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
    // La transacción nunca corrió: ni el logo ni el resto de la apariencia cambiaron.
    expect(row.logoPath).toBeNull()
    expect(row.name).toBe('Mi empresa')
    expect(row.primaryColor).toBe('#1F4D3A')
    // El archivo jamás se publicó.
    await expect(access(publishedLogo)).rejects.toThrow()
  })
})
