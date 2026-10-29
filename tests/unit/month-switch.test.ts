import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

import { MonthSwitch, monthChoices, monthHref } from '@/components/month-switch'

describe('selector de mes', () => {
  it('escribe mes=YYYY-MM-01 y conserva el resto', () => {
    const params = new URLSearchParams('salon=v1')
    expect(monthHref('/calendario', params, '2026-12-01')).toBe(
      '/calendario?salon=v1&mes=2026-12-01',
    )
  })

  it('reemplaza el mes que ya traía y no toca los parámetros recibidos', () => {
    const params = new URLSearchParams('mes=2026-01-01&tab=movimientos')
    expect(monthHref('/cobros', params, '2026-12-01')).toBe(
      '/cobros?mes=2026-12-01&tab=movimientos',
    )
    expect(params.get('mes')).toBe('2026-01-01')
  })

  it('incluye el mes elegido y lo nombra en español', () => {
    const choices = monthChoices('2026-10-28', '2026-10-01')
    expect(choices.some((c) => c.value === '2026-10-01' && c.label === 'octubre 2026')).toBe(true)
  })

  it('va de 24 meses antes a 24 después, en orden y sin repetir', () => {
    const choices = monthChoices('2026-10-28', '2026-10-01')
    expect(choices).toHaveLength(49)
    expect(choices[0]?.value).toBe('2024-10-01')
    expect(choices[48]?.value).toBe('2028-10-01')
    const values = choices.map((c) => c.value)
    expect([...values].sort()).toEqual(values)
    expect(new Set(values).size).toBe(values.length)
  })

  it('suma el mes elegido si cae fuera del rango', () => {
    const early = monthChoices('2026-10-28', '2020-03-01')
    expect(early[0]).toEqual({ value: '2020-03-01', label: 'marzo 2020' })
    expect(early).toHaveLength(50)
    const late = monthChoices('2026-10-28', '2031-01-01')
    expect(late.at(-1)).toEqual({ value: '2031-01-01', label: 'enero 2031' })
  })

  it('cruza el cambio de año sin saltarse meses', () => {
    const values = monthChoices('2026-01-15', '2026-01-01').map((c) => c.value)
    expect(values).toContain('2025-12-01')
    expect(values).toContain('2024-01-01')
    expect(values).toContain('2028-01-01')
  })
})

describe('MonthSwitch', () => {
  function render(props: Partial<Parameters<typeof MonthSwitch>[0]> = {}): string {
    return renderToStaticMarkup(
      createElement(MonthSwitch, {
        base: '/calendario',
        params: { salon: 'v1' },
        today: '2026-10-28',
        selected: '2026-10-01',
        ...props,
      }),
    )
  }

  it('muestra un selector con etiqueta y el mes actual elegido', () => {
    const html = render()
    expect(html).toContain('<select')
    expect(html).toMatch(/<label[^>]*>Mes<\/label>/)
    expect(html).toMatch(/<option value="2026-10-01" selected="">octubre 2026<\/option>/)
    expect(html).toContain('<option value="2026-11-01">noviembre 2026</option>')
  })

  it('conserva las flechas hacia el mes anterior y el siguiente con los demás parámetros', () => {
    const html = render()
    expect(html).toContain('href="/calendario?salon=v1&amp;mes=2026-09-01"')
    expect(html).toContain('href="/calendario?salon=v1&amp;mes=2026-11-01"')
    expect(html).toContain('aria-label="Mes anterior, Septiembre 2026"')
    expect(html).toContain('aria-label="Mes siguiente, Noviembre 2026"')
  })

  it('en Cobros y Reportes escribe mes como YYYY-MM, que es lo que esas pantallas leen', () => {
    const html = render({ base: '/cobros', params: { tab: 'movimientos' }, monthParam: 'month' })
    expect(html).toContain('href="/cobros?tab=movimientos&amp;mes=2026-11"')
    expect(html).toContain('<option value="2026-10-01" selected="">octubre 2026</option>')
  })
})
