import { connection } from 'next/server'
import { isMaintenance } from '@/lib/maintenance'

/** Aviso de la ventana de actualización (§10 P-20). Va dentro de un <Suspense>. */
export async function MaintenanceBanner() {
  await connection()
  if (!isMaintenance()) return null
  return (
    <div
      role="status"
      className="shrink-0 border-b border-warning bg-warning/15 px-4 py-2 text-sm font-medium text-foreground"
    >
      Estamos actualizando Cita Ágil. Puedes consultar, pero no guardar cambios. Vuelve en unos
      minutos.
    </div>
  )
}
