/** Quién aceptó o rechazó un abono (null si no hubo revisión, p. ej. un efectivo). */
export function reviewerLine(
  decision: 'ACCEPTED' | 'REJECTED' | null,
  name: string | null,
): string | null {
  if (!decision || !name) return null
  const verb = decision === 'ACCEPTED' ? 'Aceptado' : 'Rechazado'
  return `${verb} por ${name}`
}
