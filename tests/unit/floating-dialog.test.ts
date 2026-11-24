import { AlertDialog } from '@base-ui/react/alert-dialog'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
  ConfirmDialog,
  ConfirmDialogBody,
  ContinueDialog,
  ContinueDialogBody,
  NoticeView,
} from '@/components/ui/floating-dialog'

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

describe('ConfirmDialog (modo confirmación)', () => {
  const base = {
    open: true,
    onOpenChange: () => {},
    title: '¿Archivar Salón Hoja?',
    confirmLabel: 'Sí, archivar',
    pendingLabel: 'Archivando…',
    cancelLabel: 'No, conservar',
    onConfirm: () => {},
  }
  // El portal de Base UI no pinta en el servidor: se prueba el cuerpo (título, botones, error) y el
  // `role="alertdialog"` y el cierre por Esc/fondo se comprueban en e2e (`dialogo-central.spec.ts`).
  const body = (props: Record<string, unknown> = {}) =>
    renderToStaticMarkup(
      createElement(
        AlertDialog.Root,
        { open: true },
        createElement(ConfirmDialogBody, { ...base, ...props }),
      ),
    )

  it('cerrado no pinta nada', () => {
    const html = renderToStaticMarkup(createElement(ConfirmDialog, { ...base, open: false }))
    expect(html).toBe('')
  })

  it('lleva el título, la descripción y los dos botones con sus nombres exactos', () => {
    const html = body({ description: 'No se puede deshacer.' })
    expect(html).toContain('¿Archivar Salón Hoja?')
    expect(html).toContain('No se puede deshacer.')
    expect(html).toContain('Sí, archivar')
    expect(html).toContain('No, conservar')
    expect(html).toContain('[overflow-wrap:anywhere]')
    expect(html).not.toMatch(hex)
  })

  it('el botón de cancelar va antes que el de confirmar (foco inicial seguro)', () => {
    const html = body()
    expect(html.indexOf('No, conservar')).toBeLessThan(html.indexOf('Sí, archivar'))
  })

  it('sin error no pinta alerta; con error, un role="alert" dentro', () => {
    expect(body()).not.toContain('role="alert"')
    const html = body({ error: 'No se pudo archivar.' })
    expect(html).toContain('role="alert"')
    expect(html).toContain('No se pudo archivar.')
  })

  it('destructive usa el estilo destructivo; sin él, el primario', () => {
    expect(body({ destructive: true })).toContain('text-destructive')
    expect(body()).not.toContain('text-destructive')
    expect(body()).toContain('bg-primary')
  })

  it('pending muestra su rótulo y desactiva los dos botones', () => {
    const html = body({ pending: true })
    expect(html).toContain('Archivando…')
    expect(html).not.toContain('Sí, archivar')
    expect(html.match(/disabled/g)?.length).toBeGreaterThanOrEqual(2)
    expect(html).toContain('aria-busy="true"')
  })

  it('con onSubmit y children envuelve en un form y el botón es submit', () => {
    const html = body({
      onConfirm: undefined,
      onSubmit: () => {},
      children: createElement('input', { name: 'reason' }),
    })
    expect(html).toContain('<form')
    expect(html).toContain('name="reason"')
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*>[^<]*(<[^>]+>)*Sí, archivar/)
  })

  it('sin onSubmit el botón de confirmar es type="button" y no hay form', () => {
    const html = body()
    expect(html).not.toContain('<form')
    expect(html).toMatch(/<button[^>]*type="button"[^>]*>(<[^>]+>)*Sí, archivar/)
  })
})

describe('ContinueDialog (modo continuar)', () => {
  const base = {
    open: true,
    onClose: () => {},
    title: 'Guardado como borrador',
    description: 'La fecha no está apartada.',
    continueLabel: 'Completar',
    continueHref: '/eventos/ev-1',
  }
  // Como el de confirmación: el portal no pinta en el servidor; `role="alertdialog"`, Esc, fondo y
  // foco se comprueban en e2e (`dialogo-central.spec.ts`).
  const body = (props: Record<string, unknown> = {}) =>
    renderToStaticMarkup(
      createElement(
        AlertDialog.Root,
        { open: true },
        createElement(ContinueDialogBody, { ...base, ...props }),
      ),
    )

  it('cerrado no pinta nada', () => {
    const html = renderToStaticMarkup(createElement(ContinueDialog, { ...base, open: false }))
    expect(html).toBe('')
  })

  it('lleva el título, el resumen y el enlace de continuar a su dirección', () => {
    const html = body()
    expect(html).toContain('Guardado como borrador')
    expect(html).toContain('La fecha no está apartada.')
    expect(html).toMatch(/<a [^>]*href="\/eventos\/ev-1"/)
    expect(html).toContain('>Completar</a>')
    expect(html).toContain('[overflow-wrap:anywhere]')
    expect(html).not.toMatch(hex)
  })

  it('la cruz se llama «Cerrar», mide 44 px y va antes del enlace de continuar', () => {
    const html = body()
    expect(html).toContain('aria-label="Cerrar"')
    expect(html).toContain('size-11')
    expect(html.indexOf('aria-label="Cerrar"')).toBeLessThan(html.indexOf('Completar'))
  })

  it('no pregunta «¿seguro?»: la única acción de botón es la cruz', () => {
    const html = body()
    expect(html).not.toContain('No, conservar')
    expect(html).not.toContain('<form')
    expect(html.match(/<button/g)?.length).toBe(1)
  })

  it('sin resumen no pinta descripción', () => {
    expect(body({ description: undefined })).not.toContain('La fecha no está apartada.')
  })
})
