// Parseo mínimo de multipart/form-data (sin dependencias). Diseñado para la consola (§1).

/**
 * @param {Buffer} buf
 * @param {string} boundary
 * @param {{ maxBytes?: number }} [opts]
 * @returns {{ fields: Record<string, string>, files: { field: string, filename: string, data: Buffer }[] }}
 */
export function parseMultipart(buf, boundary, opts = {}) {
  const maxBytes = opts.maxBytes ?? 40 * 1024 * 1024
  if (!Buffer.isBuffer(buf)) throw new Error('cuerpo inválido')
  if (buf.length > maxBytes) throw new Error(`el formulario pasa de ${maxBytes} bytes`)
  const b = String(boundary ?? '').trim()
  if (!b || /[\r\n]/.test(b)) throw new Error('boundary inválido')

  const delim = Buffer.from(`--${b}`)
  const fields = Object.create(null)
  const files = []
  let pos = 0

  // Prefacio antes del primer delimitador.
  const first = indexOf(buf, delim, 0)
  if (first < 0) throw new Error('multipart sin partes')
  pos = first + delim.length
  if (buf[pos] === 45 && buf[pos + 1] === 45) return { fields, files } // -- al inicio
  if (buf[pos] === 13 && buf[pos + 1] === 10) pos += 2
  else if (buf[pos] === 10) pos += 1

  while (pos < buf.length) {
    const next = indexOf(buf, delim, pos)
    if (next < 0) throw new Error('multipart incompleto')
    let partEnd = next
    // Quitar CRLF previos al delimitador.
    if (partEnd >= 2 && buf[partEnd - 2] === 13 && buf[partEnd - 1] === 10) partEnd -= 2
    else if (partEnd >= 1 && buf[partEnd - 1] === 10) partEnd -= 1

    if (partEnd > pos) parseParte(buf.subarray(pos, partEnd), fields, files)

    pos = next + delim.length
    if (buf[pos] === 45 && buf[pos + 1] === 45) break // --
    if (buf[pos] === 13 && buf[pos + 1] === 10) pos += 2
    else if (buf[pos] === 10) pos += 1
  }

  return { fields, files }
}

function indexOf(buf, needle, from) {
  return buf.indexOf(needle, from)
}

function parseParte(part, fields, files) {
  const sep = indexOf(part, Buffer.from('\r\n\r\n'), 0)
  const sepN = sep < 0 ? indexOf(part, Buffer.from('\n\n'), 0) : -1
  let headEnd
  let bodyStart
  if (sep >= 0) {
    headEnd = sep
    bodyStart = sep + 4
  } else if (sepN >= 0) {
    headEnd = sepN
    bodyStart = sepN + 2
  } else {
    throw new Error('parte multipart sin cabeceras')
  }
  const head = part.subarray(0, headEnd).toString('utf8')
  const body = part.subarray(bodyStart)
  const disp = /content-disposition:\s*form-data\s*;\s*(.+)/i.exec(head)
  if (!disp) return
  const nameM = /name="([^"]*)"/.exec(disp[1])
  if (!nameM) return
  const name = nameM[1]
  const fileM = /filename="([^"]*)"/.exec(disp[1])
  if (fileM) {
    files.push({ field: name, filename: fileM[1], data: Buffer.from(body) })
  } else {
    if (!(name in fields)) fields[name] = body.toString('utf8')
  }
}

/** Extrae el boundary de un Content-Type. */
export function boundaryDe(contentType) {
  const m = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(String(contentType ?? ''))
  return m ? (m[1] ?? m[2]) : null
}
