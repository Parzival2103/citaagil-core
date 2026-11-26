import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { KpiCard, kpiFigureClass } from '@/components/ui/kpi'

describe('cifra de un KPI', () => {
  it('mantiene el tamaño grande en conteos e importes cortos (hasta 8 caracteres)', () => {
    expect(kpiFigureClass('12')).toBe('text-2xl')
    expect(kpiFigureClass('$999.99')).toBe('text-2xl')
  })

  it('baja la talla sin ocultar dígitos desde 9 caracteres', () => {
    expect(kpiFigureClass('$12,500.00')).toBe('text-xl xl:text-2xl')
    expect(kpiFigureClass('$238,598.07')).toBe('text-xl xl:text-2xl')
    expect(kpiFigureClass('$1,250,000.00')).toBe('text-base xl:text-xl')
    expect(kpiFigureClass('$12,500,000.00')).toBe('text-base xl:text-xl')
    expect(kpiFigureClass('$123,456,789.00')).toBe('text-sm xl:text-base')
  })
})

describe('estructura de KpiCard', () => {
  it('pone la cifra en su fila, sin reservar sitio para el chevron, y llena su celda', () => {
    const html = renderToStaticMarkup(
      createElement(KpiCard, { label: 'Pendiente a 30 días', value: '$238,598.07' }),
    )
    expect(html).toContain('data-kpi-card')
    expect(html).toContain('data-kpi-figure')
    expect(html).toContain('h-full')
    expect(html).toContain('w-full')
    expect(html).not.toContain('pr-8')
    expect(html).not.toContain('absolute')
    expect(html).toContain('$238,598.07')
  })

  it('con enlace conserva el chevron como parte de la cabecera y la altura táctil', () => {
    const html = renderToStaticMarkup(
      createElement(KpiCard, {
        label: 'Eventos del mes',
        value: '4',
        href: '/calendario',
      }),
    )
    expect(html).toContain('href="/calendario"')
    expect(html).toContain('min-h-11')
    expect(html).toContain('<svg')
    expect(html).not.toContain('pr-8')
    expect(html).not.toContain('absolute')
  })
})
