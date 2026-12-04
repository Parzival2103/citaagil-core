import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const aquí = dirname(fileURLToPath(import.meta.url))

test('plantilla de la consola trae vitrina y los campos de ejemplo', () => {
  const raw = readFileSync(join(aquí, 'consola/plantilla-landing-contenido.json'), 'utf8')
  const j = JSON.parse(raw)
  assert.equal(j.version, 1)
  assert.equal(j.vitrina, true)
  assert.equal(j.whatsapp, '5500000000')
  assert.ok(j.titulo.length >= 3)
  assert.ok(j.carrusel.length >= 1)
  assert.ok(j.salones.length >= 1)
  assert.equal(j.cotizacion.paquetes[0].nombre, 'Renta por persona')
  assert.equal(j.cotizacion.paquetes[0].precio, '250')
  assert.ok(j.cotizacion.servicios.length >= 1)
  assert.equal(j.paquetes.items[0].titulo, 'Renta por persona')
})
