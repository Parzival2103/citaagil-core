import type { Cents } from '@/lib/money'

export function contractedTotal(events: readonly { contracted: Cents }[]): Cents {
  return events.reduce((sum, e) => sum + e.contracted, 0n)
}

export function salesBySeller(
  events: readonly { sellerName: string | null; contracted: Cents }[],
): { sellerName: string; events: number; contracted: Cents }[] {
  const bySeller = new Map<string, { events: number; contracted: Cents }>()
  for (const event of events) {
    const key = event.sellerName ?? 'Sin vendedor'
    const row = bySeller.get(key) ?? { events: 0, contracted: 0n }
    row.events += 1
    row.contracted += event.contracted
    bySeller.set(key, row)
  }
  return [...bySeller.entries()]
    .map(([sellerName, row]) => ({ sellerName, ...row }))
    .sort((a, b) => {
      if (a.contracted !== b.contracted) return a.contracted > b.contracted ? -1 : 1
      return a.sellerName.localeCompare(b.sellerName)
    })
}

export function operatingResult(row: {
  collected: Cents
  expenses: Cents
  commission: Cents
}): Cents {
  return row.collected - row.expenses - row.commission
}
