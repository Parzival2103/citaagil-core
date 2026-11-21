import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SheetOrDialog } from '@/components/ui/sheet-or-dialog'

describe('SheetOrDialog', () => {
  it('cerrado no pinta nada (el HTML del servidor y el del cliente coinciden)', () => {
    const props = {
      open: false,
      onOpenChange: () => {},
      title: 'Editar cliente',
    } as unknown as ComponentProps<typeof SheetOrDialog>
    const html = renderToStaticMarkup(
      createElement(SheetOrDialog, props, createElement('p', null, 'Contenido')),
    )
    expect(html).toBe('')
  })
})
