import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const aquí = dirname(fileURLToPath(import.meta.url))
const hash = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')

test('plantilla ops = fixture landing', () => {
  const a = join(aquí, 'consola/plantilla-landing-contenido.json')
  const b = join(aquí, '../../tests/fixtures/landing/contenido.json')
  assert.equal(hash(a), hash(b))
})
