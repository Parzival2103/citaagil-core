'use client'

import { useActionState, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { savePoliciesStepAction } from './actions'
import { WizardFooter } from '../wizard-footer'

type Policies = {
  holdHours: number
  settlementDaysBefore: number
  sellerDiscountPercent: number
  depositRuleType: 'PERCENT' | 'FIXED'
  depositPercent: string
  depositAmount: string
}

export function PoliciesStepForm({
  backHref,
  showSales,
  policies,
}: {
  backHref: string | null
  showSales: boolean
  policies: Policies
}) {
  const [state, action, pending] = useActionState(savePoliciesStepAction, null)
  const [depositType, setDepositType] = useState(policies.depositRuleType)
  const error = state && !state.ok ? state.error : null
  const fieldError = (field: string) => (error?.field === field ? error.message : null)

  return (
    <form action={action} className="grid gap-5">
      <Field label="Horas de apartado" htmlFor="holdHours" error={fieldError('holdHours')}>
        <input name="holdHours" type="number" inputMode="numeric" min={1} max={720} step={1} defaultValue={policies.holdHours} className={controlClass} />
      </Field>

      {showSales ? (
        <>
          <Field label="Tipo de anticipo mínimo" htmlFor="depositRuleType">
            <select
              name="depositRuleType"
              value={depositType}
              onChange={(event) => setDepositType(event.target.value as Policies['depositRuleType'])}
              className={controlClass}
            >
              <option value="PERCENT">Porcentaje</option>
              <option value="FIXED">Importe fijo</option>
            </select>
          </Field>
          {depositType === 'PERCENT' ? (
            <Field label="Porcentaje del anticipo (%)" htmlFor="depositPercent" error={fieldError('depositRuleValue')}>
              <input name="depositPercent" type="number" inputMode="numeric" min={0} max={100} step={1} defaultValue={policies.depositPercent} className={controlClass} />
            </Field>
          ) : (
            <Field label="Importe del anticipo (MXN)" htmlFor="depositAmount" error={fieldError('depositRuleValue')}>
              <input name="depositAmount" type="text" inputMode="decimal" defaultValue={policies.depositAmount} className={controlClass} />
            </Field>
          )}
          <Field label="Días para liquidar" htmlFor="settlementDaysBefore" error={fieldError('settlementDaysBefore')}>
            <input name="settlementDaysBefore" type="number" inputMode="numeric" min={0} max={365} step={1} defaultValue={policies.settlementDaysBefore} className={controlClass} />
          </Field>
          <Field label="Descuento máximo del vendedor (%)" htmlFor="sellerDiscountPercent" error={fieldError('sellerMaxDiscountBps')}>
            <input name="sellerDiscountPercent" type="number" inputMode="numeric" min={0} max={100} step={1} defaultValue={policies.sellerDiscountPercent} className={controlClass} />
          </Field>
        </>
      ) : null}

      <FormError message={error && !error.field ? error.message : null} />
      <WizardFooter backHref={backHref}>
        <Button type="submit" loading={pending} className="min-w-32">
          {pending ? 'Guardando…' : 'Continuar'}
        </Button>
      </WizardFooter>
    </form>
  )
}
