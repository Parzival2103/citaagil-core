import { ValidationError } from '@/lib/errors'
import { catalogItemSchema } from '@/modules/catalog/schemas'

export type CatalogRow = { kind: 'package' | 'service'; name: string; price: string }

export function catalogRowsFromForm(fd: FormData): CatalogRow[] {
  const kinds = fd.getAll('itemKind').map(String)
  const names = fd.getAll('itemName').map((v) => String(v).trim())
  const prices = fd.getAll('itemPrice').map((v) => String(v).trim())
  const rows: CatalogRow[] = []
  names.forEach((name, i) => {
    const price = prices[i] ?? ''
    if (name === '' && price === '') return
    const kind = kinds[i] === 'service' ? 'service' : 'package'
    try {
      catalogItemSchema.parse({ name, price })
    } catch (e) {
      const reason = e instanceof Error && e.message ? e.message : 'Revisa el nombre y el precio'
      throw new ValidationError(`Renglón ${rows.length + 1}: ${reason}`, 'itemName')
    }
    rows.push({ kind, name, price })
  })
  return rows
}
