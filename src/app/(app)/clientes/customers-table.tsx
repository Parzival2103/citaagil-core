import Link from 'next/link'
import type { DataListItem } from '@/components/ui/data-list'

export const STAGE_LABEL: Record<string, string> = {
  CONTACTADO: 'Contactado',
  COTIZADO: 'Cotizado',
  SEGUIMIENTO: 'Seguimiento',
  GANADO: 'Ganado',
  PERDIDO: 'Perdido',
}

export const CUSTOMER_COLUMNS = ['Nombre', 'Teléfono', 'Etapa']

/** Filas de solo lectura (enlaces y texto): lista en móvil, tabla en `lg` (decisión 14). */
export function customerItems(
  customers: { id: string; name: string; phone: string; pipelineStage: string }[],
): DataListItem[] {
  return customers.map((c) => {
    const stage = STAGE_LABEL[c.pipelineStage] ?? c.pipelineStage
    return {
      id: c.id,
      href: `/clientes/${c.id}`,
      title: c.name,
      meta: `${c.phone} · ${stage}`,
      cells: [
        <Link
          key="n"
          href={`/clientes/${c.id}`}
          className="block min-h-11 py-3 font-semibold [overflow-wrap:anywhere]"
        >
          {c.name}
        </Link>,
        c.phone,
        stage,
      ],
    }
  })
}
