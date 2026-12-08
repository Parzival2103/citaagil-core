import { describe, expect, it } from 'vitest'
import type { Tx } from '@/lib/db'
import { MARKERS } from '@/modules/documents/domain/markers'
import { contractSnapshotSchema } from '@/modules/documents/domain/snapshot'
import { documentElement } from '@/modules/documents/layouts'
import { buildContractSnapshot } from '@/usecases/document-snapshot'

type Kind = 'BASE' | 'PACKAGE' | 'SERVICE' | 'DISCOUNT'
type Line = [Kind, string, bigint]

const issuedAt = new Date('2026-12-07T18:00:00.000Z')

/** `tx` mínima: solo lo que la foto del contrato lee. */
function txWith(lines: Line[]): Tx {
  const sinSumas = { aggregate: async () => ({ _sum: { amount: null } }) }
  return {
    company: {
      findUniqueOrThrow: async () => ({
        name: 'Salón de Prueba',
        legalName: null,
        taxId: null,
        address: null,
        phone: null,
        email: null,
        primaryColor: '#7A3E9D',
        logoPath: null,
        logoSha256: null,
      }),
    },
    settings: {
      findUniqueOrThrow: async () => ({
        depositRuleType: 'PERCENT',
        depositRuleValue: 3000n,
        settlementDaysBefore: 7,
      }),
    },
    event: {
      findUniqueOrThrow: async () => ({
        status: 'CONFIRMED',
        eventDate: '2027-01-30',
        startLocal: null,
        endLocal: null,
        endsNextDay: false,
        timeZone: 'America/Mexico_City',
        attendees: null,
        type: null,
        cancellationChargeAmount: null,
        customer: { name: 'Ana Ejemplo', phone: '5555550100', email: null },
        venue: { name: 'Salón Jardín', depositRuleType: null, depositRuleValue: null },
        seller: { name: 'Vendedora' },
        lines: lines.map(([kind, description, cents]) => ({
          kind,
          description,
          quantity: 1,
          unitAmount: cents,
          amount: cents,
        })),
      }),
    },
    payment: { ...sinSumas, findMany: async () => [] },
    refund: sinSumas,
  } as unknown as Tx
}

async function contract(lines: Line[]) {
  const snapshot = await buildContractSnapshot(
    txWith(lines),
    { eventId: 'e1', supersedes: null },
    issuedAt,
    2,
  )
  return contractSnapshotSchema.parse(snapshot)
}

/** Textos del PDF, expandiendo los componentes del layout. */
function texts(node: unknown, out: string[] = []): string[] {
  if (typeof node === 'string') out.push(node)
  else if (Array.isArray(node)) node.forEach((n) => texts(n, out))
  else if (typeof node === 'object' && node !== null) {
    const el = node as { type: unknown; props?: { children?: unknown } }
    texts(
      typeof el.type === 'function'
        ? (el.type as (p: unknown) => unknown)(el.props ?? {})
        : el.props?.children,
      out,
    )
  }
  return out
}

async function extrasBlock(lines: Line[]) {
  const snapshot = await contract(lines)
  const ctx = { snapshot, folio: 'C-000001' }
  const pdf = texts(
    documentElement({
      kind: 'CONTRACT',
      layoutVersion: 2,
      snapshot,
      folio: ctx.folio,
      templateBody: '{{bloque:extras}}',
      templateData: { titulo: 'Contrato' },
      issuedAt,
      logoPath: null,
    }),
  )
  return {
    pdf,
    paquete: MARKERS['saldo.paquete']!(ctx),
    extras: MARKERS['saldo.extras']!(ctx),
  }
}

describe('«Importe libre» en los extras del contrato (DCM-RN-26)', () => {
  it('con paquete, el importe libre sale en la tabla de extras y suma en extras', async () => {
    const r = await extrasBlock([
      ['PACKAGE', 'Paquete Plata', 500_000n],
      ['SERVICE', 'Mesa de dulces', 200_000n],
      ['BASE', 'Hora adicional', 150_000n],
    ])
    expect(r.pdf).toContain('Hora adicional')
    expect(r.pdf).toContain('Mesa de dulces')
    expect(r.pdf).not.toContain('Paquete Plata')
    expect(r.paquete).toBe('$5,000.00')
    expect(r.extras).toBe('$3,500.00')
  })

  it('sin paquete, el importe libre sigue siendo la renta base', async () => {
    const r = await extrasBlock([
      ['BASE', 'Renta del salón', 1_000_000n],
      ['SERVICE', 'Mesa de dulces', 200_000n],
    ])
    expect(r.pdf).not.toContain('Renta del salón')
    expect(r.paquete).toBe('$10,000.00')
    expect(r.extras).toBe('$2,000.00')
  })
})
