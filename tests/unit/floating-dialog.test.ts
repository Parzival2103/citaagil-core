import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { NoticeView } from '@/components/ui/floating-dialog'

const hex = /#[0-9a-fA-F]{3,8}\b/

describe('NoticeView (modo aviso)', () => {
  const notice = { id: 1, message: 'Guardado como borrador', leaving: false }

  it('es una región viva que no bloquea clics, con borde de control y fondo tenue', () => {
    const html = renderToStaticMarkup(createElement(NoticeView, { notice }))
    expect(html).toContain('role="status"')
    expect(html).toContain('aria-live="polite"')
    expect(html).toContain('pointer-events-none')
    expect(html).toContain('border-border-control')
    expect(html).toContain('bg-foreground/15')
    expect(html).toContain('Guardado como borrador')
    expect(html).not.toMatch(hex)
  })

  it('va centrado y por encima de las hojas', () => {
    const html = renderToStaticMarkup(createElement(NoticeView, { notice }))
    expect(html).toContain('fixed')
    expect(html).toContain('inset-0')
    expect(html).toContain('place-items-center')
    expect(html).toContain('z-[60]')
  })

  it('no lleva botones: se va solo', () => {
    const html = renderToStaticMarkup(createElement(NoticeView, { notice }))
    expect(html).not.toContain('<button')
  })

  it('en el desvanecido lleva la clase de salida; antes, la de entrada', () => {
    const entering = renderToStaticMarkup(createElement(NoticeView, { notice }))
    const leaving = renderToStaticMarkup(
      createElement(NoticeView, { notice: { ...notice, leaving: true } }),
    )
    expect(entering).toContain('motion-dialog-in')
    expect(entering).not.toContain('motion-dialog-out')
    expect(leaving).toContain('motion-dialog-out')
    expect(leaving).not.toContain('motion-dialog-in')
  })

  it('sin aviso conserva la región viva pero no pinta panel ni fondo', () => {
    const html = renderToStaticMarkup(createElement(NoticeView, { notice: null }))
    expect(html).toContain('role="status"')
    expect(html).not.toContain('<p')
    expect(html).not.toContain('bg-foreground')
    expect(html).not.toContain('border-border-control')
  })
})
