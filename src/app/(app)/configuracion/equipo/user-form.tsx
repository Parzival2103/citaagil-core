'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { FormMessage } from '@/components/form-message'
import { createUserAction } from './actions'

export function UserForm({ venues }: { venues: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(createUserAction, null)
  return (
    <form action={action} className="grid gap-4 rounded border p-4">
      <h2 className="font-medium">Nuevo usuario</h2>
      <div className="grid gap-2">
        <Label htmlFor="name">Nombre</Label>
        <Input id="name" name="name" required className="h-11 text-base" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="email">Correo</Label>
        <Input id="email" name="email" type="email" required className="h-11 text-base" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">Contraseña temporal (mínimo 10)</Label>
        <Input
          id="password"
          name="password"
          type="text"
          minLength={10}
          required
          className="h-11 text-base"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="role">Rol</Label>
        <select
          id="role"
          name="role"
          defaultValue="SELLER"
          className="h-11 rounded border bg-background px-3 text-base"
        >
          <option value="SELLER">Vendedor</option>
          <option value="ADMIN">Administrador</option>
          <option value="OWNER">Propietario</option>
        </select>
      </div>
      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">Salones asignados (no aplica a propietario)</legend>
        {venues.map((v) => (
          <label key={v.id} className="flex min-h-11 items-center gap-2">
            <input type="checkbox" name="venueIds" value={v.id} className="size-5" />
            {v.name}
          </label>
        ))}
      </fieldset>
      <FormMessage state={state} success="Usuario creado" />
      <Button type="submit" disabled={pending} className="h-11">
        {pending ? 'Creando…' : 'Crear usuario'}
      </Button>
    </form>
  )
}
