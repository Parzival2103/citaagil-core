import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { FlowBlock, type FlowTotals } from '@/app/(app)/reportes/report-blocks'
import { reportHref } from '@/app/(app)/reportes/links'
import { VENUE_FILTER_PATHS } from '@/components/shell/nav'

describe('pantalla de reportes', () => {
  it('arma la descarga del mes y deja el pendiente sin rango', () => {
    expect(reportHref('flujo', { from: '2026-10-01', to: '2026-10-31' }, 'todos')).toBe(
      '/api/exports/flujo?from=2026-10-01&to=2026-10-31',
    )
    expect(reportHref('flujo', { from: '2026-10-01', to: '2026-10-31' }, 'v1')).toBe(
      '/api/exports/flujo?from=2026-10-01&to=2026-10-31&venueId=v1',
    )
    expect(reportHref('pendiente', { from: '2026-10-01', to: '2026-10-31' }, 'v1')).toBe(
      '/api/exports/pendiente?venueId=v1',
    )
    expect(reportHref('pendiente', { from: '2026-10-01', to: '2026-10-31' }, 'todos')).toBe(
      '/api/exports/pendiente',
    )
  })

  it('el selector de salón incluye /reportes', () => {
    expect(VENUE_FILTER_PATHS).toContain('/reportes')
  })

  it('los enlaces de exportar piden guardar el archivo sin salir de la pantalla', () => {
    const zero = { inflows: 0n, outflows: 0n, net: 0n }
    const totals: FlowTotals = {
      ...zero,
      byMethod: { CASH: zero, TRANSFER: zero, OTHER: zero },
    }
    const html = renderToStaticMarkup(
      createElement(FlowBlock, {
        totals,
        dates: { from: '2026-10-01', to: '2026-10-31' },
        venueId: 'todos',
      }),
    )
    const anchors = [...html.matchAll(/<a\b[^>]*href="\/api\/exports\/[^"]*"[^>]*>/g)].map(
      (m) => m[0],
    )
    expect(anchors).toHaveLength(2)
    for (const tag of anchors) {
      expect(tag).toMatch(/\sdownload(=""|\s|>)/)
      expect(tag).not.toContain('target=')
    }
  })
})
