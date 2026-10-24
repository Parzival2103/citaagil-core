export const CANCELLABLE = ['DRAFT', 'QUOTED', 'HOLD', 'CONFIRMED']
/** §4.3: mismo tramo que `SELLER_CHANGE_STATUSES` en el servicio. No se ofrece fuera de él. */
export const SELLER_CHANGEABLE = ['DRAFT', 'QUOTED', 'HOLD', 'CONFIRMED']
export const TERMINAL = ['CANCELLED', 'COMPLETED', 'EXPIRED']

/** Solo P/A y solo en estados donde el servidor acepta alguna de las dos acciones (D-20). */
export function hasEventActions(
  status: string,
  canManage: boolean,
  opts?: { commissionAdjust?: boolean },
): boolean {
  const scheduling = SELLER_CHANGEABLE.includes(status) || CANCELLABLE.includes(status)
  const commission = opts?.commissionAdjust === true && !TERMINAL.includes(status)
  return canManage && (scheduling || commission)
}
