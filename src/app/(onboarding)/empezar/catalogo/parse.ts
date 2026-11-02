import { ValidationError } from '@/lib/errors'
import { catalogItemSchema } from '@/modules/catalog/schemas'

export type CatalogRow = { kind: 'package' | 'service'; name: string; price: string }

/** Motivo legible de un renglón inválido, o `null` si el renglón sirve. */
function rowProblem(name: string, price: string): string | null {
  try {
    const r = catalogItemSchema.safeParse({ name, price })
    if (r.success) return null
    return r.error.issues[0]?.path[0] === 'name'
      ? 'el nombre lleva de 2 a 120 caracteres'
      : 'revisa el nombre y el precio'
  } catch (e) {
    // `parseMoney` lanza su propio error en español dentro del `transform` del precio.
    return e instanceof Error && e.message ? e.message : 'revisa el precio'
  }
}

export function catalogRowsFromForm(fd: FormData): CatalogRow[] {
  const kinds = fd.getAll('itemKind').map(String)
  const names = fd.getAll('itemName').map((v) => String(v).trim())
  const prices = fd.getAll('itemPrice').map((v) => String(v).trim())
  const rows: CatalogRow[] = []
  names.forEach((name, i) => {
    const price = prices[i] ?? ''
    if (name === '' && price === '') return
    const kind = kinds[i] === 'service' ? 'service' : 'package'
    const problem = rowProblem(name, price)
    if (problem) throw new ValidationError(`Renglón ${i + 1}: ${problem}`, 'itemName')
    rows.push({ kind, name, price })
  })
  return rows
}
