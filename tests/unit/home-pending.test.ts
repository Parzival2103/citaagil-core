import { describe, expect, it } from 'vitest'
import { describeHomePendings } from '@/app/(app)/(v0)/inicio/pending'

const apartado = { id: 'e-hold', customerName: 'Ana', eventDate: '2030-03-16' as const }
const anticipo = { id: 'e-short', customerName: 'Luis', eventDate: '2030-04-02' as const }
const documento = {
  id: 'd-1',
  kind: 'RECEIPT' as const,
  eventId: 'e-doc',
  customerName: 'Mara',
  eventDate: '2030-05-09' as const,
}

describe('describeHomePendings', () => {
  it('listas vacías no agregan avisos', () => {
    expect(
      describeHomePendings({
        apartadosConAbono: [],
        anticiposCortos: [],
        documentosFallidos: [],
      }),
    ).toEqual([])
  })

  it('arma apartado, anticipo corto y documento fallido, en ese orden', () => {
    expect(
      describeHomePendings({
        apartadosConAbono: [apartado],
        anticiposCortos: [anticipo],
        documentosFallidos: [documento],
      }),
    ).toEqual([
      {
        id: 'apartado-vencido:e-hold',
        title: 'Apartado vencido con abono',
        detail: 'Ana · 16 mar',
        person: 'Ana',
        when: '16 mar',
        href: '/eventos/e-hold',
        tone: 'danger',
      },
      {
        id: 'anticipo-insuficiente:e-short',
        title: 'Confirmado con anticipo insuficiente',
        detail: 'Luis · 2 abr',
        person: 'Luis',
        when: '2 abr',
        href: '/eventos/e-short',
        tone: 'warning',
      },
      {
        id: 'documento-fallido:d-1',
        title: 'No se pudo generar',
        detail: 'Recibo · Mara · 9 may',
        person: 'Mara',
        when: '9 may',
        context: 'Recibo',
        href: '/eventos/e-doc?tab=documentos',
        tone: 'warning',
      },
    ])
  })
})
