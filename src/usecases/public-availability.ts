import { formatLongDate } from '@/lib/calendar-format'
import { prisma } from '@/lib/db'
import { createUserRateLimit } from '@/lib/limits'
import { addLocalDays, instantToLocal, isValidLocalDate } from '@/lib/time'
import { landingQueries } from '@/modules/landing/queries'
import { DIAS } from '@/modules/landing/schemas'
import { sugerir } from '@/modules/scheduling/domain/sugerencias'
import { schedulingQueries } from '@/modules/scheduling/queries'

export const CLAVES_PUBLICAS_DISPONIBILIDAD = ['fecha', 'estado', 'sugerencias'] as const

export type PublicAvailabilityResult =
  | {
      status: 200
      body: { fecha: string; estado: 'disponible' | 'ocupado' | 'parcial'; sugerencias: string[] }
    }
  | { status: 400 | 404; body: { mensaje: string } }
  | { status: 429; body: { mensaje: string }; retryAfterSec: number }

// 18 meses ≈ 548 días.
const DIAS_MAX = 548
const MENSAJE_429 = 'Hiciste muchas consultas; intenta en un momento'
let porMinuto = createUserRateLimit({ max: 20, windowMs: 60_000 })
let porDia = createUserRateLimit({ max: 200, windowMs: 86_400_000 })

/** Solo para pruebas. */
export function resetPublicAvailabilityLimits() {
  porMinuto = createUserRateLimit({ max: 20, windowMs: 60_000 })
  porDia = createUserRateLimit({ max: 200, windowMs: 86_400_000 })
}

const NO_ENCONTRADO = { status: 404 as const, body: { mensaje: 'No encontrado' } }

/** D-31: consulta pública sin sesión. Solo devuelve fecha, estado y sugerencias (diseño §1.3). */
export async function publicAvailability(p: {
  salon: string | null
  fecha: string | null
  ip: string
  now?: Date
}): Promise<PublicAvailabilityResult> {
  const m = porMinuto.hit(p.ip)
  if (!m.ok) return { status: 429, body: { mensaje: MENSAJE_429 }, retryAfterSec: m.retryAfterSec }
  const d = porDia.hit(p.ip)
  if (!d.ok) return { status: 429, body: { mensaje: MENSAJE_429 }, retryAfterSec: d.retryAfterSec }

  const pub = await landingQueries.getPublished()
  const salon = pub?.salones.find((s) => s.id === p.salon)
  if (!pub || !salon) return NO_ENCONTRADO

  const { timeZone } = await prisma.company.findUniqueOrThrow({
    where: { id: 1 },
    select: { timeZone: true },
  })
  const hoy = instantToLocal(p.now ?? new Date(), timeZone).date
  const tope = addLocalDays(hoy, DIAS_MAX)
  if (!p.fecha || !isValidLocalDate(p.fecha) || p.fecha < hoy || p.fecha > tope) {
    return {
      status: 400,
      body: { mensaje: `Elige una fecha entre hoy y el ${formatLongDate(tope)}` },
    }
  }

  const { dias, sugerencias, semanas } = pub.content.disponibilidad
  const estados = await schedulingQueries.publicDayStates({
    venueId: salon.id,
    modo: salon.occupancyMode,
    timeZone,
    desde: addLocalDays(p.fecha, -7 * semanas),
    hasta: addLocalDays(p.fecha, 7 * semanas),
  })
  const r = sugerir({
    fecha: p.fecha,
    hoy,
    estados,
    dias: dias.map((x) => DIAS.indexOf(x)),
    cantidad: sugerencias,
    semanas,
  })
  return { status: 200, body: { fecha: p.fecha, estado: r.estado, sugerencias: r.sugerencias } }
}
