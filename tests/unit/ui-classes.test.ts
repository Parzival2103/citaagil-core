import { describe, expect, it } from 'vitest'
import { buttonVariants } from '@/components/ui/button'
import { controlClass } from '@/components/ui/field'

describe('clases de interfaz', () => {
  it.each(['default', 'sm', 'icon'] as const)(
    'el botón %s mide al menos 44 px y no anula el foco',
    (size) => {
      const cls = buttonVariants({ size })
      expect(cls).toMatch(/\b(min-h-11|size-11)\b/)
      expect(cls).not.toMatch(/\bh-(6|7|8|9)\b/)
      expect(cls).not.toMatch(/\boutline-none\b/)
    },
  )

  it('el control usa el borde de control y 44 px', () => {
    expect(controlClass).toContain('border-border-control')
    expect(controlClass).toContain('min-h-11')
  })

  it('opción A (contorno suave): esquinas redondas, borde de 1.5 px y anillo de foco', () => {
    expect(controlClass).toContain('rounded-control')
    expect(controlClass).toContain('border-[1.5px]')
    expect(controlClass).toContain('focus-visible:border-primary-on-page')
    expect(controlClass).toMatch(/focus-visible:ring-\[3px\]/)
  })

  it('el error y el deshabilitado se distinguen sin depender solo del color', () => {
    expect(controlClass).toContain('aria-invalid:border-destructive')
    expect(controlClass).toMatch(/aria-invalid:ring-/)
    expect(controlClass).toContain('disabled:bg-muted')
    expect(controlClass).toContain('disabled:cursor-not-allowed')
  })
})

describe('buttonVariants', () => {
  it('outline no conserva el borde transparente del base (enlaces sin cn)', () => {
    const classes = buttonVariants({ variant: 'outline' }).split(' ')
    expect(classes).toContain('border-border-control')
    expect(classes).not.toContain('border-transparent')
  })
})
