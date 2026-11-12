import { describe, expect, it } from 'vitest'
import { weekdayIndex } from '@/lib/calendar-format'
import { localToInstant } from '@/lib/time'
import { estadosDelDia, sugerir } from '@/modules/scheduling/domain/sugerencias'

const TZ = 'America/Tijuana'
const at = (d: string, t: string) => localToInstant(d, t, TZ)

describe('weekdayIndex', () => {
  it('2026-11-07 es sábado (6) y 2026-11-08 domingo (0)', () => {
    expect(weekdayIndex('2026-11-07')).toBe(6)
    expect(weekdayIndex('2026-11-08')).toBe(0)
  })
})

describe('estadosDelDia', () => {
  it('día completo: el evento ocupa su fecha y su limpieza no ocupa el día siguiente', () => {
    const m = estadosDelDia({
      modo: 'FULL_DAY',
      desde: '2026-11-01',
      hasta: '2026-11-30',
      timeZone: TZ,
      eventos: [{ eventDate: '2026-11-14' }],
      periodos: [
        { kind: 'EVENT', start: at('2026-11-14', '00:00'), end: at('2026-11-15', '02:00') },
      ],
    })
    expect(m.get('2026-11-14')).toBe('ocupado')
    expect(m.has('2026-11-15')).toBe(false)
  })
  it('día completo: un bloqueo de unas horas ocupa los días que toca', () => {
    const m = estadosDelDia({
      modo: 'FULL_DAY',
      desde: '2026-11-01',
      hasta: '2026-11-30',
      timeZone: TZ,
      eventos: [],
      periodos: [
        { kind: 'ADMIN_BLOCK', start: at('2026-11-20', '09:00'), end: at('2026-11-20', '12:00') },
      ],
    })
    expect(m.get('2026-11-20')).toBe('ocupado')
  })
  it('por horario: parcial si cubre parte, ocupado si cubre todo el día local', () => {
    const m = estadosDelDia({
      modo: 'TIME_RANGE',
      desde: '2026-11-01',
      hasta: '2026-11-30',
      timeZone: TZ,
      eventos: [{ eventDate: '2026-11-14' }],
      periodos: [
        { kind: 'EVENT', start: at('2026-11-14', '14:00'), end: at('2026-11-15', '01:00') },
        { kind: 'ADMIN_BLOCK', start: at('2026-11-21', '00:00'), end: at('2026-11-22', '00:00') },
      ],
    })
    expect(m.get('2026-11-14')).toBe('parcial')
    expect(m.get('2026-11-15')).toBe('parcial')
    expect(m.get('2026-11-21')).toBe('ocupado')
  })
})

describe('sugerir', () => {
  const vsd = [5, 6, 0]
  it('disponible no sugiere', () => {
    expect(
      sugerir({
        fecha: '2026-11-14',
        hoy: '2026-11-07',
        estados: new Map(),
        dias: vsd,
        cantidad: 5,
        semanas: 4,
      }),
    ).toEqual({ estado: 'disponible', sugerencias: [] })
  })
  it('ocupado: libres de vie-sáb-dom por cercanía, empate al anterior, nunca antes de hoy', () => {
    const estados = new Map([
      ['2026-11-14', 'ocupado' as const],
      ['2026-11-13', 'ocupado' as const],
    ])
    const r = sugerir({
      fecha: '2026-11-14',
      hoy: '2026-11-07',
      estados,
      dias: vsd,
      cantidad: 5,
      semanas: 4,
    })
    expect(r.estado).toBe('ocupado')
    expect(r.sugerencias).toEqual([
      '2026-11-15',
      '2026-11-08',
      '2026-11-20',
      '2026-11-07',
      '2026-11-21',
    ])
  })
  it('sin candidatos devuelve vacío', () => {
    const estados = new Map<string, 'ocupado'>()
    for (let d = 1; d <= 30; d += 1) estados.set(`2026-11-${String(d).padStart(2, '0')}`, 'ocupado')
    expect(
      sugerir({
        fecha: '2026-11-14',
        hoy: '2026-11-07',
        estados,
        dias: vsd,
        cantidad: 5,
        semanas: 1,
      }).sugerencias,
    ).toEqual([])
  })
})
