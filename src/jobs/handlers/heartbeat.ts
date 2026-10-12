import { prisma } from '@/lib/db'

export async function recordHeartbeat(name: string, ok: boolean, detail?: string): Promise<void> {
  await prisma.workerHeartbeat.upsert({
    where: { name },
    update: { lastRunAt: new Date(), lastOk: ok, detail: detail ?? null },
    create: { name, lastRunAt: new Date(), lastOk: ok, detail: detail ?? null },
  })
}
