import { describe, expect, it } from 'vitest'
import { CsvError, parseCsv } from '@/import/csv'

describe('parseCsv', () => {
  it('lee comas, comillas dobladas y saltos de línea dentro de campos', () => {
    const t = 'a,b,c\n1,"dos, tres","con ""comillas"""\n2,"línea\notra",x\n'
    expect(parseCsv(t)).toEqual([
      ['a', 'b', 'c'],
      ['1', 'dos, tres', 'con "comillas"'],
      ['2', 'línea\notra', 'x'],
    ])
  })
  it('quita el BOM y acepta CRLF; ignora la última línea vacía', () => {
    expect(parseCsv('﻿a,b\r\n1,2\r\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })
  it('una comilla sin cerrar es un error con número de línea', () => {
    expect(() => parseCsv('a,b\n1,"abierta\n')).toThrow(CsvError)
    try {
      parseCsv('a,b\n1,"abierta\n')
    } catch (e) {
      expect((e as CsvError).linea).toBe(2)
    }
  })
  it('basura después de una comilla de cierre es un error', () => {
    expect(() => parseCsv('a\n"x"y\n')).toThrow(CsvError)
  })
})
