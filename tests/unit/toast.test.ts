import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CONNECTION_MESSAGE } from '@/app/(app)/submit-failure'
import {
  TOAST_FADE_MS,
  TOAST_MS,
  ToastProvider,
  ToastView,
  createToastController,
  useToast,
  withToast,
} from '@/components/toast'

describe('createToastController', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('muestra el texto y lo quita a los 4 segundos', () => {
    const seen: (string | null)[] = []
    const toasts = createToastController((t) => seen.push(t?.message ?? null))
    toasts.show('Cliente creado.')
    expect(seen.at(-1)).toBe('Cliente creado.')
    vi.advanceTimersByTime(TOAST_MS - 1)
    expect(seen.at(-1)).toBe('Cliente creado.')
    vi.advanceTimersByTime(1)
    expect(seen.at(-1)).toBeNull()
    expect(TOAST_MS).toBe(4000)
  })

  it('un segundo aviso sustituye al primero y cuenta sus propios 4 segundos', () => {
    const seen: (string | null)[] = []
    const toasts = createToastController((t) => seen.push(t?.message ?? null))
    toasts.show('Cliente creado.')
    vi.advanceTimersByTime(3000)
    toasts.show('Perfil guardado')
    expect(seen.at(-1)).toBe('Perfil guardado')
    // El temporizador del primero ya no lo quita.
    vi.advanceTimersByTime(1500)
    expect(seen.at(-1)).toBe('Perfil guardado')
    vi.advanceTimersByTime(TOAST_MS - 1500)
    expect(seen.at(-1)).toBeNull()
  })

  it('el mismo texto otra vez es un aviso nuevo (otro id)', () => {
    const ids: number[] = []
    const toasts = createToastController((t) => {
      if (t) ids.push(t.id)
    })
    toasts.show('Guardado')
    toasts.show('Guardado')
    expect(ids).toHaveLength(2)
    expect(ids[0]).not.toBe(ids[1])
  })

  it('al desmontar se limpian los dos temporizadores', () => {
    const onChange = vi.fn()
    const toasts = createToastController(onChange)
    toasts.show('Guardado')
    expect(vi.getTimerCount()).toBe(2)
    toasts.dispose()
    vi.advanceTimersByTime(TOAST_MS * 2)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('el desvanecido ocupa el final de los 4 segundos: el aviso sigue en pantalla hasta TOAST_MS', () => {
    const seen: ({ message: string; leaving: boolean } | null)[] = []
    const toasts = createToastController((t) =>
      seen.push(t ? { message: t.message, leaving: t.leaving } : null),
    )
    toasts.show('Guardado como borrador')
    expect(seen.at(-1)).toEqual({ message: 'Guardado como borrador', leaving: false })
    vi.advanceTimersByTime(TOAST_MS - TOAST_FADE_MS - 1)
    expect(seen.at(-1)).toEqual({ message: 'Guardado como borrador', leaving: false })
    vi.advanceTimersByTime(1)
    expect(seen.at(-1)).toEqual({ message: 'Guardado como borrador', leaving: true })
    vi.advanceTimersByTime(TOAST_FADE_MS - 1)
    expect(seen.at(-1)).toEqual({ message: 'Guardado como borrador', leaving: true })
    vi.advanceTimersByTime(1)
    expect(seen.at(-1)).toBeNull()
    expect(TOAST_FADE_MS).toBeLessThan(TOAST_MS)
  })

  it('un aviso nuevo en pleno desvanecido reinicia las dos fases', () => {
    const seen: ({ message: string; leaving: boolean } | null)[] = []
    const toasts = createToastController((t) =>
      seen.push(t ? { message: t.message, leaving: t.leaving } : null),
    )
    toasts.show('Primero')
    vi.advanceTimersByTime(TOAST_MS - 100)
    expect(seen.at(-1)).toEqual({ message: 'Primero', leaving: true })
    toasts.show('Segundo')
    expect(seen.at(-1)).toEqual({ message: 'Segundo', leaving: false })
    vi.advanceTimersByTime(TOAST_MS - TOAST_FADE_MS - 1)
    expect(seen.at(-1)).toEqual({ message: 'Segundo', leaving: false })
    vi.advanceTimersByTime(1)
    expect(seen.at(-1)).toEqual({ message: 'Segundo', leaving: true })
    vi.advanceTimersByTime(TOAST_FADE_MS)
    expect(seen.at(-1)).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('ToastView', () => {
  it('delega en el aviso central: región viva, tokens y sin hex', () => {
    const html = renderToStaticMarkup(
      createElement(ToastView, { toast: { id: 1, message: 'Cliente creado.', leaving: false } }),
    )
    expect(html).toContain('role="status"')
    expect(html).toContain('Cliente creado.')
    expect(html).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
  })

  it('sin aviso no pinta texto', () => {
    const html = renderToStaticMarkup(createElement(ToastView, { toast: null }))
    expect(html).not.toContain('<p')
  })
})

describe('ToastProvider y useToast', () => {
  function Caller({ text }: { text: string }) {
    const toast = useToast()
    return createElement('button', { type: 'button', onClick: () => toast(text) }, 'Guardar')
  }

  it('el proveedor pinta a sus hijos y empieza sin aviso', () => {
    const html = renderToStaticMarkup(
      createElement(ToastProvider, null, createElement(Caller, { text: 'Cliente creado.' })),
    )
    expect(html).toContain('Guardar')
    expect(html).not.toContain('Cliente creado.')
  })

  it('fuera del proveedor no revienta: es un aviso que no hace nada', () => {
    function Direct() {
      useToast()('Cliente creado.')
      return null
    }
    expect(() => renderToStaticMarkup(createElement(Direct))).not.toThrow()
  })
})

describe('withToast', () => {
  it('avisa una vez cuando la acción sale bien y devuelve el mismo resultado', async () => {
    const toast = vi.fn()
    const ok = { ok: true as const, data: null }
    const run = withToast(async () => ok, toast, 'Políticas guardadas')
    await expect(run(null, new FormData())).resolves.toBe(ok)
    expect(toast).toHaveBeenCalledTimes(1)
    expect(toast).toHaveBeenCalledWith('Políticas guardadas')
  })

  it('con error no avisa: el error sigue en el formulario', async () => {
    const toast = vi.fn()
    const run = withToast(
      async () => ({
        ok: false as const,
        error: { code: 'VALIDATION', message: 'Falta el nombre' },
      }),
      toast,
      'Guardado',
    )
    await run(null, new FormData())
    expect(toast).not.toHaveBeenCalled()
  })

  it('con una función decide el texto por resultado (un duplicado no es «Cliente creado.»)', async () => {
    const toast = vi.fn()
    type R = { ok: true; data: { kind: 'created' } | { kind: 'duplicate' } }
    let next: R = { ok: true, data: { kind: 'duplicate' } }
    const run = withToast(
      async (): Promise<R> => next,
      toast,
      (r) => (r.ok && r.data.kind === 'created' ? 'Cliente creado.' : null),
    )
    await run(null, new FormData())
    expect(toast).not.toHaveBeenCalled()
    next = { ok: true, data: { kind: 'created' } }
    await run(null, new FormData())
    expect(toast).toHaveBeenCalledWith('Cliente creado.')
  })

  it('si el envío falla (ventana de actualización o red), deja el error en el formulario y no avisa', async () => {
    const toast = vi.fn()
    const run = withToast(
      async (): Promise<{ ok: true; data: null }> => {
        throw new Error('An unexpected response was received from the server.')
      },
      toast,
      'Guardado',
    )
    // Sin servidor, `/api/health` no responde: el mensaje es el de conexión.
    await expect(run(null, new FormData())).resolves.toEqual({
      ok: false,
      error: { code: 'SUBMIT_FAILED', message: CONNECTION_MESSAGE },
    })
    expect(toast).not.toHaveBeenCalled()
  })
})

describe('los guardados ya no pintan su éxito en el formulario', () => {
  const root = path.resolve('src/app')
  function files(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const full = path.join(dir, name)
      return statSync(full).isDirectory() ? files(full) : full.endsWith('.tsx') ? [full] : []
    })
  }
  const sources = files(root).map((file) => ({ file, text: readFileSync(file, 'utf8') }))

  it('ningún FormAlert de éxito ni FormMessage', () => {
    const offenders = sources
      .filter(({ text }) => /tone="success"/.test(text) || /form-message/.test(text))
      .map(({ file }) => path.relative(root, file))
    expect(offenders).toEqual([])
  })

  it('Catálogo no pone «Paquete creado» ni «Servicio creado» en la fila del título', () => {
    const catalog = sources.find(({ file }) => file.endsWith('catalogo/catalog-forms.tsx'))
    expect(catalog).toBeDefined()
    expect(catalog!.text).toContain("'Paquete creado'")
    expect(catalog!.text).toContain("'Servicio creado'")
    expect(catalog!.text).toMatch(/withToast\(createCatalogItemAction/)
    expect(catalog!.text).not.toMatch(/message=\{state\?\.ok \? labels\.created/)
  })
})
