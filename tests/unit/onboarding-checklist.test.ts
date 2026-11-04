import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { OnboardingChecklist } from '@/components/onboarding/checklist'
import type { ChecklistRow } from '@/modules/onboarding/links'

const rows: ChecklistRow[] = [
  {
    id: 'empresa',
    label: 'Datos de tu empresa',
    done: true,
    cta: 'Completar',
    href: '/empezar/empresa',
    hint: null,
  },
  {
    id: 'cliente',
    label: 'Registra a tu primer cliente',
    done: false,
    cta: 'Registrar',
    href: '/clientes?nuevo=1',
    hint: null,
  },
  {
    id: 'abono',
    label: 'Registra un abono',
    done: false,
    cta: 'Abonar',
    href: null,
    hint: 'Tras apartar',
  },
]

describe('OnboardingChecklist', () => {
  const html = renderToStaticMarkup(createElement(OnboardingChecklist, { rows }))

  it('lo hecho dice «Hecho» y no lleva botón', () => {
    expect(html).toContain('Hecho')
    expect(html).not.toContain('href="/empezar/empresa"')
  })
  it('cada pendiente con destino lleva su botón', () => {
    expect(html).toContain('href="/clientes?nuevo=1"')
    expect(html).toContain('>Registrar<')
  })
  it('sin destino muestra la pista y no es un enlace', () => {
    expect(html).toContain('Tras apartar')
    expect(html).not.toContain('>Abonar<')
  })
})
