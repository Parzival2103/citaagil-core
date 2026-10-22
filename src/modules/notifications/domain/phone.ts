/**
 * Decisión 4 de V5: E.164 sin "+" para Lebytek. 10 dígitos → `52` + número; 12 o 13 dígitos que
 * empiezan con `52` se dejan igual; cualquier otro valor es inválido.
 */
export function normalizeWhatsAppRecipient(raw: string | null | undefined): string | null {
  if (!raw) return null
  const digits = raw.replace(/[\s\-()+.]/g, '')
  if (!/^\d+$/.test(digits)) return null
  if (digits.length === 10) return `52${digits}`
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('52')) return digits
  return null
}
