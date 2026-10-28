import { describe, expect, it } from 'vitest'
import { shellIdentity } from '@/components/shell/shell-identity'

const palmas = { name: 'Jardín Las Palmas' }
const terraza = { name: 'Terraza Mirador' }

describe('cabecera', () => {
  it('con empresa y varios salones muestra el nombre y cuántos son', () => {
    expect(
      shellIdentity({ companyName: 'Villa Novena Sur', venues: [palmas, terraza] }),
    ).toMatchObject({
      title: 'Villa Novena Sur',
      subtitle: '2 salones',
      mark: 'initials',
      initials: 'VN',
    })
  })

  it('con un solo salón y sin empresa muestra el salón, no un nombre comercial', () => {
    expect(shellIdentity({ companyName: 'Mi empresa', venues: [palmas] })).toEqual({
      title: 'Jardín Las Palmas',
      subtitle: 'Salón de eventos',
      mark: 'initials',
      initials: 'JP',
    })
  })

  it('sin empresa y con varios salones dice Mis salones', () => {
    expect(shellIdentity({ companyName: '  ', venues: [palmas, terraza] })).toEqual({
      title: 'Mis salones',
      subtitle: '2 salones administrados',
      mark: 'venues',
      initials: '',
    })
  })

  it('sin empresa ni salones no inventa un nombre', () => {
    expect(shellIdentity({ companyName: 'Mi empresa', venues: [] })).toMatchObject({
      title: 'Mis salones',
      subtitle: 'Sin salones asignados',
      mark: 'venues',
    })
  })
})
