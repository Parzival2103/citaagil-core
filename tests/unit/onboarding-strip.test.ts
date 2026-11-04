import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { OnboardingStrip } from '@/app/(app)/(v0)/inicio/onboarding-strip'
import type { ChecklistRow } from '@/modules/onboarding/links'

const rows: ChecklistRow[] = [
  {
    id: 'catalogo',
    label: 'Paquetes y servicios',
    done: false,
    cta: 'Agregar',
    href: '/empezar/catalogo?volver=inicio',
    hint: null,
  },
]

describe('OnboardingStrip', () => {
  const html = renderToStaticMarkup(
    createElement(OnboardingStrip, {
      rows,
      doneCount: 5,
      total: 8,
      nextLabel: 'Paquetes y servicios',
    }),
  )

  it('arranca plegada con el avance y el siguiente pendiente', () => {
    expect(html).toContain('Primeros pasos')
    expect(html).toContain('5 de 8')
    expect(html).toContain('Sigue: Paquetes y servicios')
    expect(html).toContain('aria-expanded="false"')
  })
  it('el panel existe pero oculto hasta que se pulse', () => {
    expect(html).toMatch(/<div id="[^"]+" hidden=""/)
  })
})
