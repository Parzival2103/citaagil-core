import { describe, expect, it } from 'vitest'
import { checkProblems } from '@/cli/commands/check'

describe('checkProblems', () => {
  it('sin pendientes no hay problemas', () => {
    expect(checkProblems({ dlq: 0, uncertainOld: 0, documentsBad: 0 })).toEqual([])
  })
  it('cada conteo nombra su problema', () => {
    expect(checkProblems({ dlq: 2, uncertainOld: 1, documentsBad: 3 })).toEqual([
      '2 avisos en la cola de fallidos (reminders.dlq)',
      '1 aviso de WhatsApp en «incierto» por más de 24 h',
      '3 documentos en FAILED o MISSING',
    ])
  })
})
