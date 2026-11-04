import { describe, expect, it } from 'vitest'
import { parseSeedArgs } from '../../scripts/dev/seed/cli'

describe('parseSeedArgs', () => {
  it('exige --profile', () => {
    expect(() => parseSeedArgs([])).toThrow(/--profile/)
  })
  it('lee perfil, months, seed, flags', () => {
    expect(
      parseSeedArgs([
        '--profile',
        'metrics',
        '--months',
        '6',
        '--seed',
        '42',
        '--no-wipe',
        '--i-know-this-is-staging',
      ]),
    ).toEqual({
      profile: 'metrics',
      months: 6,
      seed: 42,
      noWipe: true,
      stagingOk: true,
    })
  })
  it('defaults: months 7, seed 1, noWipe false', () => {
    expect(parseSeedArgs(['--profile', 'smoke'])).toMatchObject({
      profile: 'smoke',
      months: 7,
      seed: 1,
      noWipe: false,
      stagingOk: false,
    })
  })
  it('descarta el -- que reenvía pnpm', () => {
    expect(parseSeedArgs(['--', '--profile', 'metrics'])).toMatchObject({ profile: 'metrics' })
  })
  it('acepta --flag=valor y rechaza perfil, meses y flags desconocidos', () => {
    expect(parseSeedArgs(['--profile=full', '--months=2'])).toMatchObject({
      profile: 'full',
      months: 2,
    })
    expect(() => parseSeedArgs(['--profile', 'todo'])).toThrow(/--profile/)
    expect(() => parseSeedArgs(['--profile', 'smoke', '--months', '0'])).toThrow(/--months/)
    expect(() => parseSeedArgs(['--profile', 'smoke', '--seed', 'x'])).toThrow(/--seed/)
    expect(() => parseSeedArgs(['--profile', 'smoke', '--otra'])).toThrow(/--otra/)
  })
})
