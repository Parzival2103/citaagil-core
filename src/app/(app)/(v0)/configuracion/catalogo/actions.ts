'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import { catalogService } from '@/modules/catalog/service'
import { formError } from '../../../form-error'

const PATH = '/configuracion/catalogo'

function readItem(fd: FormData) {
  return {
    name: String(fd.get('name') ?? ''),
    price: String(fd.get('price') ?? ''),
  }
}

type Kind = 'package' | 'service'

function kindOf(fd: FormData): Kind {
  const kind = String(fd.get('kind') ?? '')
  if (kind !== 'package' && kind !== 'service') throw new Error('Tipo inválido')
  return kind
}

export async function createCatalogItemAction(
  _prev: Result<{ id: string }> | null,
  fd: FormData,
): Promise<Result<{ id: string }>> {
  try {
    const ctx = await requireCtx()
    const kind = kindOf(fd)
    const input = readItem(fd)
    const r =
      kind === 'package'
        ? await catalogService.createPackage(ctx, input)
        : await catalogService.createService(ctx, input)
    revalidatePath(PATH)
    return ok(r)
  } catch (e) {
    return formError(e)
  }
}

export async function updateCatalogItemAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    const kind = kindOf(fd)
    const id = String(fd.get('id') ?? '')
    const input = readItem(fd)
    if (kind === 'package') await catalogService.updatePackage(ctx, id, input)
    else await catalogService.updateService(ctx, id, input)
    revalidatePath(PATH)
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}

export async function archiveCatalogItemAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    const kind = kindOf(fd)
    const id = String(fd.get('id') ?? '')
    if (kind === 'package') await catalogService.archivePackage(ctx, id)
    else await catalogService.archiveService(ctx, id)
    revalidatePath(PATH)
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}

export async function setCatalogItemPublicAction(
  _prev: Result<{ isPublic: boolean }> | null,
  fd: FormData,
): Promise<Result<{ isPublic: boolean }>> {
  try {
    const ctx = await requireCtx()
    const kind = kindOf(fd)
    const id = String(fd.get('id') ?? '')
    const isPublic = fd.get('isPublic') === 'true'
    if (kind === 'package') await catalogService.setPackagePublic(ctx, id, isPublic)
    else await catalogService.setServicePublic(ctx, id, isPublic)
    revalidatePath(PATH)
    return ok({ isPublic })
  } catch (e) {
    return formError(e)
  }
}
