'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import { pipelineStages } from '@/modules/customers/schemas'
import {
  customersService,
  type CreateCustomerResult,
  type UpdateCustomerResult,
} from '@/modules/customers/service'
import { formError } from '../form-error'

type PipelineStage = (typeof pipelineStages)[number]

export async function createCustomerAction(
  _prev: Result<CreateCustomerResult> | null,
  fd: FormData,
): Promise<Result<CreateCustomerResult>> {
  try {
    const ctx = await requireCtx()
    const result = await customersService.create(
      ctx,
      {
        name: String(fd.get('name') ?? ''),
        phone: String(fd.get('phone') ?? ''),
        email: String(fd.get('email') ?? '') || undefined,
        origin: String(fd.get('origin') ?? '') || undefined,
        notes: String(fd.get('notes') ?? '') || undefined,
      },
      { confirmDuplicate: fd.get('confirmDuplicate') === '1' },
    )
    if (result.kind === 'created') revalidatePath('/clientes')
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function updateCustomerAction(
  id: string,
  _prev: Result<UpdateCustomerResult> | null,
  fd: FormData,
): Promise<Result<UpdateCustomerResult>> {
  try {
    const ctx = await requireCtx()
    const result = await customersService.update(
      ctx,
      id,
      {
        name: String(fd.get('name') ?? ''),
        phone: String(fd.get('phone') ?? ''),
        email: String(fd.get('email') ?? '') || undefined,
        origin: String(fd.get('origin') ?? ''),
        notes: String(fd.get('notes') ?? ''),
        pipelineStage: String(fd.get('pipelineStage') ?? 'CONTACTADO') as PipelineStage,
      },
      { confirmDuplicate: fd.get('confirmDuplicate') === '1' },
    )
    if (result.kind === 'updated') revalidatePath(`/clientes/${id}`)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function archiveCustomerAction(id: string): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await customersService.archive(ctx, id)
    revalidatePath('/clientes')
  } catch (e) {
    return formError(e)
  }
  redirect('/clientes')
}
