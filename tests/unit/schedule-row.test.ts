import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ScheduleRow } from '@/components/ui/schedule-row'

function render(props: Parameters<typeof ScheduleRow>[0]): string {
  return renderToStaticMarkup(createElement('ul', null, createElement(ScheduleRow, props)))
}

describe('fila de cita o evento', () => {
  it('pone el día grande y deja la fecha completa solo para lectores', () => {
    const html = render({
      href: '/citas/1',
      date: '2026-10-23',
      title: 'Brandon',
      meta: '13:55 · Visita',
      detail: 'Jardín Las Palmas',
    })
    expect(html).toContain('viernes 23 de octubre de 2026')
    expect(html).toContain('sr-only')
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('OCT')
    expect(html).toContain('>23<')
    expect(html).toContain('VIE')
    expect(html).toContain('Brandon')
    expect(html).toContain('13:55 · Visita')
    expect(html).toContain('Jardín Las Palmas')
    expect(html).toContain('href="/citas/1"')
    expect(html).toContain('bg-primary/15')
  })

  it('la franja nombra el estado y la fecha sigue en el acento primario', () => {
    const html = render({
      href: '/eventos/1',
      date: '2026-10-23',
      title: 'Rosa',
      meta: 'Confirmado',
      mark: 'border-l-info',
    })
    expect(html).toContain('border-l-info')
    expect(html).toContain('Confirmado')
    expect(html).toContain('bg-primary/15')
  })
})
