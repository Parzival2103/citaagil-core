import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { ForbiddenError, ValidationError } from '@/lib/errors'
import { deriveBrand } from '@/lib/theme/contrast'
import { DEFAULT_PRIMARY } from '@/lib/theme/tokens'
import { audit } from '@/modules/audit/service'
import {
  ALL_MODULES_ON,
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

export const appearanceService = {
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
    await withTx(async (tx) => {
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
    })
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
    await withTx(async (tx) => {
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
    })
  },
}
