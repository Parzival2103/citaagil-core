import { prisma } from '@/lib/db'

const DAY_MS = 24 * 60 * 60 * 1000

export function checkProblems(c: {
  dlq: number
  uncertainOld: number
  documentsBad: number
}): string[] {
  const out: string[] = []
  if (c.dlq > 0)
    out.push(`${c.dlq} ${c.dlq === 1 ? 'aviso' : 'avisos'} en la cola de fallidos (reminders.dlq)`)
  if (c.uncertainOld > 0)
    out.push(
      `${c.uncertainOld} ${c.uncertainOld === 1 ? 'aviso' : 'avisos'} de WhatsApp en «incierto» por más de 24 h`,
    )
  if (c.documentsBad > 0)
    out.push(
      `${c.documentsBad} ${c.documentsBad === 1 ? 'documento' : 'documentos'} en FAILED o MISSING`,
    )
  return out
}

/** §10 Observabilidad: lo que `healthcheck.sh` no puede ver desde `/api/health`, que es público. */
export async function check(now: Date = new Date()) {
  const [dlqRow] = await prisma.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n FROM pgboss.job
    WHERE name = 'reminders.dlq' AND state IN ('created', 'retry', 'active')
  `
  const counts = {
    dlq: Number(dlqRow?.n ?? 0),
    uncertainOld: await prisma.outboundMessage.count({
      where: { status: 'UNCERTAIN', scheduledFor: { lt: new Date(now.getTime() - DAY_MS) } },
    }),
    documentsBad: await prisma.issuedDocument.count({
      where: { renderStatus: { in: ['FAILED', 'MISSING'] } },
    }),
  }
  const problems = checkProblems(counts)
  return { ok: problems.length === 0, counts, problems }
}
