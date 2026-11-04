'use client'

import { useActionState, useState } from 'react'
import { submitWithoutReset } from '@/app/(app)/submit-without-reset'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { useToast, withToast } from '@/components/toast'
import { cn } from 'cn'
import { updatePoliciesAction } from './actions'

type Policies = {
  holdHours: number
  depositRuleType: 'PERCENT' | 'FIXED'
  depositPercent: string
  depositAmount: string
  settlementDaysBefore: number
  sellerDiscountPercent: number
}

function DepositMode({
  value,
  onChange,
}: {
  value: 'PERCENT' | 'FIXED'
  onChange: (value: 'PERCENT' | 'FIXED') => void
}) {
  const options = [
    { value: 'PERCENT' as const, label: 'Porcentaje' },
    { value: 'FIXED' as const, label: 'Importe fijo' },
  ]
  const index = value === 'FIXED' ? 1 : 0
  return (
    <div className="grid gap-1.5">
      <span id="anticipo-modo" className="text-sm font-medium">
        Anticipo mínimo
      </span>
      <div
        role="radiogroup"
        aria-labelledby="anticipo-modo"
        className="relative grid w-full grid-cols-2 rounded-card bg-muted p-1.5"
      >
        <span aria-hidden="true" className="pointer-events-none absolute inset-1.5">
          <span
            className="absolute inset-y-0 left-0 w-1/2 rounded-control bg-primary shadow-sm motion-reduce:transition-none"
            style={{
              transform: `translateX(${index * 100}%)`,
              transition: 'transform var(--motion-reveal) var(--motion-ease)',
            }}
          />
        </span>
        {options.map((option) => {
          const active = value === option.value
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(option.value)}
              className={cn(
                'relative min-h-11 rounded-control px-2 text-center',
                active ? 'font-semibold text-primary-foreground' : 'text-foreground',
              )}
            >
              {option.label}
            </button>
          )
        })}
      </div>
      <input type="hidden" name="depositRuleType" value={value} />
    </div>
  )
}

export function PoliciesForm({ policies, showSales }: { policies: Policies; showSales: boolean }) {
  const toast = useToast()
  const [state, action, pending] = useActionState(
    withToast(updatePoliciesAction, toast, 'Políticas guardadas'),
    null,
  )
  const [depositType, setDepositType] = useState(policies.depositRuleType)
  const save = (
    <div className="flex items-center justify-end gap-3 sm:min-h-14">
      <FormError message={state && !state.ok ? state.error.message : null} />
      <Button type="submit" loading={pending} className="w-full md:w-fit">
        {pending ? 'Guardando…' : 'Guardar'}
      </Button>
    </div>
  )

  return (
    <form
      onSubmit={submitWithoutReset(action)}
      className={
        showSales ? 'grid items-start gap-4 sm:grid-cols-2' : 'grid max-w-sm items-start gap-4'
      }
    >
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

      {showSales ? null : save}

      {showSales ? (
        <>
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

          <div className="grid content-start gap-4 rounded-card bg-muted/40 p-4">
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
            <DepositMode value={depositType} onChange={setDepositType} />
          </div>

          <div className="flex flex-col gap-4 self-stretch sm:p-4">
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
            <div className="mt-auto grid gap-1.5">
              <span aria-hidden="true" className="invisible hidden text-sm font-medium sm:block">
                Anticipo mínimo
              </span>
              {save}
            </div>
          </div>
        </>
      ) : null}
    </form>
  )
}
