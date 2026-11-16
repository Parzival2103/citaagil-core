/** Un día en milisegundos: ventana en la que un aviso incierto aún puede reintentarse con la misma clave (§8.1). */
export const RETRY_WINDOW_MS = 24 * 3_600_000

export type MessageActionState = {
  /** «Reintentar» tiene sentido (el servidor no lo rechazará por estado ni por versión). */
  retry: boolean
  /** «Reenviar como nuevo» tiene sentido. */
  resend: boolean
  /** Pista corta cuando una acción que se esperaría no está disponible. */
  hint: string | null
}

/**
 * Qué acciones ofrecer en un aviso, con las mismas reglas que `retryMessage`/`reconcileMessage`
 * para no ofrecer lo que el servidor rechazará. «Confirmar enviado» no depende de esto: siempre
 * está disponible para un `UNCERTAIN`.
 */
export function messageActionState(
  m: {
    status: string
    firstAttemptAt: Date | null
    scheduleVersion: number
    appointment: { status: string; scheduleVersion: number }
  },
  now: Date,
  /** El proveedor activo acepta reintentar con la misma clave sin duplicar (`provider.idempotent`). */
  providerIdempotent: boolean,
): MessageActionState {
  const failed = m.status === 'FAILED' || m.status === 'FAILED_PROVIDER'
  const uncertain = m.status === 'UNCERTAIN'
  if (!failed && !uncertain) return { retry: false, resend: false, hint: null }
  if (m.appointment.status !== 'SCHEDULED') {
    return {
      retry: false,
      resend: false,
      hint: 'La cita ya no está programada: el aviso no se puede reenviar.',
    }
  }
  if (m.appointment.scheduleVersion !== m.scheduleVersion) {
    return {
      retry: false,
      resend: false,
      hint: 'La cita cambió de hora: este aviso ya no se puede reenviar.',
    }
  }
  if (failed) return { retry: true, resend: false, hint: null }
  // Sin Idempotency-Key (Green API) reenviar con la misma clave duplica: solo «reenviar como nuevo».
  if (!providerIdempotent) return { retry: false, resend: true, hint: null }
  const inWindow =
    m.firstAttemptAt !== null && now.getTime() - m.firstAttemptAt.getTime() < RETRY_WINDOW_MS
  return {
    retry: inWindow,
    resend: true,
    hint: inWindow ? null : 'Pasaron más de 24 h: usa «Reenviar como nuevo».',
  }
}
