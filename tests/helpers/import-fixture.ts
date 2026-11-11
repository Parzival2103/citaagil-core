import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { addLocalDays } from '@/lib/time'

const csv = (filas: string[][]) =>
  filas
    .map((f) => f.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(','))
    .join('\n') + '\n'

export const MAPA_PRUEBA = {
  sistema: 'prueba',
  usuarioPorDefecto: 'owner@x.test',
  formatos: { fecha: 'AAAA-MM-DD', hora: 'HH:mm', decimal: '.' },
  valores: {
    estadoEvento: { '5': 'completado', '3': 'activo', '2': 'cotizado', '9': 'cancelado' },
    estadoAbono: { '11': 'aceptado', '1': 'por_revisar', '12': 'rechazado' },
    estadoGasto: { '1': 'vigente', '9': 'anulado' },
    metodo: { efectivo: 'CASH', transferencia: 'TRANSFER', '*': 'OTHER' },
    categoria: { Nomina: 'STAFF', CFE: 'UTILITIES', '*': 'OTHER' },
  },
  vendedores: { '7': 'seller@x.test' },
  salones: { '*': 'Salón Jardín' },
}

/**
 * Juego ficticio (nombres inventados, teléfonos 664000xxxx). Cubre:
 * E-PASADO activo pasado con 2 abonos → COMPLETED · E-CONF futuro con anticipo → CONFIRMED ·
 * E-HOLD futuro sin abono → HOLD · E-CANC cancelado con abono · E-CHOQUE mismo día que E-CONF (creado después) →
 * rechazado · E-COT cotizado con gasto → QUOTED, gasto sin evento · C-SIN sin teléfono · C-DUP mismo teléfono que C-ANA ·
 * A-HUERF abono de un evento inexistente · A-REV por revisar · A-RECH rechazado (omitido) · G-OP gasto general · G-ANU anulado.
 */
export async function fixtureImport(hoy: string): Promise<string> {
  const d = (n: number) => addLocalDays(hoy, n)
  const dir = await mkdtemp(path.join(tmpdir(), 'import-'))
  await writeFile(
    path.join(dir, 'clientes.csv'),
    csv([
      ['clave', 'nombre', 'telefono', 'correo', 'creado'],
      ['C-ANA', 'Ana Prueba', '52 664 000 0001', 'ana@ejemplo.test', d(-200)],
      ['C-DUP', 'Ana P.', '6640000001', '', d(-150)],
      ['C-BETO', 'Beto Prueba', '6640000002', '', d(-100)],
      ['C-SIN', 'Ceci Prueba', '', '', d(-90)],
    ]),
  )
  await writeFile(
    path.join(dir, 'eventos.csv'),
    csv([
      ['clave', 'cliente', 'vendedor', 'estado', 'fecha', 'total', 'creado', 'tipo'],
      ['E-PASADO', 'C-ANA', '7', '3', d(-30), '10000', d(-120), 'Boda'],
      ['E-CONF', 'C-DUP', '7', '3', d(20), '10000', d(-60), 'XV años'],
      ['E-HOLD', 'C-BETO', '', '3', d(25), '8000', d(-50), ''],
      ['E-CANC', 'C-SIN', 'Juan', '9', d(10), '5000', d(-40), ''],
      ['E-CHOQUE', 'C-BETO', '', '3', d(20), '9000', d(-10), ''],
      ['E-COT', 'C-BETO', '', '2', d(40), '7000', d(-5), ''],
    ]),
  )
  await writeFile(
    path.join(dir, 'abonos.csv'),
    csv([
      ['clave', 'evento', 'importe', 'metodo', 'fecha', 'estado'],
      ['A-P1', 'E-PASADO', '4000', 'efectivo', d(-100), '11'],
      ['A-P2', 'E-PASADO', '6000', 'transferencia', d(-31), '11'],
      ['A-CONF', 'E-CONF', '3000', 'efectivo', d(-20), '11'],
      ['A-CANC', 'E-CANC', '1000', 'efectivo', d(-30), '11'],
      ['A-REV', 'E-HOLD', '500', 'transferencia', d(-1), '1'],
      ['A-RECH', 'E-CONF', '999', 'efectivo', d(-2), '12'],
      ['A-HUERF', 'E-NOEXISTE', '100', 'efectivo', d(-2), '11'],
    ]),
  )
  await writeFile(
    path.join(dir, 'gastos.csv'),
    csv([
      ['clave', 'importe', 'categoria', 'fecha', 'concepto', 'evento', 'estado'],
      ['G-EV', '1200', 'Nomina', d(-30), 'Meseros', 'E-PASADO', '1'],
      ['G-COT', '300', 'Otro', d(-3), 'Muestra', 'E-COT', '1'],
      ['G-OP', '850', 'CFE', d(-15), 'Luz', '', '1'],
      ['G-ANU', '400', 'CFE', d(-15), 'Luz duplicada', '', '9'],
    ]),
  )
  await writeFile(path.join(dir, 'mapa.json'), JSON.stringify(MAPA_PRUEBA))
  return dir
}
