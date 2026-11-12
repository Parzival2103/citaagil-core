import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { leerCarpeta } from '@/import/archivos'
import { normalizar } from '@/import/filas'
import { leerMapa } from '@/import/mapa'
import { armarReporte, codigoSalida, resumenTexto, type Reporte } from '@/import/reporte'
import { ImportFatalError, ImportGuardError } from '@/import/tipos'
import { systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'

const USO =
  'Uso: cli import <check|run> --dir <carpeta> [--mapa <ruta>] [--dry-run|--apply] [--operator <nombre>] [--json]'

/** Devuelve el código de salida (0, 1 o 3). `check` no carga Prisma ni abre la base. */
export async function importCommand(
  argv: string[],
  out: (s: string) => void = console.log,
): Promise<number> {
  let values: Record<string, string | boolean | undefined>
  let sub: string | undefined
  try {
    const r = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        dir: { type: 'string' },
        mapa: { type: 'string' },
        operator: { type: 'string' },
        'dry-run': { type: 'boolean', default: false },
        apply: { type: 'boolean', default: false },
        json: { type: 'boolean', default: false },
      },
    })
    values = r.values
    sub = r.positionals[0]
  } catch (e) {
    out(e instanceof Error ? e.message : String(e))
    return 1
  }
  const dir = values.dir as string | undefined
  if (!dir || (sub !== 'check' && sub !== 'run')) {
    out(USO)
    return 1
  }
  const emitir = (r: Reporte) => {
    out(values.json ? JSON.stringify(r) : resumenTexto(r))
    return codigoSalida(r)
  }
  try {
    const mapa = leerMapa(
      JSON.parse(
        await readFile((values.mapa as string | undefined) ?? path.join(dir, 'mapa.json'), 'utf8'),
      ),
    )
    const tablas = await leerCarpeta(dir, mapa)
    if (sub === 'check') {
      const inicio = new Date()
      const { incidencias } = normalizar(tablas, mapa, new Set())
      const r = armarReporte({
        runId: randomUUID(),
        sistema: mapa.sistema,
        modo: 'check',
        inicio,
        fin: new Date(),
        version: env.APP_VERSION,
        leidas: {
          clientes: tablas.clientes?.length ?? 0,
          eventos: tablas.eventos?.length ?? 0,
          abonos: tablas.abonos?.length ?? 0,
          gastos: tablas.gastos?.length ?? 0,
        },
        plan: null,
        incidencias,
        ya: { clientes: 0, eventos: 0, abonos: 0, gastos: 0 },
        rechazadosImporte: { abonos: 0n, gastos: 0n },
      })
      return emitir(r)
    }
    const operador = (values.operator as string | undefined) ?? process.env.OPERATOR
    if (!operador || operador === 'desconocido') {
      out('Falta --operator')
      return 1
    }
    if (values['dry-run'] === values.apply) {
      out('Usa exactamente uno: --dry-run o --apply')
      return 1
    }
    // Import dinámico: `check` no carga Prisma ni abre la base.
    const { importRun } = await import('@/usecases/import-run')
    const r = await importRun(systemCtx('cli:import', operador), {
      tablas,
      mapa,
      modo: values.apply ? 'apply' : 'dry-run',
    })
    return emitir(r)
  } catch (e) {
    if (
      e instanceof ImportFatalError ||
      e instanceof ImportGuardError ||
      e instanceof SyntaxError
    ) {
      out(e.message)
      return 1
    }
    throw e
  }
}
