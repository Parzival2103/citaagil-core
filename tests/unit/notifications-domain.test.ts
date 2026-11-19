import { describe, expect, it } from 'vitest'
import { localToInstant } from '@/lib/time'
import { normalizeWhatsAppRecipient } from '@/modules/notifications/domain/phone'
import {
  planMessages,
  REMINDER_KEYS,
  RESCHEDULE_KEYS,
} from '@/modules/notifications/domain/schedule'
import {
  MESSAGE_TEMPLATE_DEFAULTS,
  renderTemplate,
  SAMPLE_VALUES,
  TEMPLATE_KEYS,
  templateValues,
  unknownVariables,
} from '@/modules/notifications/domain/templates'

const TZ = 'America/Tijuana'
const enabled = (recipients: 'STAFF' | 'CUSTOMER' | 'BOTH' = 'STAFF') =>
  TEMPLATE_KEYS.map((key) => ({ key, recipients, enabled: true }))

describe('horas de los avisos (§8.1, CA-7)', () => {
  const now = new Date('2030-01-10T15:00:00Z')

  it('cita a 3 h: created ahora, h1 −60, m30 −30, start al inicio; ninguno tarde', () => {
    const startsAt = new Date('2030-01-10T18:00:00Z')
    const planned = planMessages({ keys: REMINDER_KEYS, templates: enabled(), startsAt, now })
    expect(
      planned.map((p) => [p.templateKey, p.recipientRole, p.scheduledFor.toISOString(), p.tooLate]),
    ).toEqual([
      ['appointment.created', 'STAFF', '2030-01-10T15:00:00.000Z', false],
      ['appointment.h1', 'STAFF', '2030-01-10T17:00:00.000Z', false],
      ['appointment.m30', 'STAFF', '2030-01-10T17:30:00.000Z', false],
      ['appointment.start', 'STAFF', '2030-01-10T18:00:00.000Z', false],
    ])
  })

  it('cita a 20 min: h1 y m30 nacen tarde; created y start no', () => {
    const startsAt = new Date('2030-01-10T15:20:00Z')
    const late = planMessages({ keys: REMINDER_KEYS, templates: enabled(), startsAt, now })
      .filter((p) => p.tooLate)
      .map((p) => p.templateKey)
    expect(late).toEqual(['appointment.h1', 'appointment.m30'])
  })

  it('BOTH crea STAFF y CUSTOMER; deshabilitada no crea nada', () => {
    const startsAt = new Date('2030-01-10T18:00:00Z')
    const templates = TEMPLATE_KEYS.map((key) => ({
      key,
      recipients: 'BOTH' as const,
      enabled: key !== 'appointment.m30',
    }))
    const planned = planMessages({ keys: REMINDER_KEYS, templates, startsAt, now })
    expect(planned).toHaveLength(6)
    expect(planned.some((p) => p.templateKey === 'appointment.m30')).toBe(false)
  })

  it('reprogramar crea h1, m30, start y rescheduled inmediato; no repite created (D-21)', () => {
    expect(RESCHEDULE_KEYS).toEqual([
      'appointment.h1',
      'appointment.m30',
      'appointment.start',
      'appointment.rescheduled',
    ])
    const startsAt = new Date('2030-01-10T18:00:00Z')
    const r = planMessages({ keys: RESCHEDULE_KEYS, templates: enabled(), startsAt, now })
    expect(r.find((p) => p.templateKey === 'appointment.rescheduled')?.scheduledFor).toEqual(now)
  })
})

describe('destinatario de WhatsApp (decisión 4)', () => {
  it.each([
    ['6645550101', '526645550101'],
    ['664 555 0101', '526645550101'],
    ['(664) 555-0101', '526645550101'],
    ['+52 664 555 0101', '526645550101'],
    ['5216645550101', '5216645550101'],
  ])('%s → %s', (raw, expected) => {
    expect(normalizeWhatsAppRecipient(raw)).toBe(expected)
  })

  it.each([[null], [''], ['12345'], ['14155550101'], ['abcdefghij']])('%s es inválido', (raw) => {
    expect(normalizeWhatsAppRecipient(raw)).toBeNull()
  })
})

