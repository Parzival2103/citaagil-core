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
