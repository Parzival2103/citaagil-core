import type { Ctx } from '@/lib/authz'
import { appearanceService } from '@/modules/appearance/service'
import { settingsService } from '@/modules/settings/service'

/**
 * Paso Empresa del asistente. La apariencia y el archivo del logo tienen su propia
 * transacción; la zona y la marca van juntas en la de `updateCompany`. Si la zona falla,
 * la apariencia ya guardada no estorba: el dueño reintenta con la zona corregida.
 */
export async function confirmCompanyStep(
  ctx: Ctx,
  input: {
    name: string
    primaryColor: string
    menuScheme: 'LIGHT' | 'DARK'
    timeZone: string
  },
  logo?: { type: string; size: number; bytes: Uint8Array },
): Promise<void> {
  const { timeZone, ...appearance } = input
  await appearanceService.save(ctx, appearance, logo)
  await settingsService.updateCompany(ctx, { timeZone }, { confirmOnboarding: true })
}
