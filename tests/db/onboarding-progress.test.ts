import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { settingsService } from '@/modules/settings/service'
import { loadOnboarding, needsOnboarding } from '@/usecases/onboarding-progress'
import { registerPayment } from '@/usecases/register-payment'
import { truncateAll } from '../helpers/db'
import {
  adminOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
} from '../helpers/scheduling-seed'

const hour = () => new Date(Date.now() + 3_600_000)

describe('loadOnboarding', () => {
  describe('instalación nueva (solo el Propietario)', () => {
    beforeEach(async () => {
      await truncateAll()
      await settingsService.ensureDefaults()
      await prisma.user.create({
        data: { id: 'u-owner', name: 'Dueña', email: 'owner@x.test', role: 'OWNER' },
      })
    })

    it('todo pendiente y el asistente es obligatorio', async () => {
      const view = await loadOnboarding(owner)
      expect(view?.progress.doneCount).toBe(0)
      expect(view?.progress.requiredDone).toBe(false)
      expect(view?.activeUsers).toBe(1)
      expect(await needsOnboarding(owner)).toBe(true)
    })

    it('Administrador y Vendedor no ven el asistente', async () => {
      expect(await loadOnboarding(adminOf('v'))).toBeNull()
      expect(await needsOnboarding(adminOf('v'))).toBe(false)
    })

    it('confirmar empresa y políticas y crear un salón cierra lo obligatorio', async () => {
      await settingsService.updateCompany(owner, { name: 'Villa' }, { confirmOnboarding: true })
      await settingsService.updateSettings(owner, { holdHours: 24 }, { confirmOnboarding: true })
      expect(await needsOnboarding(owner)).toBe(true)
      await seedVenue()
      expect(await needsOnboarding(owner)).toBe(false)
    })

    it('un salón archivado cuenta como existido: no desvía, pero Salón vuelve a pedirse', async () => {
      await settingsService.updateCompany(owner, { name: 'Villa' }, { confirmOnboarding: true })
      await settingsService.updateSettings(owner, { holdHours: 24 }, { confirmOnboarding: true })
      await prisma.venue.create({ data: { name: 'Antiguo', archivedAt: new Date() } })
      expect(await needsOnboarding(owner)).toBe(false)
      const salon = (await loadOnboarding(owner))?.progress.items.find((i) => i.id === 'salon')
      expect(salon?.done).toBe(false)
    })
  })

  describe('con operación', () => {
    beforeEach(resetScheduling)

    it('cuenta equipo, cliente, apartado y abono, y da el apartado más reciente', async () => {
      const venue = await seedVenue()
      const event = await seedHeldEvent(venue.id, { holdExpiresAt: hour() })
      await prisma.eventLine.create({
        data: {
          eventId: event.id,
          kind: 'BASE',
          description: 'Renta',
          unitAmount: 1_500_000n,
          amount: 1_500_000n,
        },
      })
      let view = await loadOnboarding(owner)
      const done = (id: string) => view?.progress.items.find((i) => i.id === id)?.done
      expect(done('equipo')).toBe(true) // u-admin y u-seller
      expect(done('cliente')).toBe(true)
      expect(done('apartado')).toBe(true)
      expect(done('abono')).toBe(false)
      expect(view?.latestBookingId).toBe(event.id)

      await registerPayment(owner, event.id, {
        idempotencyKey: randomUUID(),
        amount: '1000.00',
        method: 'CASH',
      })
      view = await loadOnboarding(owner)
      expect(done('abono')).toBe(true)
    })

    it('un borrador no cuenta como apartado', async () => {
      const venue = await seedVenue()
      await seedEvent(venue.id, { status: 'DRAFT' })
      const view = await loadOnboarding(owner)
      expect(view?.progress.items.find((i) => i.id === 'apartado')?.done).toBe(false)
      expect(view?.latestBookingId).toBeNull()
    })

    it('un apartado vencido cuenta como hito, pero «Abonar» no lo abre', async () => {
      const venue = await seedVenue()
      await seedEvent(venue.id, { status: 'EXPIRED' })
      const view = await loadOnboarding(owner)
      expect(view?.progress.items.find((i) => i.id === 'apartado')?.done).toBe(true)
      expect(view?.latestBookingId).toBeNull()
    })
  })
})
