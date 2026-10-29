/** Texto de la nota de un gasto, o null si está vacía (no se pinta línea). */
export function expenseNoteLine(note: string | null | undefined): string | null {
  const text = note?.trim() ?? ''
  return text.length > 0 ? text : null
}
