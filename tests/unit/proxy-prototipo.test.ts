import { readFileSync } from 'node:fs'
import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'
import { proxy } from '@/proxy'

describe('proxy prototipo', () => {
  it('sin sesión, /prototipo/inicio redirige a /login', () => {
    const res = proxy(new NextRequest('http://localhost/prototipo/inicio'))
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('http://localhost/login')
  })

  it('el matcher incluye los prototipos', () => {
    const src = readFileSync(new URL('../../src/proxy.ts', import.meta.url), 'utf8')
    expect(src).toContain("'/prototipo/:path*'")
  })
})
