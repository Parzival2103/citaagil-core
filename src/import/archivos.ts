import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { CsvError, parseCsv } from './csv'
import type { Mapa } from './mapa'
import {
  ARCHIVOS,
  ImportFatalError,
  type Archivo,
  type FilaCruda,
  type TablasCrudas,
} from './tipos'

export const CABECERAS: Record<
  Archivo,
  { obligatorias: readonly string[]; opcionales: readonly string[] }
> = {
  clientes: {
    obligatorias: ['clave', 'nombre'],
    opcionales: ['telefono', 'correo', 'origen', 'notas', 'creado'],
  },
  eventos: {
    obligatorias: ['clave', 'cliente', 'estado', 'fecha'],
    opcionales: [
      'salon',
      'vendedor',
      'inicio',
      'fin',
      'termina_dia_siguiente',
      'tipo',
      'asistentes',
      'notas',
      'total',
      'creado',
      'motivo_cancelacion',
      'cargo_cancelacion',
    ],
  },
  lineas: {
    obligatorias: ['evento', 'tipo', 'descripcion', 'precio_unitario'],
    opcionales: ['cantidad'],
  },
  abonos: {
    obligatorias: ['clave', 'evento', 'importe', 'fecha'],
    opcionales: ['metodo', 'referencia', 'nota', 'estado'],
  },
  gastos: {
    obligatorias: ['clave', 'importe', 'categoria', 'fecha', 'concepto'],
    opcionales: ['metodo', 'evento', 'salon', 'proveedor', 'nota', 'estado'],
  },
}

function decodificar(archivo: Archivo, bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    // Encontrar la primera línea ilegible para que el operador la corrija en su archivo.
    let inicio = 0
    let linea = 1
    for (let i = 0; i <= bytes.length; i += 1) {
      if (i === bytes.length || bytes[i] === 0x0a) {
        try {
          new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(inicio, i))
        } catch {
          throw new ImportFatalError(`${archivo}.csv: texto que no es UTF-8 en la línea ${linea}`)
        }
        inicio = i + 1
        linea += 1
      }
    }
    throw new ImportFatalError(`${archivo}.csv: texto que no es UTF-8`)
  }
}

export function leerTabla(archivo: Archivo, bytes: Uint8Array, mapa: Mapa): FilaCruda[] {
  let filas: string[][]
  try {
    filas = parseCsv(decodificar(archivo, bytes))
  } catch (e) {
    if (e instanceof CsvError) throw new ImportFatalError(`${archivo}.csv: ${e.message}`)
    throw e
  }
  const [cab = [], ...cuerpo] = filas
  const renombre = new Map(
    Object.entries(mapa.columnas[archivo] ?? {}).map(([canon, propio]) => [propio, canon]),
  )
  const conocidas = new Set([...CABECERAS[archivo].obligatorias, ...CABECERAS[archivo].opcionales])
  const nombres = cab.map((c) => renombre.get(c.trim()) ?? c.trim())
  for (const n of nombres) {
    if (!conocidas.has(n))
      throw new ImportFatalError(`${archivo}.csv: encabezado desconocido «${n}»`)
  }
  const vistas = new Set<string>()
  for (const n of nombres) {
    if (vistas.has(n)) throw new ImportFatalError(`${archivo}.csv: columna repetida «${n}»`)
    vistas.add(n)
  }
  for (const o of CABECERAS[archivo].obligatorias) {
    if (!nombres.includes(o)) throw new ImportFatalError(`${archivo}.csv: falta la columna «${o}»`)
  }
  return cuerpo
    .map((celdas, i) => ({ celdas, fila: i + 2 }))
    .filter(({ celdas }) => !(celdas.length === 1 && celdas[0]!.trim() === ''))
    .map(({ celdas, fila }) => {
      if (celdas.length > nombres.length)
        throw new ImportFatalError(
          `${archivo}.csv: la línea ${fila} tiene más celdas que encabezados`,
        )
      const valores: Record<string, string> = {}
      nombres.forEach((n, j) => {
        valores[n] = (celdas[j] ?? '').trim()
      })
      return { fila, valores }
    })
}

export async function leerCarpeta(dir: string, mapa: Mapa): Promise<TablasCrudas> {
  const tablas: TablasCrudas = {}
  for (const a of ARCHIVOS) {
    const ruta = path.join(dir, `${a}.csv`)
    const existe = await stat(ruta).then(
      () => true,
      () => false,
    )
    if (!existe) continue
    tablas[a] = leerTabla(a, new Uint8Array(await readFile(ruta)), mapa)
  }
  if (!tablas.eventos) throw new ImportFatalError('Falta eventos.csv')
  return tablas
}
