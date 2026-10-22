/** Estado vacío de P/A sin salones asignados: la consulta de vendedores lo rechazaría, la página lo previene. */
export function sinSalones(ctx: { venueIds: string[] | 'ALL' }, manage: boolean): boolean {
  return manage && ctx.venueIds !== 'ALL' && ctx.venueIds.length === 0
}

export function SinSalones() {
  return (
    <section className="grid max-w-xl gap-2">
      <h1 className="text-xl font-semibold">Citas</h1>
      <p className="text-muted-foreground">
        No tienes salones asignados; pide a un propietario que te asigne uno.
      </p>
    </section>
  )
}
