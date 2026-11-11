import type { Entidad, PlanImport, Conteo } from './decidir'
import type { Incidencia } from './tipos'
export type Reporte = {
  v: 1
  runId: string
  sistema: string
  modo: 'check' | 'dry-run' | 'apply'
  inicio: string
  fin: string
  version: string
  conteos: Record<Entidad, Conteo>
  eventosPorEstado: Record<string, number>
  canceladosConDinero: { eventos: number; suma: string }
  apartadosSinAbono: { clave: string; venceEl: string }[]
  totales: {
    abonos: Record<'CASH' | 'TRANSFER' | 'OTHER', string>
    gastos: string
    contratado: string
    omitidos: { abonos: string; gastos: string }
    rechazados: { abonos: string; gastos: string }
  }
  incidencias: Incidencia[]
  error: string | null
}

export function centavosAPesos(c: bigint): string {
  const neg = c < 0n
  const a = neg ? -c : c
  return `${neg ? '-' : ''}${a / 100n}.${(a % 100n).toString().padStart(2, '0')}`
}

const ARCH: Record<Entidad, Incidencia['archivo']> = {
  clientes: 'clientes',
  eventos: 'eventos',
  abonos: 'abonos',
  gastos: 'gastos',
}

export function armarReporte(p: {
  runId: string
  sistema: string
  modo: Reporte['modo']
  inicio: Date
  fin: Date
  version: string
  leidas: Record<Entidad, number>
  plan: PlanImport | null
  incidencias: Incidencia[]
  rechazadosImporte: { abonos: bigint; gastos: bigint }
  ya: Record<Entidad, number>
  error?: string
}): Reporte {
  const contar = (e: Entidad, entran: number): Conteo => {
    const de = p.incidencias.filter((i) => i.archivo === ARCH[e])
    return {
      leidas: p.leidas[e],
      entran,
      yaImportadas: p.ya[e],
      omitidas: de.filter((i) => i.nivel === 'omitida').length,
      rechazadas: de.filter((i) => i.nivel === 'rechazo').length,
      avisos: de.filter((i) => i.nivel === 'aviso').length,
    }
  }
  const plan = p.plan
  const porMetodo = { CASH: 0n, TRANSFER: 0n, OTHER: 0n }
  for (const a of plan?.abonos ?? []) porMetodo[a.data.method] += a.data.amount
  const porEstado: Record<string, number> = {}
  for (const e of plan?.eventos ?? [])
    porEstado[e.data.status] = (porEstado[e.data.status] ?? 0) + 1
  // §4.3: eventos nuevos cancelados que reciben abonos POSTED, y la suma de esos abonos.
  const cancelados = new Set(
    (plan?.eventos ?? []).filter((e) => e.data.status === 'CANCELLED').map((e) => e.clave),
  )
  const conDinero = new Set<string>()
  let sumaCancelados = 0n
  for (const a of plan?.abonos ?? []) {
    if ('nuevo' in a.evento && a.data.status === 'POSTED' && cancelados.has(a.evento.nuevo)) {
      conDinero.add(a.evento.nuevo)
      sumaCancelados += a.data.amount
    }
  }
  return {
    // `v` y `runId` van primero: `importar-remote.sh` reconoce el reporte por `{"v":1,"runId":`.
    v: 1,
    runId: p.runId,
    sistema: p.sistema,
    modo: p.modo,
    inicio: p.inicio.toISOString(),
    fin: p.fin.toISOString(),
    version: p.version,
    conteos: {
      clientes: contar(
        'clientes',
        (plan?.clientes ?? []).reduce((n, c) => n + 1 + c.alias.length, 0) +
          (plan?.aliasPrevios.length ?? 0),
      ),
      eventos: contar('eventos', plan?.eventos.length ?? 0),
      abonos: contar('abonos', plan?.abonos.length ?? 0),
      gastos: contar('gastos', plan?.gastos.length ?? 0),
    },
    eventosPorEstado: porEstado,
    canceladosConDinero: { eventos: conDinero.size, suma: centavosAPesos(sumaCancelados) },
    apartadosSinAbono: (plan?.eventos ?? [])
      .filter(
        (e) =>
          e.data.status === 'HOLD' &&
          !(plan?.abonos ?? []).some(
            (a) => 'nuevo' in a.evento && a.evento.nuevo === e.clave && a.data.status === 'POSTED',
          ),
      )
      .map((e) => ({ clave: e.clave, venceEl: e.data.holdExpiresAt!.toISOString() })),
    totales: {
      abonos: {
        CASH: centavosAPesos(porMetodo.CASH),
        TRANSFER: centavosAPesos(porMetodo.TRANSFER),
        OTHER: centavosAPesos(porMetodo.OTHER),
      },
      gastos: centavosAPesos((plan?.gastos ?? []).reduce((s, g) => s + g.data.amount, 0n)),
      contratado: centavosAPesos(
        (plan?.eventos ?? []).reduce((s, e) => s + e.lineas.reduce((t, l) => t + l.amount, 0n), 0n),
      ),
      omitidos: {
        abonos: centavosAPesos(plan?.omitidos.abonos ?? 0n),
        gastos: centavosAPesos(plan?.omitidos.gastos ?? 0n),
      },
      rechazados: {
        abonos: centavosAPesos(p.rechazadosImporte.abonos),
        gastos: centavosAPesos(p.rechazadosImporte.gastos),
      },
    },
    incidencias: p.incidencias,
    error: p.error ?? null,
  }
}

export function codigoSalida(r: Pick<Reporte, 'incidencias' | 'error'>): 0 | 1 | 3 {
  if (r.error) return 1
  return r.incidencias.some((i) => i.nivel !== 'omitida') ? 3 : 0
}

export function resumenTexto(r: Reporte): string {
  const l: string[] = [`Importación ${r.sistema} · ${r.modo} · ${r.runId}`]
  for (const [e, c] of Object.entries(r.conteos))
    l.push(
      `${e}: leídas ${c.leidas} · entran ${c.entran} · ya importadas ${c.yaImportadas} · omitidas ${c.omitidas} · rechazadas ${c.rechazadas} · avisos ${c.avisos}`,
    )
  l.push(
    `Eventos por estado: ${
      Object.entries(r.eventosPorEstado)
        .map(([k, v]) => `${k} ${v}`)
        .join(' · ') || 'ninguno'
    }`,
  )
  l.push(`Cancelados con dinero: ${r.canceladosConDinero.eventos} · $${r.canceladosConDinero.suma}`)
  l.push(
    `Abonos: efectivo $${r.totales.abonos.CASH} · transferencia $${r.totales.abonos.TRANSFER} · otro $${r.totales.abonos.OTHER}`,
  )
  l.push(`Gastos $${r.totales.gastos} · contratado $${r.totales.contratado}`)
  for (const a of r.apartadosSinAbono) l.push(`Apartado sin abono ${a.clave}: vence ${a.venceEl}`)
  for (const i of r.incidencias.filter((x) => x.nivel !== 'omitida'))
    l.push(`${i.nivel} ${i.archivo}:${i.fila} ${i.clave ?? '—'} ${i.codigo}: ${i.motivo}`)
  if (r.modo === 'check')
    l.push(
      'check no ve la base: choques, salones, correos, estados finales y omitidas se revisan con run --dry-run',
    )
  if (r.error) l.push(`ERROR: ${r.error}`)
  return l.join('\n')
}
