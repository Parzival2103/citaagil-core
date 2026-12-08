import 'dotenv/config'
import { randomUUID } from 'node:crypto'
import '../helpers/db'
import { prisma, withTx } from '@/lib/db'
import { authAccess } from '@/modules/auth-access/service'
import { commissionsService } from '@/modules/commissions/service'
import { E2E_EMAIL, E2E_PASSWORD } from '../e2e/global-setup'

const ADMIN_EMAIL = 'e2e-admin@citaagil.local'
const SELLER_EMAIL = 'e2e-seller@citaagil.local'

async function main(): Promise<void> {
  const owner = await prisma.user.findFirstOrThrow({ where: { email: E2E_EMAIL } })
  const ownerCtx = {
    actor: { kind: 'user' as const, id: owner.id, role: 'OWNER' as const, name: owner.name },
    venueIds: 'ALL' as const,
  }
  const venue = await prisma.venue.findFirstOrThrow({
    where: { name: 'Salón E2E', archivedAt: null },
  })

  if (!(await prisma.user.findFirst({ where: { email: ADMIN_EMAIL } }))) {
    await authAccess.createUser(ownerCtx, {
      email: ADMIN_EMAIL,
      name: 'Admin E2E',
      password: E2E_PASSWORD,
      role: 'ADMIN',
      venueIds: [venue.id],
      mustChangePassword: false,
    })
  }

  let seller = await prisma.user.findFirst({ where: { email: SELLER_EMAIL } })
  if (!seller) {
    const created = await authAccess.createUser(ownerCtx, {
      email: SELLER_EMAIL,
      name: 'Vendedora de prueba',
      password: E2E_PASSWORD,
      role: 'SELLER',
      venueIds: [venue.id],
      mustChangePassword: false,
    })
    seller = await prisma.user.findUniqueOrThrow({ where: { id: created.id } })
  }

  const { available } = await withTx((tx) => commissionsService.split(tx, seller!.id, new Date()))
  if (available < 20_000n) {
    const customer = await prisma.customer.create({
      data: { name: 'Cliente comisión E2E', phone: '6645550998' },
    })
    const event = await prisma.event.create({
      data: {
        customerId: customer.id,
        venueId: venue.id,
        sellerId: seller!.id,
        commissionRateBps: 1000,
        // D-36: ya ocurrido, para que haya disponible que pagar.
        status: 'COMPLETED',
        eventDate: '2026-01-17',
        timeZone: 'America/Tijuana',
      },
    })
    await prisma.commissionEntry.create({
      data: {
        eventId: event.id,
        beneficiaryUserId: seller!.id,
        rateBps: 1000,
        kind: 'ACCRUAL',
        amount: 50_000n,
        baseAmount: 500_000n,
        sourceType: 'PAYMENT',
        sourceId: randomUUID(),
      },
    })
  }

  process.stdout.write(seller!.id)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
