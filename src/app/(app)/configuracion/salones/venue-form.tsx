'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { FormMessage } from '@/components/form-message'
import { createVenueAction } from './actions'

export function VenueForm() {
  const [state, action, pending] = useActionState(createVenueAction, null)
  return (
    <form action={action} className="grid gap-4 rounded border p-4">
      <h2 className="font-medium">Nuevo salón</h2>
      <div className="grid gap-2">
        <Label htmlFor="name">Nombre</Label>
        <Input id="name" name="name" required className="h-11 text-base" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="capacity">Capacidad (personas)</Label>
        <Input
          id="capacity"
          name="capacity"
          type="number"
          min={0}
          defaultValue={0}
          className="h-11 text-base"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="occupancyMode">Cómo se renta</Label>
        <select
          id="occupancyMode"
          name="occupancyMode"
          className="h-11 rounded border bg-background px-3 text-base"
          defaultValue="FULL_DAY"
        >
          <option value="FULL_DAY">Día completo</option>
          <option value="TIME_RANGE">Por horario</option>
        </select>
        <p className="text-sm text-muted-foreground">
          Los turnos se configuran al editar el salón (V1).
        </p>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="grid gap-2">
          <Label htmlFor="bufferBeforeMin">Montaje (min antes)</Label>
          <Input
            id="bufferBeforeMin"
            name="bufferBeforeMin"
            type="number"
            min={0}
            defaultValue={0}
            className="h-11 text-base"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="bufferAfterMin">Limpieza (min después)</Label>
          <Input
            id="bufferAfterMin"
            name="bufferAfterMin"
            type="number"
            min={0}
            defaultValue={0}
            className="h-11 text-base"
          />
        </div>
      </div>
      <FormMessage state={state} success="Salón creado" />
      <Button type="submit" disabled={pending} className="h-11">
        {pending ? 'Creando…' : 'Crear salón'}
      </Button>
    </form>
  )
}
