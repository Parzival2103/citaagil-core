import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx, type Tx } from '@/lib/db'
import { env } from '@/lib/config'
import { ForbiddenError, ValidationError } from '@/lib/errors'
import { logger } from '@/lib/logger'
import { deriveBrand } from '@/lib/theme/contrast'
import { DEFAULT_PRIMARY } from '@/lib/theme/tokens'
import { audit } from '@/modules/audit/service'
import {
  assertLogo,
  discardStagedLogo,
  publishLogoAsset,
  publishStagedLogo,
  stageLogoBytes,
  type LogoExt,
  type StagedLogo,
} from './logo'
import {
  ALL_MODULES_ON,
  LOGO_PATH_PATTERN,
  appearanceUpdateSchema,
  parseEnabledModules,
  setModulesSchema,
  type EnabledModules,
  type ModuleKey,
} from './schemas'

export type { EnabledModules, ModuleKey }
export { MODULE_KEYS } from './schemas'

/** `exactOptionalPropertyTypes`: Prisma no acepta `campo?: T | undefined` explícito. */
function definedFields<T extends object>(input: T): { [K in keyof T]?: Exclude<T[K], undefined> } {
  const data: { [K in keyof T]?: Exclude<T[K], undefined> } = {}
  for (const key of Object.keys(input) as (keyof T)[]) {
    const value = input[key]
    if (value !== undefined) data[key] = value as Exclude<T[typeof key], undefined>
  }
  return data
}

function parseUpdate(raw: unknown) {
  const parsed = appearanceUpdateSchema.safeParse(raw)
  if (!parsed.success)
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Datos inválidos',
      String(parsed.error.issues[0]?.path[0] ?? ''),
    )
  return parsed.data
}

function parseModules(raw: unknown) {
  const parsed = setModulesSchema.safeParse(raw)
  if (!parsed.success)
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Datos inválidos',
      String(parsed.error.issues[0]?.path[0] ?? ''),
    )
  return parsed.data
}

export function assertModule(modules: EnabledModules, key: ModuleKey): void {
  if (!modules[key]) throw new ForbiddenError('Módulo apagado')
}

type AppearanceInput = {
  name?: string | undefined
  primaryColor?: string | undefined
  menuScheme?: 'LIGHT' | 'DARK' | undefined
  logoPath?: string | null | undefined
  logoSha256?: string | null | undefined
}

async function writeAppearance(tx: Tx, ctx: Ctx, input: AppearanceInput): Promise<void> {
  const before = await tx.company.findUniqueOrThrow({ where: { id: 1 } })
  const scheme = input.menuScheme ?? before.menuScheme
  const hex = input.primaryColor ?? before.primaryColor
  // El ajuste de oscuro solo pinta. Aquí se guarda el hex que mandó el propietario.
  deriveBrand(hex, scheme)
  const after = await tx.company.update({
    where: { id: 1 },
    data: definedFields({
      name: input.name,
      primaryColor: input.primaryColor,
      menuScheme: input.menuScheme,
      logoPath: input.logoPath,
      // Un logo nuevo sin hash (vía `update`) deja el hash vacío; el worker lo rellena al arrancar.
      logoSha256:
        input.logoSha256 !== undefined
          ? input.logoSha256
          : input.logoPath !== undefined
            ? null
            : undefined,
    }),
  })
  await audit.record(tx, {
    actorId: actorId(ctx),
    actorLabel: actorLabel(ctx),
    action: 'appearance.update',
    entity: 'Company',
    entityId: '1',
    before,
    after,
  })
}

async function writeModules(
  tx: Tx,
  ctx: Ctx,
  input: { [K in ModuleKey]?: boolean | undefined },
): Promise<void> {
  const before = await tx.settings.findUniqueOrThrow({ where: { id: 1 } })
  const next: EnabledModules = {
    ...parseEnabledModules(before.enabledModules),
    ...definedFields(input),
  }
  const after = await tx.settings.update({
    where: { id: 1 },
    data: { enabledModules: next },
  })
  await audit.record(tx, {
    actorId: actorId(ctx),
    actorLabel: actorLabel(ctx),
    action: 'modules.update',
    entity: 'Settings',
    entityId: '1',
    before,
    after,
  })
}

