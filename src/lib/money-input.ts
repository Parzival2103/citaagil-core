/**
 * Texto de un importe mientras se escribe: solo dígitos y, como mucho, un punto con dos decimales.
 * Quita letras, símbolos, separadores de miles, un segundo punto y el signo menos. No valida el
 * importe (eso lo sigue haciendo `parseMoney` en el servidor): solo evita que se teclee basura.
 *
 * `allowNegative` conserva un signo menos inicial, para el único campo que admite ajustes en contra.
 */
export function sanitizeMoneyInput(raw: string, options?: { allowNegative?: boolean | undefined }): string {
  const negative = options?.allowNegative === true && raw.trimStart().startsWith('-')
  const cleaned = raw.replace(/[^\d.]/g, '')
  const [whole = '', ...rest] = cleaned.split('.')
  const text = rest.length === 0 ? whole : `${whole}.${rest.join('').slice(0, 2)}`
  return negative ? `-${text}` : text
}
