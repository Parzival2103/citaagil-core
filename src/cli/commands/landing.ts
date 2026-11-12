import { parseArgs } from 'node:util'
import { systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { isAppError } from '@/lib/errors'

const USO = 'Uso: cli landing <load|unpublish|status>'
const USO_LOAD = 'Uso: cli landing load --dir <carpeta> (--dry-run|--apply) --operator <nombre>'

/** Devuelve el código de salida: 0, 3 con avisos, 1 con error. */
export async function landingCommand(
  argv: string[],
  out: (s: string) => void = console.log,
): Promise<number> {
  let sub: string | undefined
  let values: Record<string, string | boolean | undefined>
  try {
    const r = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        dir: { type: 'string' },
        'dry-run': { type: 'boolean', default: false },
        apply: { type: 'boolean', default: false },
        operator: { type: 'string' },
      },
    })
    sub = r.positionals[0]
    values = r.values
  } catch (e) {
    out(e instanceof Error ? e.message : String(e))
    return 1
  }
  const operador = (values.operator as string | undefined) ?? process.env.OPERATOR
  if (sub === 'status') {
    const { landingQueries } = await import('@/modules/landing/queries')
    out(JSON.stringify(await landingQueries.status()))
    return 0
  }
  if (sub !== 'load' && sub !== 'unpublish') {
    out(USO)
    return 1
  }
  if (!operador || operador === 'desconocido') {
    out('Falta --operator')
    return 1
  }
  const ctx = systemCtx('cli:landing', operador)
  try {
    if (sub === 'unpublish') {
      const { landingService } = await import('@/modules/landing/service')
      await landingService.unpublish(ctx)
      out('Página pública apagada')
      return 0
    }
    if (!values.dir || values['dry-run'] === values.apply) {
      out(USO_LOAD)
      return 1
    }
    const { landingLoad } = await import('@/usecases/landing-load')
    const r = await landingLoad(ctx, {
      dir: values.dir as string,
      modo: values.apply ? 'apply' : 'dry-run',
      filesDir: env.FILES_DIR,
    })
    out(JSON.stringify(r, null, 2))
    return r.avisos.length > 0 ? 3 : 0
  } catch (e) {
    if (isAppError(e)) {
      out(e.message)
      return 1
    }
    throw e
  }
}
