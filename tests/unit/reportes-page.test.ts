import { describe, expect, it } from 'vitest'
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
})
