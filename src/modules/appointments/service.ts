import type { Prisma } from '@/generated/prisma/client'
import type { Tx } from '@/lib/db'
import { appointmentEnd } from './domain/overlap'

const MAX_DURATION_MS = 480 * 60_000

export const appointmentsService = {
  create(tx: Tx, data: Prisma.AppointmentUncheckedCreateInput) {
    return tx.appointment.create({ data })
  },
  update(tx: Tx, id: string, data: Prisma.AppointmentUncheckedUpdateInput) {
    return tx.appointment.update({ where: { id }, data })
  },
  /** Citas programadas del vendedor que podrían encimarse con `slot` (ventana acotada por 8 h). */
  sellerSchedule(tx: Tx, sellerId: string, slot: { startsAt: Date; durationMin: number }) {
    return tx.appointment.findMany({
      where: {
        sellerId,
        status: 'SCHEDULED',
        startsAt: {
          gt: new Date(slot.startsAt.getTime() - MAX_DURATION_MS),
          lt: appointmentEnd(slot),
        },
      },
      orderBy: { startsAt: 'asc' },
    })
  },
}
