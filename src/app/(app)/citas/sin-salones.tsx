import { PageHeader } from '@/components/ui/page-header'

/** Estado vacío de P/A sin salones asignados: la consulta de vendedores lo rechazaría, la página lo previene. */
export function sinSalones(ctx: { venueIds: string[] | 'ALL' }, manage: boolean): boolean {
  return manage && ctx.venueIds !== 'ALL' && ctx.venueIds.length === 0
}

export function SinSalones() {
  return (
    <>
      <PageHeader title="Citas" />
      <p className="text-muted-foreground">
        No tienes salones asignados; pide a un propietario que te asigne uno.
      </p>
    </>
  )
}
