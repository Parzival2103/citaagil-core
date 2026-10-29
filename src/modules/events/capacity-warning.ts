/** Aviso (no rechazo) cuando los asistentes pasan lo que cabe en el salón. Capacidad 0 = sin dato. */
export function capacityWarning(guests: number, capacity: number): string | null {
  if (capacity <= 0 || guests <= capacity) return null
  return `Este salón cabe ${capacity} personas. Puedes guardar de todas formas.`
}
