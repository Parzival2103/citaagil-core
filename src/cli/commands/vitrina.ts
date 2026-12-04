import { parseArgs } from 'node:util'
import { env } from '@/lib/config'
import { isAppError } from '@/lib/errors'
import { publicarVitrina } from '@/modules/landing/vitrina'

const USO =
  'Uso: cli vitrina publish --dir <carpeta> --host <dominio> --empresa <nombre> --capacidad <n> --zona <zona> (--dry-run|--apply) --operator <nombre>'

/** Devuelve el código de salida: 0, 3 con avisos, 1 con error. */
export async function vitrinaCommand(
  argv: string[],
  out: (s: string) => void = console.log,
): Promise<number> {
  let values: Record<string, string | boolean | undefined>
  try {
    const r = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        dir: { type: 'string' },
        host: { type: 'string' },
        empresa: { type: 'string' },
        capacidad: { type: 'string' },
        zona: { type: 'string' },
        'dry-run': { type: 'boolean', default: false },
        apply: { type: 'boolean', default: false },
        operator: { type: 'string' },
      },
    })
    if (r.positionals[0] !== 'publish') {
      out(USO)
      return 1
    }
    values = r.values
  } catch (e) {
    out(e instanceof Error ? e.message : String(e))
    return 1
  }
  const operador = (values.operator as string | undefined) ?? process.env.OPERATOR
  if (!operador || operador === 'desconocido') {
    out('Falta --operator')
    return 1
  }
  const dir = values.dir
  const host = values.host
  const empresa = values.empresa
  const zona = values.zona
  const capacidadRaw = values.capacidad
  if (
    typeof dir !== 'string' ||
    typeof host !== 'string' ||
    typeof empresa !== 'string' ||
    typeof zona !== 'string' ||
    typeof capacidadRaw !== 'string' ||
    values['dry-run'] === values.apply
  ) {
    out(USO)
    return 1
  }
  const capacidad = Number(capacidadRaw)
  if (!Number.isInteger(capacidad)) {
    out('la capacidad debe ser un entero')
    return 1
  }
  try {
    const r = await publicarVitrina({
      dir,
      host,
      empresa,
      capacidad,
      zona,
      filesDir: env.FILES_DIR,
      modo: values.apply ? 'apply' : 'dry-run',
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
