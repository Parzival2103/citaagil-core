import { describe, expect, it } from 'vitest'
import { assertSeedAllowed, detectSeedEnv } from '../../scripts/dev/seed/guard'

describe('detectSeedEnv', () => {
  it('acepta dev + citaagil_dev', () => {
    expect(
      detectSeedEnv({
        appMode: 'dev',
        databaseUrl: 'postgresql://u:p@localhost:5432/citaagil_dev',
      }),
    ).toEqual({ kind: 'dev', dbName: 'citaagil_dev' })
  })
  it('marca rehearsal como staging', () => {
    expect(
      detectSeedEnv({
        appMode: 'rehearsal',
        databaseUrl: 'postgresql://u:p@db:5432/citaagil',
      }).kind,
    ).toBe('staging')
  })
  it('prohíbe prod u otra base en modo raro', () => {
    expect(
      detectSeedEnv({
        appMode: 'prod',
        databaseUrl: 'postgresql://u:p@db:5432/citaagil',
      }).kind,
    ).toBe('forbidden')
  })
  it('prohíbe dev con una base distinta de citaagil_dev', () => {
    expect(
      detectSeedEnv({
        appMode: 'dev',
        databaseUrl: 'postgresql://u:p@localhost:5432/citaagil',
      }),
    ).toEqual({ kind: 'forbidden', dbName: 'citaagil' })
  })
})

describe('assertSeedAllowed', () => {
  it('deja pasar staging solo con flag', () => {
    const st = detectSeedEnv({
      appMode: 'rehearsal',
      databaseUrl: 'postgresql://u:p@db:5432/citaagil',
    })
    expect(() => assertSeedAllowed(st, false)).toThrow(/i-know-this-is-staging/)
    expect(() => assertSeedAllowed(st, true)).not.toThrow()
  })
  it('aborta siempre en forbidden', () => {
    const prod = detectSeedEnv({
      appMode: 'prod',
      databaseUrl: 'postgresql://u:p@db:5432/citaagil',
    })
    expect(() => assertSeedAllowed(prod, true)).toThrow(/no corre en este entorno/)
  })
})
