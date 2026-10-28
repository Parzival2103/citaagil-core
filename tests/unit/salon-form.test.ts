import { describe, expect, it } from 'vitest'
import { depositFromForm, shiftsFromForm } from '@/app/(app)/(v0)/configuracion/salones/parse'

describe('formulario de salón', () => {
  it('el anticipo de la empresa manda null y no undefined', () => {
    const fd = new FormData()
    fd.set('depositChoice', 'company')
    expect(depositFromForm(fd)).toEqual({ depositRuleType: null, depositRuleValue: null })
  })

  it('30 % son 3000 puntos base', () => {
    const fd = new FormData()
    fd.set('depositChoice', 'PERCENT')
    fd.set('depositPercent', '30')
    expect(depositFromForm(fd)).toEqual({ depositRuleType: 'PERCENT', depositRuleValue: '3000' })
  })

  it('arma los turnos y marca el que cruza la medianoche', () => {
    const fd = new FormData()
    fd.append('shiftName', 'Matutino')
    fd.append('shiftStart', '09:00')
    fd.append('shiftEnd', '15:00')
    fd.append('shiftName', 'Nocturno')
    fd.append('shiftStart', '19:00')
    fd.append('shiftEnd', '02:00')
    fd.append('shiftNext', '1')
    expect(shiftsFromForm(fd)).toEqual([
      { name: 'Matutino', start: '09:00', end: '15:00', endsNextDay: false },
      { name: 'Nocturno', start: '19:00', end: '02:00', endsNextDay: true },
    ])
  })
})
