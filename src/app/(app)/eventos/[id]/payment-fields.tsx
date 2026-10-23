import { paymentFieldName } from '../../payment-form'
import { Field, controlClass } from '@/components/ui/field'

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
  const name = (field: Field) => paymentFieldName(prefix, field)
  return (
    <>
      <Field label="Importe" htmlFor="payme-1">
        <input
          name={name('amount')}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          required
          placeholder="0.00"
          value={amount}
          onChange={(e) => onAmountChange(e.target.value)}
          className={controlClass}
        />
      </Field>
      <Field label="Método" htmlFor="payme-2">
        <select name={name('method')} defaultValue="CASH" className={controlClass}>
          <option value="CASH">Efectivo</option>
          <option value="TRANSFER">Transferencia</option>
          <option value="OTHER">Otro</option>
        </select>
      </Field>
      {canBackdate ? (
        <label className="grid gap-1">
          <span>Fecha efectiva</span>
          <input name={name('paidOn')} type="date" max={today} className={controlClass} />
          <span className="text-sm text-muted-foreground">Déjala vacía si el abono es de hoy.</span>
        </label>
      ) : (
        <p className="text-sm text-muted-foreground">Fecha efectiva: hoy.</p>
      )}
      <Field label="Referencia (opcional)" htmlFor="payme-3">
        <input
          name={name('reference')}
          maxLength={120}
          autoComplete="off"
          className={controlClass}
        />
      </Field>
      <Field label="Nota (opcional)" htmlFor="payme-4">
        <input name={name('note')} maxLength={500} autoComplete="off" className={controlClass} />
      </Field>
    </>
  )
}
