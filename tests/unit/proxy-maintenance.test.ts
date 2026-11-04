import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { NextRequest } from 'next/server'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { resetMaintenanceCache } from '@/lib/maintenance'
import { proxy } from '@/proxy'

describe('proxy en mantenimiento', () => {
  beforeAll(() => {
    const dir = mkdtempSync(path.join(tmpdir(), 'mnt-'))
    writeFileSync(path.join(dir, 'MAINTENANCE'), '')
    process.env.FILES_DIR = dir
  })
  beforeEach(resetMaintenanceCache)
  const withSession = (url: string, method: string) =>
    new NextRequest(url, {
      method,
      headers: { cookie: 'better-auth.session_token=x' },
    })
  it('una escritura recibe 503 MAINTENANCE con Retry-After', async () => {
    const res = proxy(withSession('http://localhost/eventos/abc', 'POST'))
    expect(res.status).toBe(503)
    expect(res.headers.get('retry-after')).toBe('120')
    expect(await res.json()).toMatchObject({ code: 'MAINTENANCE' })
  })
  it('una consulta pasa', () => {
    expect(proxy(withSession('http://localhost/eventos/abc', 'GET')).status).toBe(200)
  })
  it('iniciar sesión también se bloquea', () => {
    expect(proxy(new NextRequest('http://localhost/login', { method: 'POST' })).status).toBe(503)
  })
})
