'use client'

import { controlClass } from '@/components/ui/field'
import { cn } from 'cn'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import type { CashSource } from '@/modules/reports/domain/cash'

export type MovementTypeFilter =
  'all' | 'payments' | 'refunds' | 'guarantees' | 'expenses' | 'commissions'

const SOURCE_GROUPS: Record<Exclude<MovementTypeFilter, 'all'>, readonly CashSource[]> = {
  payments: ['PAYMENT', 'PAYMENT_REVERSAL'],
  refunds: ['REFUND', 'REFUND_VOID'],
  guarantees: ['GUARANTEE', 'GUARANTEE_VOID', 'GUARANTEE_REFUND', 'GUARANTEE_REFUND_VOID'],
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

export type MovementMethodFilter = 'all' | 'CASH' | 'TRANSFER' | 'OTHER'

export function filterMovementsByMethod<T extends { method: 'CASH' | 'TRANSFER' | 'OTHER' }>(
  rows: readonly T[],
  method: MovementMethodFilter,
): T[] {
  if (method === 'all') return [...rows]
  return rows.filter((row) => row.method === method)
}

export function MovementsMethodFilter({
  value,
  onChange,
}: {
  value: MovementMethodFilter
  onChange: (next: MovementMethodFilter) => void
}) {
  return (
    <label className="grid min-w-0 max-w-full gap-1 text-sm">
      <span className="text-muted-foreground">Método</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as MovementMethodFilter)}
        className={cn(controlClass, 'min-w-0')}
      >
        <option value="all">Todos</option>
        <option value="CASH">{PAYMENT_METHOD_LABEL.CASH}</option>
        <option value="TRANSFER">{PAYMENT_METHOD_LABEL.TRANSFER}</option>
        <option value="OTHER">{PAYMENT_METHOD_LABEL.OTHER}</option>
      </select>
    </label>
  )
}

export function MovementsTypeFilter({
  showExpenses,
  showCommissions = true,
  showGuarantees = true,
  value,
  onChange,
}: {
  showExpenses: boolean
  showCommissions?: boolean
  showGuarantees?: boolean
  value: MovementTypeFilter
  onChange: (next: MovementTypeFilter) => void
}) {
  return (
    <label className="grid min-w-0 max-w-full gap-1 text-sm">
      <span className="text-muted-foreground">Tipo</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as MovementTypeFilter)}
        className={cn(controlClass, 'min-w-0')}
      >
        <option value="all">Todos</option>
        <option value="payments">Abonos</option>
        <option value="refunds">Devoluciones</option>
        {showGuarantees ? <option value="guarantees">Garantías</option> : null}
        {showExpenses ? <option value="expenses">Gastos</option> : null}
        {showCommissions ? <option value="commissions">Comisiones</option> : null}
      </select>
    </label>
  )
}
