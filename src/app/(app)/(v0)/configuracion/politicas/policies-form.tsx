'use client'

import { useActionState, useState } from 'react'
import { submitWithoutReset } from '@/app/(app)/submit-without-reset'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormMessage } from '@/components/form-message'
import { updatePoliciesAction } from './actions'

type Policies = {
  holdHours: number
  depositRuleType: 'PERCENT' | 'FIXED'
  depositPercent: string
  depositAmount: string
  settlementDaysBefore: number
  sellerDiscountPercent: number
}

const NOTICE =
  'El anticipo y los días para liquidar nuevos se usan también en los eventos ya abiertos. Las horas de apartado valen desde el próximo apartado o la próxima extensión. El descuento máximo vale desde la próxima cotización.'

export function PoliciesForm({ policies }: { policies: Policies }) {
  const [state, action, pending] = useActionState(updatePoliciesAction, null)
  const [depositType, setDepositType] = useState(policies.depositRuleType)

  return (
    <form onSubmit={submitWithoutReset(action)} className="grid max-w-xl gap-4">
      <Field label="Horas de apartado" htmlFor="holdHours">
        <input
          id="holdHours"
          name="holdHours"
          type="number"
          min={1}
          max={720}
          step={1}
          defaultValue={policies.holdHours}
          className={controlClass}
        />
      </Field>

      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">Anticipo mínimo</legend>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="radio"
            name="depositRuleType"
            value="PERCENT"
            checked={depositType === 'PERCENT'}
            onChange={() => setDepositType('PERCENT')}
            className="size-5"
          />
          Porcentaje
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="radio"
            name="depositRuleType"
            value="FIXED"
            checked={depositType === 'FIXED'}
            onChange={() => setDepositType('FIXED')}
            className="size-5"
          />
          Importe fijo
        </label>
      </fieldset>

      {depositType === 'PERCENT' ? (
        <Field label="Porcentaje (%)" htmlFor="depositPercent">
          <input
            id="depositPercent"
            name="depositPercent"
            type="number"
            min={0}
            max={100}
            step={1}
            defaultValue={policies.depositPercent}
            className={controlClass}
          />
        </Field>
      ) : (
        <Field label="Importe (MXN)" htmlFor="depositAmount">
          <input
            id="depositAmount"
            name="depositAmount"
            type="text"
            inputMode="decimal"
            defaultValue={policies.depositAmount}
            className={controlClass}
          />
        </Field>
      )}

      <Field label="Días para liquidar" htmlFor="settlementDaysBefore">
        <input
          id="settlementDaysBefore"
          name="settlementDaysBefore"
          type="number"
          min={0}
          max={365}
          step={1}
          defaultValue={policies.settlementDaysBefore}
          className={controlClass}
        />
      </Field>

      <Field label="Descuento máximo del vendedor (%)" htmlFor="sellerDiscountPercent">
        <input
          id="sellerDiscountPercent"
          name="sellerDiscountPercent"
          type="number"
          min={0}
          max={100}
          step={1}
          defaultValue={policies.sellerDiscountPercent}
          className={controlClass}
        />
      </Field>

      <p className="text-sm text-muted-foreground">{NOTICE}</p>

      <div className="grid gap-3 md:flex md:items-center md:justify-end">
        <FormMessage state={state} success="Políticas guardadas" />
        <Button type="submit" loading={pending} className="w-fit">
          {pending ? 'Guardando…' : 'Guardar'}
        </Button>
      </div>
    </form>
  )
}
