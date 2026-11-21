import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { FlowBlock, type FlowTotals } from '@/app/(app)/reportes/report-blocks'
import {
  ExportError,
  exportReport,
  filenameFromDisposition,
  type ExportEnv,
} from '@/app/(app)/reportes/export-link'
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

  it('los controles de exportar son botones y no anclas a la descarga', () => {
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
    expect(html).not.toMatch(/<a\b[^>]*href="\/api\/exports\//)
    expect(html).not.toContain('target=')
    expect(html).toMatch(/<button\b[^>]*type="button"[^>]*>Exportar CSV<\/button>/)
    expect(html).toMatch(/<button\b[^>]*type="button"[^>]*>Exportar movimientos<\/button>/)
  })
})

function csvResponse(filename = 'flujo-2026-10.csv'): Response {
  return new Response('concepto;importe\r\nCobros;1.00\r\n', {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}

function fakeEnv(overrides: Partial<ExportEnv> = {}): ExportEnv & {
  share: ReturnType<typeof vi.fn>
  save: ReturnType<typeof vi.fn>
} {
  return {
    fetchFile: vi.fn(async () => csvResponse()),
    canShare: vi.fn(() => false),
    share: vi.fn(async () => undefined),
    save: vi.fn(),
    ...overrides,
  } as ExportEnv & { share: ReturnType<typeof vi.fn>; save: ReturnType<typeof vi.fn> }
}

describe('exportar CSV sin salir de Reportes (H-0016)', () => {
  it('lee el nombre del archivo de Content-Disposition y cae al respaldo', () => {
    expect(filenameFromDisposition('attachment; filename="flujo-2026-10.csv"', 'x.csv')).toBe(
      'flujo-2026-10.csv',
    )
    expect(filenameFromDisposition(null, 'flujo.csv')).toBe('flujo.csv')
    expect(filenameFromDisposition('attachment', 'flujo.csv')).toBe('flujo.csv')
  })

  it('con hoja de compartir entrega el CSV por share y no guarda', async () => {
    const env = fakeEnv({ canShare: vi.fn(() => true) })
    const outcome = await exportReport('/api/exports/flujo?from=2026-10-01&to=2026-10-31', env)
    expect(outcome).toBe('shared')
    expect(env.share).toHaveBeenCalledTimes(1)
    const data = env.share.mock.calls[0]?.[0] as ShareData
    expect(data.files).toHaveLength(1)
    expect(data.files?.[0]?.name).toBe('flujo-2026-10.csv')
    expect(data.files?.[0]?.type).toBe('text/csv')
    expect(env.save).not.toHaveBeenCalled()
  })

  it('cancelar la hoja de compartir no es un error y no descarga', async () => {
    const env = fakeEnv({
      canShare: vi.fn(() => true),
      share: vi.fn(async () => {
        throw new DOMException('cancelado', 'AbortError')
      }),
    })
    expect(await exportReport('/api/exports/flujo', env)).toBe('cancelled')
    expect(env.save).not.toHaveBeenCalled()
  })

  it('sin soporte de compartir archivos descarga el blob', async () => {
    const env = fakeEnv()
    expect(await exportReport('/api/exports/flujo', env)).toBe('downloaded')
    expect(env.share).not.toHaveBeenCalled()
    expect(env.save).toHaveBeenCalledTimes(1)
    expect(env.save.mock.calls[0]?.[1]).toBe('flujo-2026-10.csv')
  })

  it('si compartir falla por otra causa, descarga el blob', async () => {
    const env = fakeEnv({
      canShare: vi.fn(() => true),
      share: vi.fn(async () => {
        throw new DOMException('sin activación', 'NotAllowedError')
      }),
    })
    expect(await exportReport('/api/exports/flujo', env)).toBe('downloaded')
    expect(env.save).toHaveBeenCalledTimes(1)
  })

  it('un error de la ruta muestra su mensaje y no entrega ni guarda nada', async () => {
    const env = fakeEnv({
      canShare: vi.fn(() => true),
      fetchFile: vi.fn(
        async () =>
          new Response(
            JSON.stringify({ error: 'VALIDATION', message: 'Indica un rango de fechas válido' }),
            { status: 400, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    })
    await expect(exportReport('/api/exports/flujo?from=x', env)).rejects.toThrow(
      new ExportError('Indica un rango de fechas válido'),
    )
    expect(env.share).not.toHaveBeenCalled()
    expect(env.save).not.toHaveBeenCalled()
  })

  it('sin sesión (401 sin mensaje) pide volver a entrar', async () => {
    const env = fakeEnv({
      fetchFile: vi.fn(
        async () => new Response(JSON.stringify({ error: 'UNAUTHENTICATED' }), { status: 401 }),
      ),
    })
    await expect(exportReport('/api/exports/flujo', env)).rejects.toThrow(
      'Tu sesión terminó. Vuelve a iniciar sesión.',
    )
  })

  it('una respuesta de error que no es JSON usa el texto genérico', async () => {
    const env = fakeEnv({
      fetchFile: vi.fn(async () => new Response('<html>boom</html>', { status: 500 })),
    })
    await expect(exportReport('/api/exports/flujo', env)).rejects.toThrow(
      'No se pudo descargar el archivo. Intenta de nuevo.',
    )
  })

  it('sin red avisa de la conexión', async () => {
    const env = fakeEnv({
      fetchFile: vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    })
    await expect(exportReport('/api/exports/flujo', env)).rejects.toThrow(
      'No se pudo descargar el archivo. Revisa tu conexión.',
    )
    expect(env.save).not.toHaveBeenCalled()
  })
})
