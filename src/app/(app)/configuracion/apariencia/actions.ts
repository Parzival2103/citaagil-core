'use server'

import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { authorize } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { ValidationError } from '@/lib/errors'
import { ok, type Result } from '@/lib/result'
import { deriveBrand } from '@/lib/theme/contrast'
import { encodePreview, PREVIEW_COOKIE } from '@/lib/theme/preview'
import { assertLogo } from '@/modules/appearance/logo'
import { appearanceService } from '@/modules/appearance/service'
import { formError } from '../../form-error'

const HEX = /^#[0-9A-Fa-f]{6}$/

const PREVIEW_COOKIE_OPTIONS = {
  httpOnly: true,
  path: '/',
  sameSite: 'lax' as const,
  maxAge: 1800,
}

function readScheme(fd: FormData): 'LIGHT' | 'DARK' {
  const value = String(fd.get('menuScheme') ?? '')
  if (value !== 'LIGHT' && value !== 'DARK') {
    throw new ValidationError('Elige claro u oscuro.', 'menuScheme')
  }
  return value
}

function readFlag(fd: FormData, key: string): boolean {
  return fd.getAll(key).at(-1) === 'true'
}

function readModules(fd: FormData) {
  return {
    commissions: readFlag(fd, 'commissions'),
    expenses: readFlag(fd, 'expenses'),
    notifications: readFlag(fd, 'notifications'),
    documents: readFlag(fd, 'documents'),
  }
}

async function clearPreview(): Promise<void> {
  const jar = await cookies()
  jar.delete({ name: PREVIEW_COOKIE, path: '/', httpOnly: true, sameSite: 'lax' })
}

function refreshAppearance(): void {
  revalidatePath('/', 'layout')
  revalidatePath('/configuracion/apariencia')
}

export async function previewAppearanceAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    authorize(ctx, 'settings.manage')
    const menuScheme = readScheme(fd)
    const primaryColor = String(fd.get('primaryColor') ?? '')
    if (!HEX.test(primaryColor)) {
      throw new ValidationError('El color debe ser #RRGGBB', 'primaryColor')
    }
    deriveBrand(primaryColor, menuScheme)
    const jar = await cookies()
    jar.set(PREVIEW_COOKIE, encodePreview({ primaryColor, menuScheme }), PREVIEW_COOKIE_OPTIONS)
    refreshAppearance()
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}

export async function setModulesAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await appearanceService.setModules(ctx, readModules(fd))
    refreshAppearance()
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}

export async function saveAppearanceAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    authorize(ctx, 'settings.manage')
    const menuScheme = readScheme(fd)
    const logo = fd.get('logo')
    const upload =
      logo instanceof File && logo.size > 0
        ? {
            type: logo.type,
            size: logo.size,
            bytes: new Uint8Array(await logo.arrayBuffer()),
          }
        : undefined
    if (upload) assertLogo(upload)
    await appearanceService.save(
      ctx,
      {
        name: String(fd.get('name') ?? ''),
        primaryColor: String(fd.get('primaryColor') ?? ''),
        menuScheme,
      },
      readModules(fd),
      upload,
    )
    await clearPreview()
    refreshAppearance()
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}

export async function resetAppearanceAction(): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await appearanceService.reset(ctx)
    await clearPreview()
    refreshAppearance()
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}
