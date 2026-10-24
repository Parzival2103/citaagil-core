'use client'

import { controlClass } from '@/components/ui/field'
import type { CashSource } from '@/modules/reports/domain/cash'

export type MovementTypeFilter = 'all' | 'payments' | 'refunds' | 'expenses' | 'commissions'

const SOURCE_GROUPS: Record<Exclude<MovementTypeFilter, 'all'>, readonly CashSource[]> = {
  payments: ['PAYMENT', 'PAYMENT_REVERSAL'],
  refunds: ['REFUND', 'REFUND_VOID'],
  expenses: ['EXPENSE', 'EXPENSE_VOID'],
  commissions: ['COMMISSION_PAYMENT', 'COMMISSION_PAYMENT_VOID'],
}

export function filterMovementsByType<T extends { source: CashSource }>(
  rows: readonly T[],
  tipo: MovementTypeFilter,
): T[] {
  if (tipo === 'all') return [...rows]
  const allowed = new Set(SOURCE_GROUPS[tipo])
  return rows.filter((r) => allowed.has(r.source))
}

export function MovementsTypeFilter({
  showExpenses,
  value,
  onChange,
}: {
  showExpenses: boolean
  value: MovementTypeFilter
  onChange: (next: MovementTypeFilter) => void
}) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="text-muted-foreground">Tipo</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as MovementTypeFilter)}
        className={controlClass}
      >
        <option value="all">Todos</option>
        <option value="payments">Abonos</option>
        <option value="refunds">Devoluciones</option>
        {showExpenses ? <option value="expenses">Gastos</option> : null}
        <option value="commissions">Comisiones</option>
      </select>
    </label>
  )
}
