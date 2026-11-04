import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import { instantToLocal, startOfLocalDay } from '@/lib/time'
import { buildExport } from '@/modules/reports/export'
import { reportsQueries } from '@/modules/reports/queries'
import { registerExpense } from '@/usecases/register-expense'
import { registerPayment } from '@/usecases/register-payment'
import {
  TZ,
  adminOf,
  owner,
  resetScheduling,
  seedEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const k = () => randomUUID()

const oct = {
  from: '2026-10-01',
  to: '2026-10-31',
  today: '2026-10-26',
  timeZone: TZ,
} as const

const nov = {
  from: '2026-11-01',
  to: '2026-11-30',
  today: '2026-10-26',
  timeZone: TZ,
} as const

/** El `;` dentro de comillas no parte la celda; `""` es una comilla escapada. */
function csvRows(body: string): string[][] {
  const text = body.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          current += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        current += ch
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
      continue
    }
    if (ch === ';') {
      row.push(current)
      current = ''
      continue
    }
    if (ch === '\r' && text[i + 1] === '\n') {
      row.push(current)
      rows.push(row)
      row = []
      current = ''
      i++
      continue
    }
    current += ch
  }
  if (current.length > 0 || row.length > 0) {
    row.push(current)
    rows.push(row)
  }
  const last = rows[rows.length - 1]
  if (last?.length === 1 && last[0] === '') rows.pop()
  return rows
}

describe('buildExport', { concurrent: false }, () => {
  let venueId: string

  beforeEach(async () => {
    await resetScheduling()
    const venue = await seedVenue()
    venueId = venue.id
    const event = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2026-11-20' })
    await prisma.eventLine.create({
      data: {
        eventId: event.id,
        kind: 'BASE',
        description: 'Renta',
        unitAmount: 1_500_000n,
        amount: 1_500_000n,
      },
    })
    await registerPayment(owner, event.id, {
      idempotencyKey: k(),
      amount: '2000.00',
      method: 'CASH',
      paidOn: '2026-10-15',
    })
    await registerExpense(owner, {
      idempotencyKey: k(),
      amount: '300',
      category: 'ADVERTISING',
      method: 'TRANSFER',
      concept: 'Anuncios',
      spentOn: '2026-10-20',
    })
  })

  it('la venta de noviembre trae el contratado y no el abono de octubre', async () => {
    const file = await buildExport(owner, 'venta-contratada', nov)
    expect(file.filename).toBe('venta-contratada-2026-11.csv')
    expect(file.body.startsWith('\uFEFF')).toBe(true)
    expect(file.body).toContain('15000,00')
    expect(file.body).not.toContain('2000,00')
    expect(csvRows(file.body)[0]).toEqual(['fecha', 'salón', 'cliente', 'vendedor', 'contratado'])
  })

  it('cita el cliente cuando el nombre trae punto y coma y empieza como fórmula', async () => {
    const event = await prisma.event.findFirstOrThrow({
      where: { status: 'CONFIRMED', eventDate: '2026-11-20' },
    })
    await prisma.customer.update({
      where: { id: event.customerId },
      data: { name: '=1+1;Ana' },
    })

    const file = await buildExport(owner, 'venta-contratada', nov)
    const rows = csvRows(file.body)
    expect(file.body).toContain('"\'=1+1;Ana"')
    expect(rows).toHaveLength(2)
    expect(rows[1]).toHaveLength(5)
    expect(rows[1]?.[2]).toBe("'=1+1;Ana")
    expect(rows[1]?.[4]).toBe('15000,00')
  })

  it('el flujo de octubre separa el abono y el gasto, y el neto coincide con el total', async () => {
    const flujo = await buildExport(owner, 'flujo', oct)
    const rows = csvRows(flujo.body)
    expect(rows[0]).toEqual(['método', 'entradas', 'salidas', 'neto'])
    expect(rows.find((row) => row[0] === 'Efectivo')).toEqual([
      'Efectivo',
      '2000,00',
      '0,00',
      '2000,00',
    ])
    expect(rows.find((row) => row[0] === 'Transferencia')).toEqual([
      'Transferencia',
      '0,00',
      '300,00',
      '-300,00',
    ])
    const total = rows.find((row) => row[0] === 'Total')
    expect(total).toBeDefined()

    const neto = await buildExport(owner, 'flujo-neto', oct)
    expect(csvRows(neto.body)[1]).toEqual(total!.slice(1))
  })

  it('los movimientos de octubre marcan el gasto general y la fecha de captura', async () => {
    const file = await buildExport(owner, 'movimientos', oct)
    const moves = await reportsQueries.movements(owner, {
      from: startOfLocalDay(oct.from, TZ),
      to: startOfLocalDay('2026-11-01', TZ),
    })
    const expense = moves.find((row) => row.venueId === null)
    expect(expense).toBeDefined()
    const captured = instantToLocal(expense!.recordedAt, TZ).date
    const rows = csvRows(file.body)
    expect(rows[0]).toEqual([
      'fecha efectiva',
      'fecha de captura',
      'tipo',
      'método',
      'importe',
      'salón',
      'detalle',
    ])
    const general = rows.find((row) => row[5] === 'General')
    expect(general?.[1]).toBe(captured)
    expect(general?.[6]).toBe('Anuncios')
  })

  it('el pendiente no exige rango y usa el día de hoy en el nombre', async () => {
    const file = await buildExport(owner, 'pendiente', { today: '2026-10-26', timeZone: TZ })
    expect(file.filename).toBe('pendiente-2026-10-26.csv')
    expect(file.body.startsWith('\uFEFF')).toBe(true)
  })

  it('el vendedor y un salón ajeno no exportan, y el admin no ve el gasto general', async () => {
    await expect(buildExport(sellerOf(venueId), 'flujo', oct)).rejects.toBeInstanceOf(
      ForbiddenError,
    )

    const other = await seedVenue({ name: 'Salón Norte' })
    await expect(
      buildExport(adminOf(other.id), 'flujo', { ...oct, venueId: venueId }),
    ).rejects.toBeInstanceOf(ForbiddenError)

    const own = await buildExport(adminOf(venueId), 'flujo', oct)
    expect(own.body).not.toContain('General')
    expect(own.body).not.toContain('300,00')
    expect(csvRows(own.body).find((row) => row[0] === 'Efectivo')?.[1]).toBe('2000,00')
  })

  it('un rango al revés responde 400', async () => {
    await expect(
      buildExport(owner, 'flujo', { ...oct, from: '2026-11-01', to: '2026-10-01' }),
    ).rejects.toMatchObject({ status: 400, message: 'Indica un rango de fechas válido' })
  })

  it('un slug desconocido no existe', async () => {
    await expect(buildExport(owner, 'no-existe', oct)).rejects.toBeInstanceOf(NotFoundError)
  })
})
