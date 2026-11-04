import { createElement, type ComponentProps, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { AppShell } from '@/components/shell/app-shell'
import { lockScroll } from '@/components/shell/lock-document-scroll'
import { navHref } from '@/components/shell/nav'

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}))

describe('navHref', () => {
  it('con un solo salón no agrega parámetro de salón', () => {
    expect(navHref('/calendario', 'v1', 1)).toBe('/calendario')
  })
  it('con varios salones añade ?salon=<id> salvo "todos"', () => {
    expect(navHref('/calendario', 'v1', 2)).toBe('/calendario?salon=v1')
    expect(navHref('/calendario', 'todos', 2)).toBe('/calendario')
  })
  it('conserva un query string ya presente en la ruta base', () => {
    expect(navHref('/clientes?titulo=Clientes', 'v1', 2)).toBe('/clientes?titulo=Clientes&salon=v1')
  })
})

describe('AppShell fija la página', () => {
  const html = renderToStaticMarkup(
    createElement(
      AppShell as (props: Omit<ComponentProps<typeof AppShell>, 'children'>) => ReactNode,
      {
        banner: createElement('div', null, 'Aviso de mantenimiento'),
        companyName: 'Salón Demo',
        logoSrc: null,
        userName: 'Ana',
        venues: [{ id: 'v1', name: 'Jardín' }],
        more: [],
        cobros: false,
        includeCobros: false,
      },
      createElement('p', null, 'contenido'),
    ),
  )

  it('el raíz es fixed inset-0 sin scroll propio', () => {
    expect(html).toMatch(/^<div class="[^"]*\bfixed inset-0\b[^"]*\boverflow-hidden\b/)
  })

  it('la barra inferior (md:hidden) no arrastra: touch-none', () => {
    const bottom = html.match(/<nav\b[^>]*class="[^"]*md:hidden[^"]*"/)?.[0] ?? ''
    expect(bottom).toContain('touch-none')
  })

  it('main sigue siendo quien hace scroll', () => {
    expect(html).toMatch(/<main\b[^>]*class="[^"]*overflow-y-auto overscroll-contain/)
  })

  it('el aviso va dentro de la columna, antes del header', () => {
    const column = html.indexOf('flex min-h-0 min-w-0 flex-1 flex-col')
    const banner = html.indexOf('Aviso de mantenimiento')
    const header = html.indexOf('<header')
    expect(column).toBeGreaterThan(-1)
    expect(banner).toBeGreaterThan(column)
    expect(banner).toBeLessThan(header)
  })
})

describe('lockScroll', () => {
  it('bloquea el documento y restaura los valores previos', () => {
    const el = { style: { overflow: 'auto', overscrollBehavior: 'contain' } }
    const restore = lockScroll(el)
    expect(el.style.overflow).toBe('hidden')
    expect(el.style.overscrollBehavior).toBe('none')
    restore()
    expect(el.style.overflow).toBe('auto')
    expect(el.style.overscrollBehavior).toBe('contain')
  })

  it('restaura vacío si no había valor previo', () => {
    const el = { style: { overflow: '', overscrollBehavior: '' } }
    lockScroll(el)()
    expect(el.style.overflow).toBe('')
    expect(el.style.overscrollBehavior).toBe('')
  })
})
