const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'

type Field = 'amount' | 'method' | 'paidOn' | 'reference' | 'note'

/**
 * Campos de un abono (§7.2). Los usan "Registrar abono" y los formularios combinados de Apartar y
 * Extender (`prefix = 'pay'`). El importe es controlado para mostrar el saldo resultante.
 */
export function PaymentFields({
  prefix = '',
  amount,
  onAmountChange,
  canBackdate,
  today,
}: {
  prefix?: '' | 'pay'
  amount: string
  onAmountChange: (value: string) => void
  canBackdate: boolean
  today: string
}) {
  const name = (field: Field) => (prefix ? `pay${field[0]!.toUpperCase()}${field.slice(1)}` : field)
  return (
    <>
      <label className="grid gap-1">
        <span>Importe</span>
        <input
          name={name('amount')}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          required
          placeholder="0.00"
          value={amount}
          onChange={(e) => onAmountChange(e.target.value)}
          className={fieldClass}
        />
      </label>
      <label className="grid gap-1">
        <span>Método</span>
        <select name={name('method')} defaultValue="CASH" className={fieldClass}>
          <option value="CASH">Efectivo</option>
          <option value="TRANSFER">Transferencia</option>
          <option value="OTHER">Otro</option>
        </select>
      </label>
      {canBackdate ? (
        <label className="grid gap-1">
          <span>Fecha efectiva</span>
          <input name={name('paidOn')} type="date" max={today} className={fieldClass} />
          <span className="text-sm text-muted-foreground">Déjala vacía si el abono es de hoy.</span>
        </label>
      ) : (
        <p className="text-sm text-muted-foreground">Fecha efectiva: hoy.</p>
      )}
      <label className="grid gap-1">
        <span>Referencia (opcional)</span>
        <input name={name('reference')} maxLength={120} autoComplete="off" className={fieldClass} />
      </label>
      <label className="grid gap-1">
        <span>Nota (opcional)</span>
        <input name={name('note')} maxLength={500} autoComplete="off" className={fieldClass} />
      </label>
    </>
  )
}
