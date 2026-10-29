'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { useToast, withToast } from '@/components/toast'
import { updateCompanyAction } from './actions'

type Company = {
  name: string
  legalName: string | null
  phone: string | null
  email: string | null
  address: string | null
  timeZone: string
  timeZoneLockedAt: Date | null
}

export function CompanyForm({ company }: { company: Company }) {
  const toast = useToast()
  const [state, action, pending] = useActionState(
    withToast(updateCompanyAction, toast, 'Guardado'),
    null,
  )
  const field = (id: string, label: string, def: string | null, type = 'text') => (
    <Field label={label} htmlFor={id}>
      <input name={id} type={type} defaultValue={def ?? ''} className={controlClass} />
    </Field>
  )
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      {field('name', 'Nombre comercial', company.name)}
      {field('legalName', 'Razón social', company.legalName)}
      {field('phone', 'Teléfono', company.phone, 'tel')}
      {field('email', 'Correo', company.email, 'email')}
      <div className="sm:col-span-2">{field('address', 'Dirección', company.address)}</div>
      <div className="sm:col-span-2">
        {company.timeZoneLockedAt ? (
          <input type="hidden" name="timeZone" value={company.timeZone} />
        ) : null}
        <Field
          label="Zona horaria"
          htmlFor="timeZone"
          hint={
            company.timeZoneLockedAt
              ? 'Fija desde la primera reserva.'
              : 'Se fija al crear la primera reserva.'
          }
        >
          <input
            name="timeZone"
            defaultValue={company.timeZone}
            disabled={!!company.timeZoneLockedAt}
            className={`${controlClass} disabled:opacity-60`}
          />
        </Field>
      </div>
      <div className="grid gap-3 sm:col-span-2 md:flex md:items-center md:justify-end">
        <FormError message={state && !state.ok ? state.error.message : null} />
        <Button type="submit" loading={pending}>
          {pending ? 'Guardando…' : 'Guardar'}
        </Button>
      </div>
    </form>
  )
}
