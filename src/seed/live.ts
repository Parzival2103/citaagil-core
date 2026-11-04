/**
 * Capa viva: lo que se ve en el tablero hoy o en los próximos días. Pasa por casos de uso reales
 * (`quickCapture`, `quoteEventLine`, `holdEvent`, `registerPayment`, `stagePaymentProof`,
 * `scheduleAppointment`, `sendReminder`) para ejercitar las invariantes vigentes.
 *
 * Nunca escribe fechas pasadas: los casos de uso las rechazan (Hallazgo 22).
 */
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { systemCtx, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { addLocalDays, instantToLocal } from '@/lib/time'
import { eventsService } from '@/modules/events/service'
import { acceptPayment } from '@/usecases/accept-payment'
import { holdEvent } from '@/usecases/hold-event'
import { quickCapture } from '@/usecases/quick-capture'
import { quoteEventLine } from '@/usecases/quote-event-line'
import { registerPayment } from '@/usecases/register-payment'
import { REMINDER_ACTOR, sendReminder } from '@/usecases/send-reminder'
import { stagePaymentProof } from '@/usecases/stage-payment-proof'
import { scheduleAppointment } from '@/usecases/schedule-appointment'
import type { SeedBase } from './base'
import { mxPhone, personName } from './names'
import { createRng } from './rng'

export type SeedLiveProfile = 'smoke' | 'metrics' | 'full'

const key = () => randomUUID()

async function proofOf(ctx: Ctx, tone: { r: number; g: number; b: number }): Promise<string> {
  const png = await sharp({
    create: { width: 48, height: 48, channels: 3, background: tone },
  })
    .png()
    .toBuffer()
  const staged = await stagePaymentProof(ctx, new Uint8Array(png))
  return staged.proofId
}

export async function seedLive(opts: {
  base: SeedBase
  profile: SeedLiveProfile
  password: string
  seed?: number
}): Promise<void> {
  const { base, profile } = opts
  const rng = createRng(opts.seed ?? 1)
  const usedPhones = new Set(
    (await prisma.customer.findMany({ select: { phone: true } })).map((c) => c.phone),
  )
  const newCustomer = (): { name: string; phone: string } => {
    const phone = mxPhone(rng, usedPhones)
    usedPhones.add(phone)
    return { name: personName(rng), phone }
  }
  const today = instantToLocal(new Date(), base.timeZone).date
  const daysAhead = (n: number) => addLocalDays(today, n)
  const sellerA = base.sellers[0]
  const sellerB = base.sellers[1] ?? sellerA
  if (!sellerA || !sellerB) throw new Error('La capa base no tiene vendedores')

  const openEvent = async (
    seller: Ctx,
    data: {
      venueId: string
      date: string
      type: string
      attendees: number
      notes: string
      line: string
      amount: string
    },
  ): Promise<string> => {
    const customer = newCustomer()
    const created = await quickCapture(seller, {
      venueId: data.venueId,
      interestDate: data.date,
      newCustomer: customer,
    })
    if (created.kind !== 'created') throw new Error(`El teléfono de ${customer.name} ya existe`)
    await quoteEventLine(base.owner, created.eventId, {
      kind: 'BASE',
      description: data.line,
      unitAmount: data.amount,
      quantity: 1,
    })
    await eventsService.updateNonMonetary(base.owner, created.eventId, {
      type: data.type,
      attendees: data.attendees,
      notes: data.notes,
    })
    return created.eventId
  }

  // ---- smoke: dos eventos futuros (uno con saldo y otro liquidado) + una cita próxima ----
  const ortega = await openEvent(sellerA, {
    venueId: base.venues.jardinId,
    date: daysAhead(17),
    type: 'Boda',
    attendees: 180,
    notes: 'Boda de Patricia Ortega. Anticipo y un segundo abono en efectivo.',
    line: 'Renta del jardín para la boda',
    amount: '45000',
  })
  const ortegaHold = await holdEvent(sellerA, ortega, {
    idempotencyKey: key(),
    payment: { amount: '13500', method: 'CASH', note: 'Anticipo en efectivo' },
  })
  if (!ortegaHold.payment) throw new Error('La boda Ortega no registró el anticipo')
  await registerPayment(sellerA, ortega, {
    idempotencyKey: key(),
    amount: '10000',
    method: 'CASH',
    note: 'Segundo abono en efectivo',
  })

  const navarro = await openEvent(sellerB, {
    venueId: base.venues.terrazaId,
    date: daysAhead(24),
    type: 'XV años',
    attendees: 120,
    notes: 'XV años de Regina Navarro. El evento ya está liquidado.',
    line: 'Renta de la terraza para los XV años',
    amount: '28000',
  })
  await holdEvent(sellerB, navarro, {
    idempotencyKey: key(),
    startLocal: '16:00',
    endLocal: '23:00',
    payment: { amount: '8400', method: 'CASH', note: 'Anticipo en efectivo' },
  })
  await registerPayment(sellerB, navarro, {
    idempotencyKey: key(),
    amount: '19600',
    method: 'CASH',
    note: 'Liquidación en efectivo',
  })

  await scheduleAppointment(sellerA, {
    idempotencyKey: key(),
    newCustomer: newCustomer(),
    venueId: base.venues.jardinId,
    kind: 'VISIT',
    date: daysAhead(1),
    time: '10:00',
    durationMin: 60,
    notes: 'Cita para ver el jardín y afinar el paquete.',
  })

  if (profile === 'smoke') return

  // ---- metrics: transferencia por revisar, apartado activo y saldo visible (el de Ortega) ----
  const renteria = await openEvent(sellerA, {
    venueId: base.venues.jardinId,
    date: daysAhead(38),
    type: 'Boda',
    attendees: 200,
    notes: 'Boda de Elena Rentería. La transferencia del anticipo sigue por revisar.',
    line: 'Renta del jardín para la boda',
    amount: '52000',
  })
  await holdEvent(sellerA, renteria, { idempotencyKey: key() })
  const pendingProof = await proofOf(sellerA, { r: 180, g: 140, b: 60 })
  await registerPayment(sellerA, renteria, {
    idempotencyKey: key(),
    amount: '15600',
    method: 'TRANSFER',
    reference: 'SPEI 88421',
    note: 'Anticipo por transferencia, pendiente de revisar',
    proofId: pendingProof,
  })

  const salinas = await openEvent(sellerA, {
    venueId: base.venues.jardinId,
    date: daysAhead(45),
    type: 'Boda',
    attendees: 100,
    notes: 'Apartado de la boda de Claudia Salinas. Todavía no hay abono.',
    line: 'Renta del jardín para la boda',
    amount: '32000',
  })
  await holdEvent(sellerA, salinas, { idempotencyKey: key() })

  if (profile === 'metrics') return

  // ---- full: cotizado abandonado, evento liquidado de Andrea y una cita con mensaje fake ----
  await openEvent(sellerA, {
    venueId: base.venues.jardinId,
    date: daysAhead(51),
    type: 'Boda',
    attendees: 150,
    notes: 'Cotización de la boda de Fernanda Méndez. La fecha todavía no está apartada.',
    line: 'Renta del jardín para la boda',
    amount: '38000',
  })

  const calderon = await openEvent(sellerA, {
    venueId: base.venues.jardinId,
    date: daysAhead(12),
    type: 'Cumpleaños',
    attendees: 80,
    notes: 'Cumpleaños de Rosa Calderón. Evento liquidado en efectivo.',
    line: 'Renta del jardín para el cumpleaños',
    amount: '18000',
  })
  const calderonHold = await holdEvent(sellerA, calderon, {
    idempotencyKey: key(),
    payment: { amount: '5400', method: 'CASH', note: 'Anticipo en efectivo' },
  })
  if (!calderonHold.payment) throw new Error('El cumpleaños Calderón no registró el anticipo')
  // La liquidación llega por transferencia: se registra, se revisa y se acepta (comprobante real).
  const acceptedProof = await proofOf(sellerA, { r: 31, g: 77, b: 58 })
  const accepted = await registerPayment(sellerA, calderon, {
    idempotencyKey: key(),
    amount: '12600',
    method: 'TRANSFER',
    reference: 'SPEI 88422',
    note: 'Liquidación por transferencia',
    proofId: acceptedProof,
  })
  await acceptPayment(base.owner, accepted.paymentId, { idempotencyKey: key() })

  const appointment = await scheduleAppointment(sellerB, {
    idempotencyKey: key(),
    newCustomer: newCustomer(),
    venueId: base.venues.terrazaId,
    kind: 'VISIT',
    date: daysAhead(2),
    time: '12:00',
    durationMin: 45,
    notes: 'Cita para revisar la terraza de noche.',
  })
  const pendingMessage = await prisma.outboundMessage.findFirst({
    where: { appointmentId: appointment.appointmentId, status: 'PENDING' },
    orderBy: { scheduledFor: 'asc' },
  })
  if (pendingMessage) {
    await sendReminder(systemCtx(REMINDER_ACTOR), pendingMessage.id, {
      finalAttempt: false,
      manual: true,
    })
  }
}
