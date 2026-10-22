import { describe, expect, it } from 'vitest'
import { buttonVariants } from '@/components/ui/button'
import { controlClass } from '@/components/ui/field'

describe('clases de interfaz', () => {
  it.each(['default', 'sm', 'icon'] as const)('el botón %s mide al menos 44 px y no anula el foco', (size) => {
    const cls = buttonVariants({ size })
    expect(cls).toMatch(/\b(min-h-11|size-11)\b/)
    expect(cls).not.toMatch(/\bh-(6|7|8|9)\b/)
    expect(cls).not.toMatch(/\boutline-none\b/)
  })

  it('el control usa el borde de control y 44 px', () => {
    expect(controlClass).toContain('border-border-control')
    expect(controlClass).toContain('min-h-11')
  })
})
