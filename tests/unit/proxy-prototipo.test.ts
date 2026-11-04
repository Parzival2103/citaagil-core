import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'
import { proxy } from '@/proxy'

describe('proxy prototipo', () => {
  it('sin sesión, /prototipo/inicio redirige a /login', () => {
    const res = proxy(new NextRequest('http://localhost/prototipo/inicio'))
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('http://localhost/login')
  })

  it('fuera de las rutas con sesión, el proxy deja pasar', () => {
    expect(proxy(new NextRequest('http://localhost/login')).status).toBe(200)
  })
})
