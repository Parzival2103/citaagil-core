import type { Ctx } from '@/lib/authz'
import { ValidationError } from '@/lib/errors'
import { catalogQueries } from '@/modules/catalog/queries'
import { catalogService } from '@/modules/catalog/service'
import type { CatalogRow } from './parse'

/** Escribe los renglones ya validados. Sin renglones solo pasa si el catálogo ya tiene algo. */
export async function saveCatalogRows(ctx: Ctx, rows: CatalogRow[]): Promise<void> {
  if (rows.length === 0) {
    if ((await catalogQueries.countActive(ctx)) === 0) {
      throw new ValidationError('Agrega al menos un renglón o elige «Hacerlo después».', 'itemName')
    }
    return
  }
  for (const row of rows) {
    const input = { name: row.name, price: row.price }
    if (row.kind === 'package') await catalogService.createPackage(ctx, input)
    else await catalogService.createService(ctx, input)
  }
}