export const appearanceService = {
  /** Valida y autoriza una combinación color/esquema sin persistir nada. Para la vista previa. */
  async preview(
    ctx: Ctx,
    raw: { primaryColor: string; menuScheme: 'LIGHT' | 'DARK' },
  ): Promise<void> {
    authorize(ctx, 'settings.manage')
    deriveBrand(raw.primaryColor, raw.menuScheme)
  },

  async update(
    ctx: Ctx,
    raw: {
      name?: string
      primaryColor?: string
      menuScheme?: 'LIGHT' | 'DARK'
      logoPath?: string | null
    },
  ): Promise<void> {
    authorize(ctx, 'settings.manage')
    const input = parseUpdate(raw)
    await withTx((tx) => writeAppearance(tx, ctx, input))
  },

  /**
   * Marca y módulos en una sola transacción. El logo se publica (se mueve a su ruta final)
   * ANTES de confirmar esa transacción: así, si algo falla, la base nunca queda con un
   * `logoPath` apuntando a un archivo que nunca llegó a existir.
   */
  async save(
    ctx: Ctx,
    appearanceRaw: {
      name?: string
      primaryColor?: string
      menuScheme?: 'LIGHT' | 'DARK'
    },
    modulesRaw: Partial<EnabledModules>,
    logo?: { type: string; size: number; bytes: Uint8Array },
  ): Promise<void> {
    authorize(ctx, 'settings.manage')
    const appearance = parseUpdate(appearanceRaw)
    const modules = parseModules(modulesRaw)
    const ext: LogoExt | null = logo ? assertLogo(logo) : null
    const current = await prisma.company.findUniqueOrThrow({
      where: { id: 1 },
      select: { primaryColor: true, menuScheme: true },
    })
    deriveBrand(
      appearance.primaryColor ?? current.primaryColor,
      appearance.menuScheme ?? current.menuScheme,
    )
    let staged: StagedLogo | null = null
    let logoSha256: string | null = null
    try {
      if (logo && ext) staged = await stageLogoBytes(env.FILES_DIR, logo)
      if (staged) await publishStagedLogo(env.FILES_DIR, staged)
      if (logo && ext) logoSha256 = await publishLogoAsset(env.FILES_DIR, logo.bytes, ext)
      await withTx(async (tx) => {
        await writeAppearance(
          tx,
          ctx,
          ext ? { ...appearance, logoPath: `brand/logo.${ext}`, logoSha256 } : appearance,
        )
        await writeModules(tx, ctx, modules)
      })
    } catch (error) {
      if (staged) await discardStagedLogo(env.FILES_DIR, staged)
      throw error
    }
  },

  async reset(ctx: Ctx): Promise<void> {
    authorize(ctx, 'settings.manage')
    await withTx(async (tx) => {
      const beforeCompany = await tx.company.findUniqueOrThrow({ where: { id: 1 } })
      const afterCompany = await tx.company.update({
        where: { id: 1 },
        data: {
          primaryColor: DEFAULT_PRIMARY,
          menuScheme: 'LIGHT',
          logoPath: null,
          logoSha256: null,
        },
      })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'appearance.reset',
        entity: 'Company',
        entityId: '1',
        before: beforeCompany,
        after: afterCompany,
      })

      const beforeSettings = await tx.settings.findUniqueOrThrow({ where: { id: 1 } })
      const afterSettings = await tx.settings.update({
        where: { id: 1 },
        data: { enabledModules: ALL_MODULES_ON },
      })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'appearance.reset',
        entity: 'Settings',
        entityId: '1',
        before: beforeSettings,
        after: afterSettings,
      })
    })
  },

  async setModules(ctx: Ctx, raw: Partial<EnabledModules>): Promise<void> {
    authorize(ctx, 'settings.manage')
    const input = parseModules(raw)
    await withTx((tx) => writeModules(tx, ctx, input))
  },

  /**
   * Decisión 12 de V4: un logo guardado antes de V4 no tiene hash. El worker lo calcula al arrancar.
   * Sin auditoría: no cambia la marca, solo completa un dato técnico derivado del archivo.
   */
  async ensureLogoAsset(ctx: Ctx): Promise<string | null> {
    authorize(ctx, 'system.renderDocument')
    const company = await prisma.company.findUniqueOrThrow({
      where: { id: 1 },
      select: { logoPath: true, logoSha256: true },
    })
    if (!company.logoPath || company.logoSha256) return company.logoSha256
    // Defensa en profundidad: aunque el esquema ya lo exige, no se lee del disco nada fuera de
    // `brand/logo.<ext>` (una fila escrita a mano no puede apuntar a otro archivo).
    if (!LOGO_PATH_PATTERN.test(company.logoPath)) {
      logger.warn({ logoPath: company.logoPath }, 'ruta de logo inválida: los PDF saldrán sin logo')
      return null
    }
    const ext = company.logoPath.slice(company.logoPath.lastIndexOf('.') + 1)
    if (ext !== 'png' && ext !== 'jpg' && ext !== 'webp') return null
    let bytes: Buffer
    try {
      bytes = await readFile(path.join(env.FILES_DIR, company.logoPath))
    } catch (err) {
      logger.warn({ err, logoPath: company.logoPath }, 'logo sin archivo: los PDF saldrán sin logo')
      return null
    }
    const sha = await publishLogoAsset(env.FILES_DIR, bytes, ext)
    await prisma.company.updateMany({
      where: { id: 1, logoPath: company.logoPath, logoSha256: null },
      data: { logoSha256: sha },
    })
    return sha
  },
}
