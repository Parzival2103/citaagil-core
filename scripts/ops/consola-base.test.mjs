import { test } from 'node:test'
import assert from 'node:assert/strict'
import { config } from './consola/config.mjs'
import { leerEnv, CLAVES } from './consola/envfile.mjs'
import { esc, hostPermitido, origenPermitido } from './consola/html.mjs'

test('config: loopback y puerto', () => {
  assert.equal(config({}).puerto, 3099)
  assert.equal(config({}).direccion, '127.0.0.1')
  assert.throws(() => config({ CONSOLA_DIRECCION: '0.0.0.0' }), /loopback/)
  assert.throws(() => config({ CONSOLA_DIRECCION: '2.24.197.198' }), /loopback/)
  assert.throws(() => config({ CONSOLA_DIRECCION: '::1' }), /loopback/)
  assert.equal(config({ CONSOLA_DIRECCION: 'localhost' }).direccion, 'localhost')
  assert.throws(() => config({ CONSOLA_PUERTO: '80' }), /CONSOLA_PUERTO/)
})

test('config: CONSOLA_CADA_MS entero de al menos 10 s', () => {
  assert.equal(config({}).cadaMs, 300_000)
  assert.equal(config({ CONSOLA_CADA_MS: '10000' }).cadaMs, 10_000)
  for (const v of ['abc', '', '9999', '0', '-5', '15000.5'])
    assert.throws(() => config({ CONSOLA_CADA_MS: v }), /CONSOLA_CADA_MS inválido/, v)
})

test('leerEnv: solo la lista cerrada, sin comillas', () => {
  const env = leerEnv(
    [
      'APP_URL="https://salonpedro.com"',
      'WEB_PORT=3101',
      'PLAN=max',
      'POSTGRES_PASSWORD=secreto',
      'BETTER_AUTH_SECRET=otro',
      '# comentario',
      'MAX_USERS = 20',
    ].join('\n'),
  )
  assert.deepEqual(env, {
    APP_URL: 'https://salonpedro.com',
    WEB_PORT: '3101',
    PLAN: 'max',
    MAX_USERS: '20',
  })
  assert.ok(!CLAVES.some((c) => /PASSWORD|SECRET|TOKEN|KEY/.test(c)))
})

test('esc', () => {
  assert.equal(esc('<a href="x">\'&'), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;')
  assert.equal(esc(null), '')
})

test('host y origen', () => {
  assert.ok(hostPermitido('localhost:3099', 3099))
  assert.ok(hostPermitido('127.0.0.1:3099', 3099))
  assert.ok(!hostPermitido('evil.com', 3099))
  assert.ok(!hostPermitido('localhost:3098', 3099))
  assert.ok(!hostPermitido(undefined, 3099))
  assert.ok(origenPermitido('http://localhost:3099', 3099))
  assert.ok(!origenPermitido('https://evil.com', 3099))
  assert.ok(!origenPermitido(undefined, 3099))
  assert.ok(!origenPermitido('null', 3099))
})

test('leerEnv: proveedor e instancia de WhatsApp sí; ningún *_TOKEN', () => {
  const env = leerEnv(
    [
      'WHATSAPP_PROVIDER=greenapi',
      'GREENAPI_API_URL=https://7103.api.greenapi.com',
      'GREENAPI_ID_INSTANCE=7103000001',
      'GREENAPI_API_TOKEN=tok-prueba-green',
      'LEBYTEK_INSTANCE_ID=inst-1',
      'LEBYTEK_API_TOKEN=tok-prueba-leby',
      'WHATSAPP_GROUP_ID=120363430624584328@g.us',
    ].join('\n'),
  )
  assert.deepEqual(env, {
    WHATSAPP_PROVIDER: 'greenapi',
    GREENAPI_API_URL: 'https://7103.api.greenapi.com',
    GREENAPI_ID_INSTANCE: '7103000001',
    LEBYTEK_INSTANCE_ID: 'inst-1',
    // El id del grupo de avisos no es un secreto.
    WHATSAPP_GROUP_ID: '120363430624584328@g.us',
  })
  assert.ok(!JSON.stringify(env).includes('tok-prueba'))
  assert.ok(!CLAVES.some((c) => c.endsWith('_TOKEN')))
})
