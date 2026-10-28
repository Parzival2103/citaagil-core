import { describe, expect, it } from 'vitest'
import { groupAppointmentNotices } from '@/app/(app)/citas/[id]/notice-groups'

const row = (id: string, templateKey: string, status: string) => ({ id, templateKey, status })

describe('groupAppointmentNotices', () => {
  it('conserva cada registro y no trata dos destinatarios del mismo momento como uno', () => {
    const groups = groupAppointmentNotices([
      row('a', 'appointment.created', 'CANCELLED'),
      row('b', 'appointment.h1', 'CANCELLED'),
      row('c', 'appointment.h1', 'PENDING'),
    ])
    expect(groups.map((group) => group.summary)).toEqual([
      'Al registrar — Cancelado',
      '1 hora antes — 2 registros',
    ])
    expect(groups[1]?.items.map((item) => item.id)).toEqual(['b', 'c'])
  })

  it('si varios del mismo momento comparten estado, el resumen dice cuántos y cuál', () => {
    const groups = groupAppointmentNotices([
      row('s', 'appointment.m30', 'CANCELLED'),
      row('t', 'appointment.m30', 'CANCELLED'),
    ])
    expect(groups[0]?.summary).toBe('30 minutos antes — 2 registros · Cancelado')
    expect(groups[0]?.items).toHaveLength(2)
  })
})
