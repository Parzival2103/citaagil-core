import { describe, expect, it } from 'vitest'
import { kpiFigureClass } from '@/components/ui/kpi'

describe('cifra de un KPI', () => {
  it('mantiene el tamaño grande en importes cortos y en conteos', () => {
    expect(kpiFigureClass('12')).toBe('text-2xl')
    expect(kpiFigureClass('$999.99')).toBe('text-2xl')
  })

  it('baja la talla sin ocultar dígitos cuando el importe crece', () => {
    expect(kpiFigureClass('$12,500.00')).toBe('text-lg lg:text-2xl')
    expect(kpiFigureClass('$1,250,000.00')).toBe('text-sm sm:text-base lg:text-xl')
    expect(kpiFigureClass('$123,456,789.00')).toBe('text-xs sm:text-sm lg:text-base')
  })
})
