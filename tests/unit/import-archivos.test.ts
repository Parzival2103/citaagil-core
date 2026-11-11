import { describe, expect, it } from 'vitest'
import { leerTabla } from '@/import/archivos'
import { leerMapa } from '@/import/mapa'
import { ImportFatalError } from '@/import/tipos'

const mapa = leerMapa({
  sistema: 't',
  usuarioPorDefecto: 'p@x.test',
  formatos: { fecha: 'AAAA-MM-DD', hora: 'HH:mm', decimal: '.' },
  columnas: { eventos: { fecha: 'fecha_evento' } },
  valores: { estadoEvento: { a: 'activo' } },
})
const enc = (s: string) => new TextEncoder().encode(s)

describe('leerTabla', () => {
  it('renombra encabezados según el mapa y recorta celdas', () => {
    const filas = leerTabla(
      'eventos',
      enc('clave,cliente,estado,fecha_evento\n E1 ,C1,a,2025-07-19\n'),
      mapa,
    )
    expect(filas).toEqual([
      { fila: 2, valores: { clave: 'E1', cliente: 'C1', estado: 'a', fecha: '2025-07-19' } },
    ])
  })
  it('un encabezado desconocido detiene todo', () => {
    expect(() =>
      leerTabla('eventos', enc('clave,cliente,estado,fecha_evento,color\n'), mapa),
    ).toThrow(/color/)
  })
  it('un obligatorio ausente detiene todo', () => {
    expect(() => leerTabla('eventos', enc('clave,cliente,estado\n'), mapa)).toThrow(
      ImportFatalError,
    )
  })
  it('UTF-8 inválido detiene todo con la línea', () => {
    const malo = new Uint8Array([...enc('clave,cliente,estado,fecha_evento\n'), 0xff, 0x0a])
    expect(() => leerTabla('eventos', malo, mapa)).toThrow(/línea 2/i)
  })
  it('una fila con más celdas que encabezados es fatal con su línea', () => {
    expect(() =>
      leerTabla('eventos', enc('clave,cliente,estado,fecha_evento\n1,2,3,4,5\n'), mapa),
    ).toThrow(/línea 2/i)
  })
  it('un encabezado repetido o que choca tras renombrar es fatal', () => {
    expect(() =>
      leerTabla('eventos', enc('clave,clave,cliente,estado,fecha_evento\n'), mapa),
    ).toThrow(/repetida «clave»/)
    expect(() =>
      leerTabla('eventos', enc('clave,cliente,estado,fecha,fecha_evento\n'), mapa),
    ).toThrow(/repetida «fecha»/)
  })
})
