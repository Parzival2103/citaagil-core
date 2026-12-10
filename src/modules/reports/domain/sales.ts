import type { Cents } from '@/lib/money'

export function contractedTotal(events: readonly { contracted: Cents }[]): Cents {
  return events.reduce((sum, e) => sum + e.contracted, 0n)
}

export function salesBySeller(
  events: readonly { sellerId: string | null; sellerName: string | null; contracted: Cents }[],
): { sellerId: string | null; sellerName: string; events: number; contracted: Cents }[] {
  const bySeller = new Map<
    string | null,
    { sellerId: string | null; sellerName: string; events: number; contracted: Cents }
  >()
  for (const event of events) {
    const key = event.sellerId
    const row = bySeller.get(key) ?? {
      sellerId: event.sellerId,
      sellerName: event.sellerName ?? 'Sin vendedor',
      events: 0,
      contracted: 0n,
    }
    row.events += 1
    row.contracted += event.contracted
    bySeller.set(key, row)
  }
  return [...bySeller.values()].sort((a, b) => {
    if (a.contracted !== b.contracted) return a.contracted > b.contracted ? -1 : 1
    const byName = a.sellerName.localeCompare(b.sellerName)
    if (byName !== 0) return byName
    return (a.sellerId ?? '').localeCompare(b.sellerId ?? '')
  })
}

export function operatingResult(row: {
  collected: Cents
  /** Garantías de daños retenidas: ingreso que no es venta (D-38). */
  retained: Cents
  expenses: Cents
  commission: Cents
}): Cents {
  return row.collected + row.retained - row.expenses - row.commission
}
