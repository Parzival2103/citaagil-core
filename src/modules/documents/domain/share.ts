import type { DocumentKind } from '@/generated/prisma/enums'
import { DOCUMENT_TITLE } from './labels'

/** Decisión 6 de V4: respaldo cuando el navegador no comparte archivos. 10 dígitos → lada 52. */
export function waLink(phone: string, text: string): string {
  const digits = phone.replace(/\D/g, '')
  const full = digits.length === 10 ? `52${digits}` : digits
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`
}

export function shareText(
  kind: DocumentKind,
  folio: string,
  companyName: string,
  amount?: string,
): string {
  const base = `${DOCUMENT_TITLE[kind]} ${folio} de ${companyName}`
  return amount ? `${base} por ${amount}` : base
}