describe('plantillas (decisión 13)', () => {
  it('los textos por defecto solo usan variables conocidas', () => {
    for (const body of Object.values(MESSAGE_TEMPLATE_DEFAULTS))
      expect(unknownVariables(body)).toEqual([])
  })

  it('detecta variables desconocidas', () => {
    expect(unknownVariables('Hola {{cliente.nombre}} {{cliente.rfc}} {{ evento.total }}')).toEqual([
      'cliente.rfc',
      'evento.total',
    ])
  })

  it('renderiza con textos de respaldo y en la zona de la cita', () => {
    // 2030-01-10 18:00 UTC = jueves 10 de enero, 10:00 en Tijuana.
    const values = templateValues({
      customerName: 'Ana López',
      customerPhone: '6645550900',
      startsAt: new Date('2030-01-10T18:00:00Z'),
      timeZone: TZ,
      kind: 'CALL',
      venueName: null,
      sellerName: 'Vendedora',
      interestDate: null,
    })
    expect(renderTemplate(MESSAGE_TEMPLATE_DEFAULTS['appointment.created'], values)).toBe(
      [
        'Nueva cita:',
        '',
        '📌 Llamada con Ana López',
        '📞 Tel: (664) 555-0900',
        '🗓️ jueves 10 de enero',
        '🕥 10:00 am',
        '🗺️ sin salón',
        '👤 Atiende: Vendedora',
      ].join('\n'),
    )
    expect(values['evento.fechaInteres']).toBe('sin fecha')
  })

  it('la hora respeta el cambio de horario de Tijuana', () => {
    // 8 de marzo de 2026: Tijuana pasa a UTC−7 a las 02:00.
    const startsAt = localToInstant('2026-03-08', '10:00', TZ)
    const values = templateValues({ ...SAMPLE_INPUT, startsAt })
    expect(values['cita.hora']).toBe('10:00 am')
    expect(values['cita.fecha']).toBe('domingo 8 de marzo')
  })

  it('el teléfono lleva la máscara de México solo si son 10 dígitos; si no, queda como está', () => {
    const phone = (customerPhone: string) =>
      templateValues({ ...SAMPLE_INPUT, customerPhone })['cliente.telefono']
    expect(phone('8116642117')).toBe('(811) 664-2117')
    expect(phone('+1 305 555 0100')).toBe('+1 305 555 0100')
    expect(phone('12345')).toBe('12345')
    expect(phone('')).toBe('')
  })

  it('la hora sale en 12 h con am/pm en minúscula, a cualquier hora del día', () => {
    const at = (time: string) =>
      templateValues({ ...SAMPLE_INPUT, startsAt: localToInstant('2030-01-10', time, TZ) })[
        'cita.hora'
      ]
    expect(at('11:15')).toBe('11:15 am')
    expect(at('17:30')).toBe('5:30 pm')
    expect(at('12:00')).toBe('12:00 pm')
    expect(at('00:05')).toBe('12:05 am')
    expect(at('23:59')).toBe('11:59 pm')
  })

  it('la fecha de interés conserva el año', () => {
    const values = templateValues({ ...SAMPLE_INPUT, interestDate: '2026-12-12' })
    expect(values['evento.fechaInteres']).toBe('sábado 12 de diciembre de 2026')
  })

  it('SAMPLE_VALUES tiene todas las variables', () => {
    expect(renderTemplate('{{cliente.nombre}}|{{salon.nombre}}', SAMPLE_VALUES)).not.toContain('{{')
  })
})

const SAMPLE_INPUT = {
  customerName: 'Ana',
  customerPhone: '6645550900',
  startsAt: new Date(),
  timeZone: TZ,
  kind: 'VISIT' as const,
  venueName: 'Salón Jardín',
  sellerName: 'Vendedora',
  interestDate: '2030-05-01',
}
