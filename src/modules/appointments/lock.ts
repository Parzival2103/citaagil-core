import type { Appointment } from '@/generated/prisma/client'
import type { Tx } from '@/lib/db'
import { ConflictError, NotFoundError } from '@/lib/errors'

/**
 * §5.4: las citas se serializan por vendedor con advisory lock de transacción. Varios vendedores,
 * en orden ascendente de id (no hay interbloqueo entre dos cambios de vendedor cruzados).
 */
export async function lockSellers(tx: Tx, sellerIds: readonly string[]): Promise<void> {
  for (const id of [...new Set(sellerIds)].sort()) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`appointment-seller:${id}`}::text))`
  }
}

/** Candado de la fila, después del advisory lock del vendedor. */
export async function lockAppointment(tx: Tx, id: string): Promise<Appointment> {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM appointments WHERE id = ${id} FOR UPDATE`
  if (rows.length === 0) throw new NotFoundError('Cita')
  return tx.appointment.findUniqueOrThrow({ where: { id } })
}

export function appointmentChanged(): ConflictError {
  return new ConflictError(
    'APPOINTMENT_CHANGED',
    'La cita cambió mientras la editabas. Recarga la página e inténtalo de nuevo.',
  )
}
