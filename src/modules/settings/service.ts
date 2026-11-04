import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { AppError, ValidationError } from '@/lib/errors'
import { MAX_ABS_CENTS } from '@/lib/money'
import { audit } from '@/modules/audit/service'
import { companySchema, settingsSchema, type CompanyInput, type SettingsInput } from './schemas'

/** `exactOptionalPropertyTypes`: Prisma no acepta `campo?: T | undefined` explícito. */
function definedFields<T extends object>(input: T): { [K in keyof T]?: Exclude<T[K], undefined> } {
  const data: { [K in keyof T]?: Exclude<T[K], undefined> } = {}
  for (const key of Object.keys(input) as (keyof T)[]) {
    const value = input[key]
    if (value !== undefined) data[key] = value as Exclude<T[typeof key], undefined>
  }
  return data
}

type ConfirmOptions = { confirmOnboarding?: boolean }

export const settingsService = {
  async ensureDefaults(): Promise<void> {
    await prisma.company.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1, name: 'Mi empresa' },
    })
    await prisma.settings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } })
  },

  async updateCompany(ctx: Ctx, raw: CompanyInput, opts: ConfirmOptions = {}): Promise<void> {
    authorize(ctx, 'settings.manage')
    const parsed = companySchema.safeParse(raw)
    if (!parsed.success)
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? 'Datos inválidos',
        String(parsed.error.issues[0]?.path[0] ?? ''),
      )
    const input = parsed.data
    await withTx(async (tx) => {
      const before = await tx.company.findUniqueOrThrow({ where: { id: 1 } })
      if (input.timeZone && input.timeZone !== before.timeZone && before.timeZoneLockedAt) {
        throw new AppError(
          'TIMEZONE_LOCKED',
          'La zona horaria quedó fija al crear la primera reserva',
          409,
          'timeZone',
        )
      }
      const mark =
        opts.confirmOnboarding && !before.onboardingConfirmedAt
          ? { onboardingConfirmedAt: new Date() }
          : {}
      const after = await tx.company.update({
        where: { id: 1 },
        data: { ...definedFields(input), ...mark },
      })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'company.update',
        entity: 'Company',
        entityId: '1',
        before,
        after,
      })
    })
  },

  async updateSettings(ctx: Ctx, raw: SettingsInput, opts: ConfirmOptions = {}): Promise<void> {
    authorize(ctx, 'settings.manage')
    const parsed = settingsSchema.safeParse(raw)
    if (!parsed.success)
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? 'Datos inválidos',
        String(parsed.error.issues[0]?.path[0] ?? ''),
      )
    await withTx(async (tx) => {
      const before = await tx.settings.findUniqueOrThrow({ where: { id: 1 } })
      const depositRuleType = parsed.data.depositRuleType ?? before.depositRuleType
      const depositRuleValue = parsed.data.depositRuleValue ?? before.depositRuleValue
      if (depositRuleType === 'PERCENT' && depositRuleValue > 10_000n) {
        throw new ValidationError('El porcentaje no puede exceder 100 %', 'depositRuleValue')
      }
      if (depositRuleType === 'FIXED' && depositRuleValue > MAX_ABS_CENTS) {
        throw new ValidationError('Importe fuera de límite', 'depositRuleValue')
      }
      const mark =
        opts.confirmOnboarding && !before.policiesConfirmedAt
          ? { policiesConfirmedAt: new Date() }
          : {}
      const after = await tx.settings.update({
        where: { id: 1 },
        data: { ...definedFields(parsed.data), ...mark },
      })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'settings.update',
        entity: 'Settings',
        entityId: '1',
        before,
        after,
      })
    })
  },
}
