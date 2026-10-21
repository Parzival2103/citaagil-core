import { truncateAll } from '../helpers/db'
import { describe, expect, it } from 'vitest'
import { getBoss } from '@/jobs/boss'
import { startWorker } from '@/jobs/worker'

describe('worker: crons de V2 (§8.3)', () => {
  it('programa holds.expire, events.complete y maintenance.cleanup', async () => {
    await truncateAll()
    const worker = await startWorker()
    try {
      const boss = await getBoss()
      const crons = new Map((await boss.getSchedules()).map((s) => [s.name, s.cron]))
      expect(crons.get('holds.expire')).toBe('* * * * *')
      expect(crons.get('events.complete')).toBe('0 * * * *')
      expect(crons.get('maintenance.cleanup')).toBe('15 9 * * *')
      expect(crons.get('reminders.reconcile')).toBe('30 9 * * *')
    } finally {
      await worker.stop()
    }
  })
})
