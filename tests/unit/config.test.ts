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
  it('secreto corto se rechaza', () => {
    expect(() => parseEnv({ ...base, BETTER_AUTH_SECRET: 'corto' })).toThrow(/BETTER_AUTH_SECRET/)
  })
})
