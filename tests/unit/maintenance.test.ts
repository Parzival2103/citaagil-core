import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { isMaintenance, MAINTENANCE_FILE, resetMaintenanceCache } from '@/lib/maintenance'

describe('isMaintenance', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'mnt-'))
  afterEach(() => {
    rmSync(path.join(dir, MAINTENANCE_FILE), { force: true })
    resetMaintenanceCache()
  })
  it('falso sin archivo, verdadero con archivo', () => {
    expect(isMaintenance(0, dir)).toBe(false)
    resetMaintenanceCache()
    writeFileSync(path.join(dir, MAINTENANCE_FILE), '')
    expect(isMaintenance(0, dir)).toBe(true)
  })
  it('consulta el disco a lo más cada 2 s', () => {
    expect(isMaintenance(1_000, dir)).toBe(false)
    writeFileSync(path.join(dir, MAINTENANCE_FILE), '')
    expect(isMaintenance(2_500, dir)).toBe(false)
    expect(isMaintenance(3_001, dir)).toBe(true)
  })
})
