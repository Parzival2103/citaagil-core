import { expect, it } from 'vitest'
import { srcsetFoto } from '@/components/landing/foto'

it('srcset con 800 y 1600 y tamaño fijo', () => {
  expect(srcsetFoto({ id: 'ab12ab12ab12ab12', alt: 'x', ancho: 1600, alto: 900 })).toEqual({
    src: '/api/publico/fotos/ab12ab12ab12ab12-1600.webp',
    srcSet:
      '/api/publico/fotos/ab12ab12ab12ab12-800.webp 800w, /api/publico/fotos/ab12ab12ab12ab12-1600.webp 1600w',
    width: 1600,
    height: 900,
  })
})
