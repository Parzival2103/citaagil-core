export const MAINTENANCE_MESSAGE = 'Estamos actualizando Cita Ágil. Inténtalo en unos minutos.'
export const CONNECTION_MESSAGE = 'No se pudo completar. Revisa tu conexión e inténtalo de nuevo.'

/** Tras un envío fallido: si la instalación está en la ventana de actualización, lo dice. */
export async function submitFailureMessage(fetchImpl: typeof fetch = fetch): Promise<string> {
  try {
    const res = await fetchImpl('/api/health', { cache: 'no-store' })
    const body = (await res.json()) as { maintenance?: boolean }
    return body.maintenance === true ? MAINTENANCE_MESSAGE : CONNECTION_MESSAGE
  } catch {
    return CONNECTION_MESSAGE
  }
}
