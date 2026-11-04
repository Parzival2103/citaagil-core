'use client'

import { useActionState, useState } from 'react'
import { Coins } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { cn } from 'cn'
import { savePoliciesStepAction } from './actions'
import { WizardFooter } from '../wizard-footer'
import { useFieldErrors } from '../use-field-errors'
import { withSubmitFailure } from '@/app/(app)/submit-failure'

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
  const [state, action, pending] = useActionState(withSubmitFailure(savePoliciesStepAction), null)
  const [depositType, setDepositType] = useState(policies.depositRuleType)
  const error = state && !state.ok ? state.error : null
  const { fieldError, onInput } = useFieldErrors(error)

  return (
    <form
      action={action}
      onReset={(event) => event.preventDefault()}
      onInput={onInput}
      onChange={onInput}
      className="flex flex-1 flex-col gap-5"
    >
      <div className={cn('grid gap-5', showSales && 'md:grid-cols-2 md:items-start')}>
        <div className="grid gap-5">
          <Field
            label="Horas de apartado"
            htmlFor="holdHours"
            error={fieldError('holdHours')}
            hint="Tiempo que se mantiene un apartado sin abonos."
          >
            <input
              name="holdHours"
              type="number"
              inputMode="numeric"
              min={1}
              max={720}
              step={1}
              defaultValue={policies.holdHours}
              className={controlClass}
            />
          </Field>

          {showSales ? (
            <>
              <Field
                label="Días para liquidar"
                htmlFor="settlementDaysBefore"
                error={fieldError('settlementDaysBefore')}
                hint="Días que tiene el cliente para liquidar antes de su evento."
              >
                <input
                  name="settlementDaysBefore"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={365}
                  step={1}
                  defaultValue={policies.settlementDaysBefore}
                  className={controlClass}
                />
              </Field>

              <Field
                label="Descuento máximo del vendedor (%)"
                htmlFor="sellerDiscountPercent"
                error={fieldError('sellerMaxDiscountBps')}
                hint="Límite de descuento que pueden aplicar tus vendedores."
              >
                <input
                  name="sellerDiscountPercent"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  step={1}
                  defaultValue={policies.sellerDiscountPercent}
                  className={controlClass}
                />
              </Field>
            </>
          ) : null}
        </div>

        {showSales ? (
          <section className="grid gap-4 rounded-card border border-border bg-muted/20 p-4">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                <Coins className="size-5" aria-hidden="true" />
              </span>
              <div className="grid gap-0.5">
                <h2 className="text-base font-semibold">Anticipo mínimo</h2>
                <p className="text-sm text-muted-foreground">
                  Define cómo quieres manejar el anticipo.
                </p>
              </div>
            </div>

            <fieldset data-field="depositRuleValue" className="grid gap-3">
              <legend className="sr-only">Tipo de anticipo mínimo</legend>
              <div className="grid grid-cols-2 gap-1 rounded-control bg-muted p-1">
                {(
                  [
                    { value: 'PERCENT', label: 'Porcentaje' },
                    { value: 'FIXED', label: 'Importe fijo' },
                  ] as const
                ).map((option) => (
                  <label
                    key={option.value}
                    className={cn(
                      'flex min-h-11 cursor-pointer items-center justify-center rounded-[0.5rem] px-3 text-sm font-medium transition-colors',
                      depositType === option.value
                        ? 'bg-card text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <input
                      type="radio"
                      name="depositRuleType"
                      value={option.value}
                      checked={depositType === option.value}
                      onChange={() => setDepositType(option.value)}
                      className="sr-only"
                    />
                    {option.label}
                  </label>
                ))}
              </div>

              {depositType === 'PERCENT' ? (
                <Field
                  label="Porcentaje del anticipo (%)"
                  htmlFor="depositPercent"
                  error={fieldError('depositRuleValue')}
                  hint="Porcentaje del total que el cliente debe pagar al apartar."
                >
                  <input
                    name="depositPercent"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100}
                    step={1}
                    defaultValue={policies.depositPercent}
                    className={controlClass}
                  />
                </Field>
              ) : (
                <Field
                  label="Importe del anticipo (MXN)"
                  htmlFor="depositAmount"
                  error={fieldError('depositRuleValue')}
                  hint="Cantidad fija que el cliente debe pagar al apartar."
                >
                  <input
                    name="depositAmount"
                    type="text"
                    inputMode="decimal"
                    defaultValue={policies.depositAmount}
                    className={controlClass}
                  />
                </Field>
              )}
            </fieldset>
          </section>
        ) : null}
      </div>

      <FormError message={error && !error.field ? error.message : null} />
      <WizardFooter backHref={backHref}>
        <Button type="submit" loading={pending} className="min-w-32">
          {pending ? 'Guardando…' : 'Continuar'}
        </Button>
      </WizardFooter>
    </form>
  )
}
