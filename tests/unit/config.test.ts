import { describe, expect, it } from 'vitest'
import { parseEnv } from '@/lib/config'

const base = {
  DATABASE_URL: 'postgresql://u:p@h/db',
  BETTER_AUTH_SECRET: 'x'.repeat(32),
  BETTER_AUTH_URL: 'http://localhost:3000',
  APP_URL: 'http://localhost:3000',
  APP_MODE: 'dev',
  FILES_DIR: './files',
  WHATSAPP_PROVIDER: 'fake',
  PLAN: 'max',
  MAX_VENUES: '5',
  MAX_USERS: '20',
}
describe('parseEnv', () => {
  it('acepta configuración mínima con defaults', () => {
    const e = parseEnv(base)
    expect(e.LOG_LEVEL).toBe('info')
    expect(e.APP_VERSION).toBe('dev')
  })
  it('falla rápido si falta una variable', () => {
    expect(() => parseEnv({ ...base, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/)
  })
  it('lebytek exige sus credenciales', () => {
    expect(() => parseEnv({ ...base, WHATSAPP_PROVIDER: 'lebytek' })).toThrow(/LEBYTEK/)
  })
  it('greenapi exige sus tres variables', () => {
    expect(() => parseEnv({ ...base, WHATSAPP_PROVIDER: 'greenapi' })).toThrow(
      'Configuración inválida: WHATSAPP_PROVIDER=greenapi requiere GREENAPI_API_URL, GREENAPI_ID_INSTANCE y GREENAPI_API_TOKEN',
    )
  })
  it('greenapi arranca con las tres variables', () => {
    const e = parseEnv({
      ...base,
      WHATSAPP_PROVIDER: 'greenapi',
      GREENAPI_API_URL: 'https://api.green-api.com',
      GREENAPI_ID_INSTANCE: '1101000001',
      GREENAPI_API_TOKEN: 'tok-prueba',
    })
    expect(e.WHATSAPP_PROVIDER).toBe('greenapi')
  })
  it('greenapi rechaza un id de instancia no numérico', () => {
    expect(() =>
      parseEnv({
        ...base,
        WHATSAPP_PROVIDER: 'greenapi',
        GREENAPI_API_URL: 'https://api.green-api.com',
        GREENAPI_ID_INSTANCE: 'abc',
        GREENAPI_API_TOKEN: 'tok-prueba',
      }),
    ).toThrow(/GREENAPI_ID_INSTANCE/)
  })
  it('rehearsal fuerza fake aunque se pida greenapi', () => {
    const e = parseEnv({ ...base, APP_MODE: 'rehearsal', WHATSAPP_PROVIDER: 'greenapi' })
    expect(e.WHATSAPP_PROVIDER).toBe('fake')
  })
  it('rehearsal fuerza proveedor fake y apaga SMTP', () => {
    const e = parseEnv({
      ...base,
      APP_MODE: 'rehearsal',
      WHATSAPP_PROVIDER: 'lebytek',
      LEBYTEK_API_URL: 'https://x',
      LEBYTEK_API_TOKEN: 't',
      LEBYTEK_INSTANCE_ID: 'i',
      SMTP_URL: 'smtp://x',
    })
    expect(e.WHATSAPP_PROVIDER).toBe('fake')
    expect(e.SMTP_URL).toBeUndefined()
  })
  it('rehearsal valida plan y topes antes de forzar fake', () => {
    expect(() =>
      parseEnv({
        ...base,
        APP_MODE: 'rehearsal',
        PLAN: 'plus',
        MAX_VENUES: '3',
        MAX_USERS: '10',
      }),
    ).toThrow(/no cuadra/)
    expect(() => parseEnv({ ...base, APP_MODE: 'rehearsal', PLAN: undefined })).toThrow(/PLAN/)
    const e = parseEnv({
      ...base,
      APP_MODE: 'rehearsal',
      WHATSAPP_PROVIDER: 'lebytek',
      LEBYTEK_API_URL: 'https://x',
      LEBYTEK_API_TOKEN: 't',
      LEBYTEK_INSTANCE_ID: 'i',
      SMTP_URL: 'smtp://x',
    })
    expect(e.WHATSAPP_PROVIDER).toBe('fake')
    expect(e.SMTP_URL).toBeUndefined()
  })
  it('WHATSAPP_GROUP_ID es opcional', () => {
    expect(parseEnv(base).WHATSAPP_GROUP_ID).toBeUndefined()
  })
  it('WHATSAPP_GROUP_ID válido pasa con greenapi', () => {
    const e = parseEnv({
      ...base,
      WHATSAPP_PROVIDER: 'greenapi',
      GREENAPI_API_URL: 'https://api.green-api.com',
      GREENAPI_ID_INSTANCE: '1101000001',
      GREENAPI_API_TOKEN: 'tok-prueba',
      WHATSAPP_GROUP_ID: '120363430624584328@g.us',
    })
    expect(e.WHATSAPP_GROUP_ID).toBe('120363430624584328@g.us')
  })
  it('WHATSAPP_GROUP_ID inválido se rechaza', () => {
    expect(() => parseEnv({ ...base, WHATSAPP_GROUP_ID: '5216641234567@c.us' })).toThrow(
      'WHATSAPP_GROUP_ID debe terminar en @g.us',
    )
  })
  it('WHATSAPP_GROUP_ID no se permite con lebytek', () => {
    expect(() =>
      parseEnv({
        ...base,
        WHATSAPP_PROVIDER: 'lebytek',
        LEBYTEK_API_URL: 'https://x',
        LEBYTEK_API_TOKEN: 't',
        LEBYTEK_INSTANCE_ID: 'i',
        WHATSAPP_GROUP_ID: '120363430624584328@g.us',
      }),
    ).toThrow(
      'Configuración inválida: WHATSAPP_GROUP_ID solo funciona con WHATSAPP_PROVIDER=greenapi o fake',
    )
  })
  it('WHATSAPP_GROUP_ID pasa con fake', () => {
    expect(parseEnv({ ...base, WHATSAPP_GROUP_ID: '120363430624584328@g.us' })).toMatchObject({
      WHATSAPP_GROUP_ID: '120363430624584328@g.us',
    })
  })
  it('secreto corto se rechaza', () => {
    expect(() => parseEnv({ ...base, BETTER_AUTH_SECRET: 'corto' })).toThrow(/BETTER_AUTH_SECRET/)
  })
  it('acepta Starter, Plus, Max y dos pasos', () => {
    expect(parseEnv({ ...base, PLAN: 'starter', MAX_VENUES: '1', MAX_USERS: '3' })).toMatchObject({
      PLAN: 'starter',
      MAX_VENUES: 1,
      MAX_USERS: 3,
    })
    expect(parseEnv({ ...base, PLAN: 'plus', MAX_VENUES: '3', MAX_USERS: '8' })).toMatchObject({
      PLAN: 'plus',
      MAX_VENUES: 3,
      MAX_USERS: 8,
    })
    expect(parseEnv(base)).toMatchObject({ PLAN: 'max', MAX_VENUES: 5, MAX_USERS: 20 })
    expect(parseEnv({ ...base, MAX_VENUES: '6', MAX_USERS: '26' })).toMatchObject({
      MAX_VENUES: 6,
      MAX_USERS: 26,
    })
    expect(parseEnv({ ...base, MAX_VENUES: '7', MAX_USERS: '32' })).toMatchObject({
      MAX_VENUES: 7,
      MAX_USERS: 32,
    })
  })
  it('rechaza un plan o unos topes que no cuadran', () => {
    expect(() => parseEnv({ ...base, PLAN: undefined })).toThrow(/PLAN/)
    expect(() => parseEnv({ ...base, PLAN: 'plus', MAX_VENUES: '3', MAX_USERS: '10' })).toThrow(
      /no cuadra/,
    )
    expect(() => parseEnv({ ...base, MAX_VENUES: '4', MAX_USERS: '20' })).toThrow(/no cuadra/)
    expect(() => parseEnv({ ...base, MAX_VENUES: '6', MAX_USERS: '20' })).toThrow(/no cuadra/)
    expect(() => parseEnv({ ...base, MAX_VENUES: '7', MAX_USERS: '40' })).toThrow(/no cuadra/)
  })
})
