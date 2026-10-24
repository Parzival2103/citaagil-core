import type { ExpenseStatus } from '@/generated/prisma/enums'

export const EXPENSE_STATUS_LABEL: Record<ExpenseStatus, string> = {
  POSTED: 'Registrado',
  VOIDED: 'Anulado',
}
