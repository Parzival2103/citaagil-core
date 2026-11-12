import { test } from 'node:test'
import assert from 'node:assert/strict'
import { boundaryDe, parseMultipart } from './consola/multipart.mjs'

function body(boundary, parts) {
  const chunks = []
  for (const p of parts) {
    chunks.push(`--${boundary}\r\n`)
    if (p.filename != null) {
      chunks.push(
        `Content-Disposition: form-data; name="${p.name}"; filename="${p.filename}"\r\n`,
        `Content-Type: application/octet-stream\r\n\r\n`,
      )
      chunks.push(p.data)
      chunks.push('\r\n')
    } else {
      chunks.push(`Content-Disposition: form-data; name="${p.name}"\r\n\r\n`, p.data, '\r\n')
    }
  }
  chunks.push(`--${boundary}--\r\n`)
  return Buffer.concat(chunks.map((c) => (Buffer.isBuffer(c) ? c : Buffer.from(c, 'utf8'))))
}

test('parseMultipart lee campos y archivos', () => {
  const b = '----testbound'
  const buf = body(b, [
    { name: 'token', data: 'abc' },
    { name: 'contenido', filename: 'contenido.json', data: Buffer.from('{"ok":1}') },
    { name: 'fotos', filename: 'a.jpg', data: Buffer.from('foto') },
  ])
  const r = parseMultipart(buf, b)
  assert.equal(r.fields.token, 'abc')
  assert.equal(r.files.length, 2)
  assert.equal(r.files[0].filename, 'contenido.json')
  assert.equal(r.files[0].data.toString(), '{"ok":1}')
  assert.equal(r.files[1].filename, 'a.jpg')
})

test('parseMultipart rechaza sin boundary o cuerpo enorme', () => {
  assert.throws(() => parseMultipart(Buffer.from('x'), ''))
  const b = 'x'
  const huge = Buffer.alloc(41 * 1024 * 1024)
  // No hace falta un multipart válido: el tope corta antes.
  assert.throws(() => parseMultipart(huge, b, { maxBytes: 40 * 1024 * 1024 }))
})

test('boundaryDe', () => {
  assert.equal(boundaryDe('multipart/form-data; boundary=abc'), 'abc')
  assert.equal(boundaryDe('multipart/form-data; boundary="a b"'), 'a b')
  assert.equal(boundaryDe('application/x-www-form-urlencoded'), null)
})
