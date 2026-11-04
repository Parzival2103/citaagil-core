/**
 * Texto de un importe mientras se escribe: dígitos, comas tal como se teclearon y, como mucho, un
 * punto con dos decimales. Quita letras, símbolos, un segundo punto y el signo menos. La coma NO se
 * borra: en un teléfono con región es-ES es la tecla decimal, y quitarla convertiría «1500,50» en
 * 150 050. No valida el importe (eso lo sigue haciendo `parseMoney`, que acepta «1,234.56» y rechaza
 * «1500,50»): solo evita que se teclee basura.
 *
 * `allowNegative` conserva un signo menos inicial, para el único campo que admite ajustes en contra.
 */
export function sanitizeMoneyInput(
  raw: string,
  options?: { allowNegative?: boolean | undefined },
): string {
  const negative = options?.allowNegative === true && raw.trimStart().startsWith('-')
  const cleaned = raw.replace(/[^\d.,]/g, '')
  const [whole = '', ...rest] = cleaned.split('.')
  // El tope de dos decimales cuenta solo dígitos tras el primer punto.
  const text = rest.length === 0 ? whole : `${whole}.${rest.join('').replace(/,/g, '').slice(0, 2)}`
  return negative ? `-${text}` : text
}
