'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { FormMessage } from '@/components/form-message'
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
  const [state, action, pending] = useActionState(updateCompanyAction, null)
  const field = (id: string, label: string, def: string | null, type = 'text') => (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} type={type} defaultValue={def ?? ''} className="h-11 text-base" />
    </div>
  )
  return (
    <form action={action} className="grid gap-4">
      {field('name', 'Nombre comercial', company.name)}
      {field('legalName', 'Razón social', company.legalName)}
      {field('phone', 'Teléfono', company.phone, 'tel')}
      {field('email', 'Correo', company.email, 'email')}
      {field('address', 'Dirección', company.address)}
      <div className="grid gap-2">
        <Label htmlFor="timeZone">Zona horaria</Label>
        {company.timeZoneLockedAt ? (
          <input type="hidden" name="timeZone" value={company.timeZone} />
        ) : null}
        <Input
          id="timeZone"
          name="timeZone"
          defaultValue={company.timeZone}
          disabled={!!company.timeZoneLockedAt}
          className="h-11 text-base"
        />
        <p className="text-sm text-muted-foreground">
          {company.timeZoneLockedAt
            ? 'Fija desde la primera reserva.'
            : 'Se fija al crear la primera reserva.'}
        </p>
      </div>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending} className="h-11">
        {pending ? 'Guardando…' : 'Guardar'}
      </Button>
    </form>
  )
}
