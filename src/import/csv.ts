export class CsvError extends Error {
  constructor(
    readonly linea: number,
    motivo: string,
  ) {
    super(`Línea ${linea}: ${motivo}`)
  }
}

/** RFC 4180: separador coma, comillas dobles, `""` dentro de comillas; BOM y CRLF aceptados. */
export function parseCsv(input: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  let afterQuote = false
  let line = 1
  let rowStart = 1
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i += 1
        } else {
          quoted = false
          afterQuote = true
        }
      } else {
        if (ch === '\n') line += 1
        cell += ch
      }
      continue
    }
    if (ch === '"') {
      if (cell !== '' || afterQuote) throw new CsvError(line, 'comilla en medio de un campo')
      quoted = true
    } else if (ch === ',') {
      row.push(cell)
      cell = ''
      afterQuote = false
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
      afterQuote = false
      line += 1
      rowStart = line
    } else {
      if (afterQuote) throw new CsvError(line, 'texto después de cerrar comillas')
      cell += ch
    }
  }
  if (quoted) throw new CsvError(rowStart, 'comillas sin cerrar')
  if (cell !== '' || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}
