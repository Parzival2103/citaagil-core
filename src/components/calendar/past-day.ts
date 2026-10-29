/** Un día es pasado si su fecha ISO (`YYYY-MM-DD`) es anterior a hoy en la zona de la empresa. */
export function pastDay(iso: string, today: string): boolean {
  return iso < today
}

/** Etiqueta accesible de la celda: un día pasado lo dice con palabras, no solo atenuado (D-25). */
export function dayAriaLabel(label: string, past: boolean, isToday: boolean): string {
  return past && !isToday ? `${label}, día pasado` : label
}

/** Fecha que lleva el enlace «Nueva reserva»: un día pasado no se conserva (abriría el detalle, no la hoja). */
export function reserveDay(dia: string | undefined, today: string): string | undefined {
  return dia !== undefined && !pastDay(dia, today) ? dia : undefined
}

/** ¿Se muestra la hoja de reserva? Un día pasado nunca la abre, ni libre ni con `reserva=1`. */
export function showsReservation(input: {
  dia: string | undefined
  today: string
  reserva: boolean
  showBlockForm: boolean
  dayIsFree: boolean
}): boolean {
  const { dia, today, reserva, showBlockForm, dayIsFree } = input
  if (dia !== undefined && pastDay(dia, today)) return false
  return !showBlockForm && (reserva || (dia !== undefined && dayIsFree))
}
