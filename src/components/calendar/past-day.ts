/** Un día es pasado si su fecha ISO (`YYYY-MM-DD`) es anterior a hoy en la zona de la empresa. */
export function pastDay(iso: string, today: string): boolean {
  return iso < today
}
