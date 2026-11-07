import { prisma } from '@/lib/db'
import { instantToLocal } from '@/lib/time'

/** Diseño de la consola del operador §4. Solo conteos y fechas: nunca datos de los clientes del salón. */
export type Stats = {
  v: 1
  usuarios: { activos: number; archivados: number }
  salones: { activos: number; archivados: number }
  alta: string | null
  ultimoInicioSesion: string | null
  eventos: { proximos: number; creados30d: number }
  citas30d: number
  mensajes30d: { enviados: number; fallidos: number }
  documentos30d: number
}

const DIA_MS = 86_400_000

export async function stats(now: Date = new Date()): Promise<Stats> {
  const company = await prisma.company.findFirst({
    select: { timeZone: true, onboardingConfirmedAt: true },
  })
  // Sin empresa todavía no hay eventos; la zona solo decide qué es «hoy».
  const hoy = instantToLocal(now, company?.timeZone ?? 'America/Tijuana').date
  const desde = new Date(now.getTime() - 30 * DIA_MS)
  const [ua, ux, va, vx, sesion, proximos, creados, citas, enviados, fallidos, documentos] =
    await Promise.all([
      prisma.user.count({ where: { archivedAt: null } }),
      prisma.user.count({ where: { archivedAt: { not: null } } }),
      prisma.venue.count({ where: { archivedAt: null } }),
      prisma.venue.count({ where: { archivedAt: { not: null } } }),
      prisma.session.findFirst({ orderBy: { createdAt: 'desc' }, select: { createdAt: true } }),
      prisma.event.count({
        where: { status: { in: ['HOLD', 'CONFIRMED'] }, eventDate: { gte: hoy } },
      }),
      prisma.event.count({ where: { createdAt: { gte: desde } } }),
      prisma.appointment.count({ where: { createdAt: { gte: desde } } }),
      prisma.outboundMessage.count({
        where: { status: { in: ['SENT', 'ACCEPTED'] }, createdAt: { gte: desde } },
      }),
      prisma.outboundMessage.count({
        where: { status: { in: ['FAILED', 'FAILED_PROVIDER'] }, createdAt: { gte: desde } },
      }),
      prisma.issuedDocument.count({ where: { issuedAt: { gte: desde } } }),
    ])
  return {
    v: 1,
    usuarios: { activos: ua, archivados: ux },
    salones: { activos: va, archivados: vx },
    alta: company?.onboardingConfirmedAt?.toISOString() ?? null,
    ultimoInicioSesion: sesion?.createdAt.toISOString() ?? null,
    eventos: { proximos, creados30d: creados },
    citas30d: citas,
    mensajes30d: { enviados, fallidos },
    documentos30d: documentos,
  }
}
