import 'server-only'
import { revalidatePath } from 'next/cache'

/** Invalida las vistas que muestran citas. Módulo normal: no es una Server Action pública. */
export function revalidateAppointments(appointmentId?: string): void {
  revalidatePath('/citas')
  revalidatePath('/inicio')
  revalidatePath('/mensajes')
  revalidatePath('/clientes/[id]', 'page')
  if (appointmentId) revalidatePath(`/citas/${appointmentId}`)
}
