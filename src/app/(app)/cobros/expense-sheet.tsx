'use client'

import { Plus } from 'lucide-react'
import { useState } from 'react'
import { registerExpenseAction } from '@/app/(app)/cobros/expense-actions'
import { useSubmit } from '@/app/(app)/use-submit'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormAlert } from '@/components/ui/form-alert'
import { Sheet } from '@/components/ui/sheet'
import {
  EXPENSE_CATEGORY_LABEL,
  type ExpenseCategory,
} from '@/modules/reports/domain/cash'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'

const CATEGORIES = Object.keys(EXPENSE_CATEGORY_LABEL) as ExpenseCategory[]

export function ExpenseSheet({
  venues,
  allowGeneral,
  canBackdate,
  today,
  eventId,
  trigger = 'label',
}: {
  venues: readonly { id: string; name: string }[]
  allowGeneral: boolean
  canBackdate: boolean
  today: string
  eventId?: string
  /** `icon`: solo «+». `title`: «+» y texto, en la fila del título. */
  trigger?: 'label' | 'icon' | 'title'
}) {
  const [open, setOpen] = useState(false)
  const [idempotencyKey, setIdempotencyKey] = useState('')
  const { onSubmit, pending, error } = useSubmit(registerExpenseAction, {
    onSuccess: () => setOpen(false),
  })

  function openSheet(): void {
    setIdempotencyKey(crypto.randomUUID())
    setOpen(true)
  }

  return (
    <>
      <Button
        type="button"
        variant={trigger === 'label' ? 'outline' : 'default'}
        size={trigger === 'icon' ? 'icon' : 'default'}
        aria-label={trigger === 'icon' ? 'Registrar gasto' : undefined}
        onClick={openSheet}
      >
        {trigger === 'icon' ? (
          <Plus aria-hidden="true" />
        ) : trigger === 'title' ? (
          <>
            <Plus aria-hidden="true" />
            Registrar gasto
          </>
        ) : (
          'Registrar gasto'
        )}
      </Button>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          if (next) setIdempotencyKey(crypto.randomUUID())
          setOpen(next)
        }}
        title="Registrar gasto"
        close="icon"
      >
        <form onSubmit={onSubmit} className="grid gap-3">
          <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
          {eventId ? <input type="hidden" name="eventId" value={eventId} /> : null}
          <Field label="Importe" htmlFor="exp-amount">
            <input
              id="exp-amount"
              name="amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              required
              placeholder="0.00"
              className={controlClass}
            />
          </Field>
          <Field label="Categoría" htmlFor="exp-category">
            <select id="exp-category" name="category" required className={controlClass}>
              {CATEGORIES.map((key) => (
                <option key={key} value={key}>
                  {EXPENSE_CATEGORY_LABEL[key]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Método" htmlFor="exp-method">
            <select id="exp-method" name="method" required className={controlClass}>
              <option value="CASH">{PAYMENT_METHOD_LABEL.CASH}</option>
              <option value="TRANSFER">{PAYMENT_METHOD_LABEL.TRANSFER}</option>
              <option value="OTHER">{PAYMENT_METHOD_LABEL.OTHER}</option>
            </select>
          </Field>
          {canBackdate ? (
            <label className="grid gap-1">
              <span>Fecha</span>
              <input name="spentOn" type="date" max={today} className={controlClass} />
              <span className="text-sm text-muted-foreground">
                Si la dejas vacía, cuenta hoy.
              </span>
            </label>
          ) : (
            <p className="text-sm text-muted-foreground">Fecha efectiva: hoy.</p>
          )}
          <Field label="Concepto" htmlFor="exp-concept">
            <input id="exp-concept" name="concept" required maxLength={160} className={controlClass} />
          </Field>
          <Field label="Proveedor" htmlFor="exp-supplier">
            <input id="exp-supplier" name="supplierName" maxLength={120} className={controlClass} />
          </Field>
          <Field label="Nota" htmlFor="exp-note">
            <input id="exp-note" name="note" maxLength={500} className={controlClass} />
          </Field>
          {eventId ? null : (
            <Field label="Destino" htmlFor="exp-venue">
              <select
                id="exp-venue"
                name="venueId"
                required={!allowGeneral}
                className={controlClass}
                defaultValue={
                  allowGeneral ? '' : venues.length > 0 ? venues[0]!.id : ''
                }
              >
                {allowGeneral ? <option value="">General</option> : null}
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <FormAlert tone="error" message={error} />
          <Button type="submit" disabled={pending || !idempotencyKey}>
            {pending ? 'Guardando…' : 'Guardar gasto'}
          </Button>
        </form>
      </Sheet>
    </>
  )
}
