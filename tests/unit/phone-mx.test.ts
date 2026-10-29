import { describe, expect, it } from 'vitest'
import { ValidationError } from '@/lib/errors'
import { setPhoneSchema } from '@/modules/auth-access/schemas'
import { scheduleAppointmentSchema } from '@/modules/appointments/schemas'
import { customerInputSchema } from '@/modules/customers/schemas'
import { newCustomerSchema } from '@/modules/events/schemas'
import { formatMxPhone, normalizeMxPhone, samePhone, tryNormalizeMxPhone } from '@/lib/phone-mx'

describe('teléfono de México', () => {
  it('guarda 10 dígitos desde la máscara, la lada 52 y el 01', () => {
    expect(normalizeMxPhone('(664) 123-4567')).toBe('6641234567')
    expect(normalizeMxPhone('+52 664 123 4567')).toBe('6641234567')
    expect(normalizeMxPhone('01 664 123 4567')).toBe('6641234567')
    expect(normalizeMxPhone('5216641234567')).toBe('6641234567')
  })

  it('acepta las formas habituales de escribirlo', () => {
    expect(normalizeMxPhone('6641234567')).toBe('6641234567')
    expect(normalizeMxPhone('  664-123-4567  ')).toBe('6641234567')
    expect(normalizeMxPhone('664.123.4567')).toBe('6641234567')
    expect(normalizeMxPhone('526641234567')).toBe('6641234567')
    expect(normalizeMxPhone('016641234567')).toBe('6641234567')
    expect(normalizeMxPhone('+521 664 123 4567')).toBe('6641234567')
    expect(normalizeMxPhone('+52 1 (664) 123-4567')).toBe('6641234567')
  })

  it('rechaza un número de Estados Unidos', () => {
    expect(() => normalizeMxPhone('+1 664 123 4567')).toThrow(ValidationError)
    expect(() => normalizeMxPhone('16641234567')).toThrow(ValidationError)
  })

  it('rechaza cualquier otro largo, vacío y letras', () => {
    for (const bad of [
      '',
      '   ',
      '664123456', // 9
      '66412345678', // 11
      '6641234567890', // 13 sin 521
      '+53 664 123 4567', // 12 con otra lada
      '0266412345678', // 13 sin 521
      '664 123 45ab',
      'abc6641234567',
      '664-123-4567 ext 5',
      '6641234567+',
      '664+1234567',
    ]) {
      expect(() => normalizeMxPhone(bad), bad).toThrow(ValidationError)
    }
  })

  it('el error lleva el mensaje y el campo de siempre', () => {
    try {
      normalizeMxPhone('123')
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(ValidationError)
      expect((e as ValidationError).message).toBe('Teléfono a 10 dígitos')
      expect((e as ValidationError).field).toBe('phone')
    }
  })

  it('muestra la máscara', () => {
    expect(formatMxPhone('6641234567')).toBe('(664) 123-4567')
  })

  it('formatMxPhone deja igual lo que no son 10 dígitos', () => {
    expect(formatMxPhone('664123')).toBe('664123')
    expect(formatMxPhone('+52 664 123 4567')).toBe('+52 664 123 4567')
    expect(formatMxPhone('')).toBe('')
  })

  it('tryNormalizeMxPhone devuelve null en vez de lanzar', () => {
    expect(tryNormalizeMxPhone('+52 664 123 4567')).toBe('6641234567')
    expect(tryNormalizeMxPhone('+1 664 123 4567')).toBeNull()
  })

  it('samePhone compara por los 10 dígitos', () => {
    expect(samePhone('(664) 123-4567', '6641234567')).toBe(true)
    expect(samePhone('+52 664 123 4567', '(664) 123-4567')).toBe(true)
    expect(samePhone('6641234568', '6641234567')).toBe(false)
    expect(samePhone('123', '123')).toBe(false)
    expect(samePhone('6641234567', null)).toBe(false)
  })
})

describe('teléfono en los esquemas', () => {
  it('cliente, reserva, cita y perfil entregan 10 dígitos; el mensaje y la ruta no cambian', () => {
    const customer = customerInputSchema.parse({ name: 'Ana Ruiz', phone: ' +52 (664) 123-4567 ' })
    expect(customer.phone).toBe('6641234567')
    expect(newCustomerSchema.parse({ name: 'Ana Ruiz', phone: '01 664 123 4567' }).phone).toBe(
      '6641234567',
    )
    const bad = customerInputSchema.safeParse({ name: 'Ana Ruiz', phone: '+1 664 123 4567' })
    expect(bad.success).toBe(false)
    if (!bad.success) {
      expect(bad.error.issues[0]?.message).toBe('Teléfono a 10 dígitos')
      expect(bad.error.issues[0]?.path).toEqual(['phone'])
    }
    const appt = scheduleAppointmentSchema.safeParse({
      idempotencyKey: crypto.randomUUID(),
      newCustomer: { name: 'Ana Ruiz', phone: '5216641234567' },
      kind: 'CALL',
      date: '2030-11-21',
      time: '10:00',
    })
    expect(appt.success && appt.data.newCustomer?.phone).toBe('6641234567')
  })

  it('el teléfono del perfil vacío sigue vacío (lo borra) y el escrito se normaliza', () => {
    expect(setPhoneSchema.parse({ userId: 'u', phone: '' }).phone).toBe('')
    expect(setPhoneSchema.parse({ userId: 'u', phone: '+52 664 123 4567' }).phone).toBe(
      '6641234567',
    )
    expect(setPhoneSchema.safeParse({ userId: 'u', phone: '+1 664 123 4567' }).success).toBe(false)
    expect(setPhoneSchema.safeParse({ userId: 'u', phone: '123' }).success).toBe(false)
  })
})
