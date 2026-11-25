import { describe, expect, it } from 'vitest'
import {
  ALFA_MIN_TEXTO,
  ALFA_TEXTO,
  CONTRASTE_MIN,
  VELO_MOVIL,
  VELO_SM,
  contrasteBlancoSobreBlanco,
} from './velo'

describe('velo de la portada (D-25, CA-26)', () => {
  it('sin velo el blanco sobre blanco no se lee y con negro pleno sí', () => {
    expect(contrasteBlancoSobreBlanco(0)).toBeCloseTo(1, 2)
    expect(contrasteBlancoSobreBlanco(1)).toBeCloseTo(21, 0)
  })

  it('el alfa mínimo da justo 4.5:1 sobre la foto más clara posible (blanco puro)', () => {
    expect(contrasteBlancoSobreBlanco(ALFA_MIN_TEXTO)).toBeGreaterThanOrEqual(CONTRASTE_MIN)
    expect(contrasteBlancoSobreBlanco(ALFA_MIN_TEXTO - 0.01)).toBeLessThan(CONTRASTE_MIN)
  })

  it('el plató bajo el texto cumple el mínimo', () => {
    expect(ALFA_TEXTO).toBeGreaterThanOrEqual(ALFA_MIN_TEXTO)
  })

  it('móvil mantiene el degradado vertical de ancho completo con el plató bajo el texto', () => {
    expect(VELO_MOVIL).toContain('bg-gradient-to-b')
    expect(VELO_MOVIL).toContain(`from-black/${Math.round(ALFA_TEXTO * 100)}`)
    expect(VELO_MOVIL).toContain('sm:hidden')
  })

  it('desde sm el velo es radial, anclado abajo a la izquierda, con el plató en el texto', () => {
    expect(VELO_SM).toContain('max-sm:hidden')
    expect(VELO_SM).toContain('at_0%_100%')
    expect(VELO_SM).toContain(`rgb(0_0_0/${ALFA_TEXTO})`)
  })
})
