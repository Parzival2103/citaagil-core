import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ProofDialog, ProofViewer, isCloseKey } from '@/app/(app)/cobros/proof-viewer'

const href = '/api/payment-proofs/p1'
const label = 'Comprobante del abono de Ana'

describe('ProofViewer (cerrado)', () => {
  const html = renderToStaticMarkup(createElement(ProofViewer, { href, label, kind: 'image' }))

  it('el control es un botón con la etiqueta, no un enlace a otra pestaña', () => {
    expect(html).toMatch(/^<button\b[^>]*type="button"/)
    expect(html).toContain(label)
    expect(html).not.toContain('<a ')
    expect(html).not.toContain('target=')
  })

  it('cerrado no pinta diálogo ni carga el archivo', () => {
    expect(html).not.toContain('role="dialog"')
    expect(html).not.toContain(href)
  })

  it('el contenido del botón puede ser otro (la miniatura)', () => {
    const thumb = renderToStaticMarkup(
      createElement(
        ProofViewer,
        { href, label, kind: 'image' },
        createElement('span', null, 'Miniatura'),
      ),
    )
    expect(thumb).toContain('Miniatura')
  })
})

describe('ProofDialog (abierto)', () => {
  const noop = () => {}

  it('imagen: diálogo modal con título, «Cerrar» y la imagen con src del archivo', () => {
    const html = renderToStaticMarkup(
      createElement(ProofDialog, { href, label, kind: 'image', onClose: noop }),
    )
    expect(html).toContain('role="dialog"')
    expect(html).toContain('aria-modal="true"')
    expect(html).toMatch(/aria-labelledby="[^"]+"/)
    expect(html).toContain('Cerrar')
    expect(html).toMatch(/<img\b[^>]*src="\/api\/payment-proofs\/p1"/)
    expect(html).toContain(`alt="${label}"`)
    expect(html).toContain('max-h-[70dvh]')
    expect(html).not.toContain('<iframe')
  })

  it('PDF: iframe con el src del archivo y título con la etiqueta', () => {
    const html = renderToStaticMarkup(
      createElement(ProofDialog, { href, label: 'Comprobante (PDF)', kind: 'pdf', onClose: noop }),
    )
    expect(html).toMatch(/<iframe\b[^>]*src="\/api\/payment-proofs\/p1"/)
    expect(html).toContain('title="Comprobante (PDF)"')
    expect(html).toContain('h-[70dvh]')
    expect(html).not.toContain('<img')
  })

  it('PDF: ofrece «Descargar el PDF» (enlace con `download`, mismo archivo, ≥ 44 px)', () => {
    const html = renderToStaticMarkup(
      createElement(ProofDialog, { href, label: 'Comprobante (PDF)', kind: 'pdf', onClose: noop }),
    )
    const link = html.match(/<a\b[^>]*>Descargar el PDF<\/a>/)?.[0]
    expect(link).toBeDefined()
    expect(link).toContain('href="/api/payment-proofs/p1"')
    expect(link).toMatch(/\sdownload(=""|\s|>)/)
    expect(link).toContain('min-h-11')
  })

  it('imagen: no lleva enlace de descarga', () => {
    const html = renderToStaticMarkup(
      createElement(ProofDialog, { href, label, kind: 'image', onClose: noop }),
    )
    expect(html).not.toContain('Descargar el PDF')
    expect(html).not.toContain('<a ')
  })

  it('usa tokens, sin hex', () => {
    const html = renderToStaticMarkup(
      createElement(ProofDialog, { href, label, kind: 'image', onClose: noop }),
    )
    expect(html).toContain('bg-foreground/40')
    expect(html).toContain('bg-background')
    expect(html).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
  })

  it('«Cerrar» mide al menos 44 px', () => {
    const html = renderToStaticMarkup(
      createElement(ProofDialog, { href, label, kind: 'image', onClose: noop }),
    )
    expect(html).toMatch(/<button\b[^>]*class="[^"]*min-h-11[^"]*"[^>]*>Cerrar<\/button>/)
  })
})

describe('cierre', () => {
  it('Escape cierra; otras teclas no', () => {
    expect(isCloseKey('Escape')).toBe(true)
    expect(isCloseKey('Enter')).toBe(false)
    expect(isCloseKey('Tab')).toBe(false)
  })
})
