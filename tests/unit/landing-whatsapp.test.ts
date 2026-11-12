import { describe, expect, it } from 'vitest'
import {
  enlaceWhatsapp,
  MENSAJE_POR_DEFECTO,
  mensajeWhatsapp,
} from '@/modules/landing/domain/whatsapp'

describe('WhatsApp', () => {
  it('tramos con marcador sin valor se quitan enteros', () => {
    expect(mensajeWhatsapp(null, {})).toBe('Hola, me gustaría información.')
    expect(mensajeWhatsapp(null, { salon: 'Jardín', fecha: 'sábado 14 de noviembre' })).toBe(
      'Hola, me gustaría información sobre Jardín para el sábado 14 de noviembre.',
    )
    expect(mensajeWhatsapp('Quiero el {paquete}, {fecha}', { paquete: '50 personas' })).toBe(
      'Quiero el 50 personas, ',
    )
  })
  it('el enlace lleva 52 y el texto codificado', () => {
    expect(enlaceWhatsapp('6641234567', 'Hola & adiós')).toBe(
      'https://wa.me/526641234567?text=Hola%20%26%20adi%C3%B3s',
    )
  })
  it('el mensaje por defecto existe', () => {
    expect(MENSAJE_POR_DEFECTO).toContain('{fecha}')
  })
})
