import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { createElement, type ReactNode } from 'react'
import { prerender } from 'react-dom/static'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET as getDocument } from '@/app/api/documents/[id]/route'
import { GET as getExport } from '@/app/api/exports/[report]/route'
import { GET as getProof } from '@/app/api/payment-proofs/[paymentId]/route'
import { POST as postProof } from '@/app/api/payment-proofs/route'
import ClienteFichaPage from '@/app/(app)/clientes/[id]/page'
import CitaPage from '@/app/(app)/citas/[id]/page'
import NuevaCitaPage from '@/app/(app)/citas/nueva/page'
import CitasPage from '@/app/(app)/citas/page'
import InicioPage from '@/app/(app)/(v0)/inicio/page'
import { MessageLine } from '@/app/(app)/mensajes/message-line'
import { systemCtx, type Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma, withTx } from '@/lib/db'
import type { PlanName } from '@/lib/plan'
import {
  CANCEL_REASON_LABEL,
  MESSAGE_TEMPLATE_DEFAULTS,
} from '@/modules/notifications/domain/templates'
import { notificationsQueries } from '@/modules/notifications/queries'
import { reportsQueries } from '@/modules/reports/queries'
import { acceptPayment } from '@/usecases/accept-payment'
import { adjustCommission } from '@/usecases/adjust-commission'
import { confirmWithoutDeposit } from '@/usecases/confirm-without-deposit'
import { openDocument } from '@/usecases/document-access'
import { issueReceiptInTx } from '@/usecases/issue-document'
import { openPaymentProof } from '@/usecases/open-payment-proof'
import { reconcileReminders } from '@/usecases/poll-reminder'
import { registerExpense } from '@/usecases/register-expense'
import { registerPayment } from '@/usecases/register-payment'
import { rejectPayment } from '@/usecases/reject-payment'
import { RENDER_ACTOR, renderDocument } from '@/usecases/render-document'
import { retryMessage } from '@/usecases/retry-message'
import { REMINDER_ACTOR, sendReminder } from '@/usecases/send-reminder'
import { stagePaymentProof } from '@/usecases/stage-payment-proof'
import { updateMessageTemplate } from '@/usecases/update-message-template'
import { voidExpense } from '@/usecases/void-expense'
import { voidRefund } from '@/usecases/void-refund'
import {
  assign,
  clearReminderJobs,
  jobsOf,
  messagesOf,
  scheduleIn,
  seedCustomer,
} from '../helpers/appointments-seed'
import { seedPaidReceipt } from '../helpers/documents-seed'
import { pngBytes, removeTestProofFiles, stageTestProof } from '../helpers/proofs-seed'
import {
  adminOf,
  owner,
  resetScheduling,
  seedHeldEvent,
  seedEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const active = { name: 'max' as PlanName }
const session = vi.hoisted(() => ({ ctx: null as Ctx | null }))
vi.mock('@/lib/authz/server', () => ({
  requireCtx: async () => {
    if (!session.ctx) throw new Error('sin sesión de prueba')
    return session.ctx
  },
  getCtx: async () => session.ctx,
}))
vi.mock('@/lib/plan', async () => {
  const actual = await vi.importActual<typeof import('@/lib/plan')>('@/lib/plan')
  return {
    ...actual,
    currentPlan: () =>
      actual.resolvePlan(
        active.name === 'starter'
          ? { PLAN: 'starter', MAX_VENUES: 1, MAX_USERS: 3 }
          : active.name === 'plus'
            ? { PLAN: 'plus', MAX_VENUES: 3, MAX_USERS: 8 }
            : { PLAN: 'max', MAX_VENUES: 5, MAX_USERS: 20 },
      ),
  }
})

const sys = systemCtx(RENDER_ACTOR)

const salonExpense = {
  idempotencyKey: '00000000-0000-4000-8000-0000000000b2',
  amount: '100',
  category: 'MAINTENANCE' as const,
  method: 'CASH' as const,
  concept: 'Foco',
}

async function registerSalonExpense() {
  const venue = await seedVenue()
  return registerExpense(adminOf(venue.id), { ...salonExpense, venueId: venue.id })
}

async function readyReceipt() {
  const seeded = await seedPaidReceipt()
  await renderDocument(sys, seeded.doc.id)
  const doc = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: seeded.doc.id } })
  return { ...seeded, doc, file: path.join(env.FILES_DIR, doc.pdfPath!) }
}

async function bookVisit() {
  const venue = await seedVenue()
  await assign('u-seller', venue.id)
  const customer = await seedCustomer()
  return scheduleIn(sellerOf(venue.id), {
    customerId: customer.id,
    minutes: 180,
    venueId: venue.id,
  })
}

const inOneHour = () => new Date(Date.now() + 3_600_000)

function isNotFound(error: unknown): boolean {
  return (
    error instanceof Error &&
    'digest' in error &&
    (error as { digest?: string }).digest === 'NEXT_HTTP_ERROR_FALLBACK;404'
  )
}

function walk(
  node: unknown,
  visit: (props: Record<string, unknown>) => void,
  seen = new Set<unknown>(),
) {
  if (node == null || typeof node !== 'object') return
  if (seen.has(node)) return
  seen.add(node)
  if (Array.isArray(node)) {
    for (const item of node) walk(item, visit, seen)
    return
  }
  const props = (node as { props?: Record<string, unknown> }).props
  if (!props) return
  visit(props)
  for (const value of Object.values(props)) walk(value, visit, seen)
}

function collectText(value: unknown, text: string[]) {
  if (typeof value === 'string') text.push(value)
  else if (Array.isArray(value)) for (const item of value) collectText(item, text)
}

function citaLinks(node: ReactNode) {
  const hrefs: string[] = []
  const text: string[] = []
  walk(node, (props) => {
    if (typeof props.href === 'string') hrefs.push(props.href)
    collectText(props.children, text)
  })
  return { hrefs, text }
}

async function htmlOf(node: ReactNode): Promise<string> {
  const { prelude } = await prerender(node)
  const reader = prelude.getReader()
  const chunks: Uint8Array[] = []
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (value) chunks.push(value)
  }
  return Buffer.concat(chunks).toString('utf8')
}

async function heldWithPrice() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: inOneHour() })
  await prisma.eventLine.create({
    data: {
      eventId: event.id,
      kind: 'BASE',
      description: 'Renta',
      unitAmount: 1_500_000n,
      amount: 1_500_000n,
    },
  })
  return { venue, event }
}

async function pendingTransfer() {
  active.name = 'max'
  const { event } = await heldWithPrice()
  const proof = await stageTestProof(owner)
  const { paymentId } = await registerPayment(owner, event.id, {
    idempotencyKey: randomUUID(),
    amount: '100.00',
    method: 'TRANSFER',
    proofId: proof.proofId,
  })
  return { event, paymentId }
}

const cobrosDenied = { code: 'FORBIDDEN', message: 'Tu plan no incluye Cobros' }

describe('puertas de plan', () => {
  beforeEach(async () => {
    active.name = 'max'
    session.ctx = owner
    await resetScheduling()
  })

  it.each(['starter', 'plus'] as const)(
    '%s rechaza un gasto de salón y no inserta',
    async (name) => {
      active.name = name
      await expect(registerSalonExpense()).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: 'Tu plan no incluye gastos',
      })
      expect(await prisma.expense.count()).toBe(0)
    },
  )

  it('max inserta el gasto de salón', async () => {
    active.name = 'max'
    await registerSalonExpense()
    expect(await prisma.expense.count()).toBe(1)
  })

  it.each(['starter', 'plus'] as const)(
    '%s no anula un gasto de salón nacido en Max',
    async (name) => {
      active.name = 'max'
      const { expenseId } = await registerSalonExpense()
      const expense = await prisma.expense.findUniqueOrThrow({ where: { id: expenseId } })
      if (!expense.venueId) throw new Error('gasto de salón sin salón')
      active.name = name
      await expect(
        voidExpense(adminOf(expense.venueId), expenseId, {
          idempotencyKey: randomUUID(),
          reason: 'No debería anularse',
        }),
      ).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: 'Tu plan no incluye gastos',
      })
      expect((await prisma.expense.findUniqueOrThrow({ where: { id: expenseId } })).status).toBe(
        'POSTED',
      )
      expect(await prisma.expenseVoid.count({ where: { expenseId } })).toBe(0)
    },
  )

  it.each(['starter', 'plus'] as const)(
    '%s rechaza un ajuste de comisión y no inserta',
    async (name) => {
      active.name = name
      const venue = await seedVenue()
      const event = await seedEvent(venue.id, { status: 'CONFIRMED' })
      await expect(
        adjustCommission(adminOf(venue.id), event.id, {
          idempotencyKey: randomUUID(),
          beneficiaryUserId: 'u-seller',
          amount: '-100',
          reason: 'No debería pasar',
        }),
      ).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: 'Tu plan no incluye comisiones',
      })
      expect(await prisma.commissionEntry.count()).toBe(0)
    },
  )

  it('starter no descarga un documento', async () => {
    const { doc } = await readyReceipt()
    active.name = 'starter'
    await expect(openDocument(owner, doc.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Tu plan no incluye documentos',
    })
  })

  it('max descarga sin fallo de plan', async () => {
    active.name = 'max'
    const { doc } = await readyReceipt()
    await expect(openDocument(owner, doc.id)).resolves.toMatchObject({ kind: 'file' })
  })

  it('starter no agenda una cita', async () => {
    active.name = 'starter'
    await expect(bookVisit()).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Tu plan no incluye citas',
    })
    expect(await prisma.appointment.count()).toBe(0)
  })

  it('plus agenda la cita sin avisos', async () => {
    active.name = 'plus'
    await clearReminderJobs()
    const { appointmentId } = await bookVisit()
    expect(await prisma.appointment.count()).toBe(1)
    expect(await messagesOf(appointmentId)).toHaveLength(0)
    expect(await jobsOf('reminders.send')).toBe(0)
  })

  it('max agenda la cita y deja avisos', async () => {
    active.name = 'max'
    const { appointmentId } = await bookVisit()
    expect(await prisma.appointment.count()).toBe(1)
    expect(await messagesOf(appointmentId)).not.toHaveLength(0)
  })

  it('plus lee movimientos de caja y sigue sin el reporte de pendiente', async () => {
    active.name = 'plus'
    const venue = await seedVenue()
    const range = { from: new Date('2026-10-01T07:00:00Z'), to: new Date('2026-11-01T07:00:00Z') }
    await expect(reportsQueries.movements(owner, { ...range, venueId: venue.id })).resolves.toEqual(
      [],
    )
    await expect(reportsQueries.daily(owner, range)).resolves.toEqual([])
    await expect(
      reportsQueries.pendingCollection(owner, {
        today: '2026-10-28',
        timeZone: 'America/Tijuana',
        venueId: venue.id,
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Tu plan no incluye reportes',
    })
  })

  it('plus cancela un aviso pendiente nacido en Max con PLAN', async () => {
    active.name = 'max'
    const { appointmentId } = await bookVisit()
    const pending = (await messagesOf(appointmentId))[0]!
    expect(pending.status).toBe('PENDING')
    active.name = 'plus'
    expect(await sendReminder(systemCtx(REMINDER_ACTOR), pending.id, { finalAttempt: false })).toBe(
      'cancelled',
    )
    expect(
      await prisma.outboundMessage.findUniqueOrThrow({ where: { id: pending.id } }),
    ).toMatchObject({
      status: 'CANCELLED',
      cancelReason: 'PLAN',
    })
  })
})

describe('compuertas que el plan original no cerraba', () => {
  beforeEach(async () => {
    active.name = 'max'
    session.ctx = owner
    await resetScheduling()
  })
  afterEach(removeTestProofFiles)

  it('Starter no emite documento al confirmar sin anticipo', async () => {
    active.name = 'starter'
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: inOneHour() })
    await confirmWithoutDeposit(owner, event.id, { reason: 'Cliente de confianza' })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe(
      'CONFIRMED',
    )
    expect(await prisma.issuedDocument.count()).toBe(0)
  })

  it('el punto único de emisión no crea un recibo en Starter', async () => {
    active.name = 'starter'
    const { event } = await heldWithPrice()
    const { paymentId } = await registerPayment(owner, event.id, {
      idempotencyKey: randomUUID(),
      amount: '100.00',
      method: 'CASH',
    })
    expect(await prisma.issuedDocument.count()).toBe(0)
    await withTx((tx) =>
      issueReceiptInTx(tx, owner, {
        eventId: event.id,
        paymentId,
        reviewStatus: 'ACCEPTED',
      }),
    )
    expect(await prisma.issuedDocument.count()).toBe(0)
  })

  it('Starter no confirma solo al cubrir el anticipo y deja un ACCRUAL', async () => {
    active.name = 'starter'
    const { event } = await heldWithPrice()
    await registerPayment(owner, event.id, {
      idempotencyKey: randomUUID(),
      amount: '4500.00',
      method: 'CASH',
    })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    expect(await prisma.commissionEntry.count({ where: { kind: 'ACCRUAL' } })).toBe(1)
    expect(await prisma.issuedDocument.count()).toBe(0)
  })

  it('Plus confirma solo al cubrir el anticipo', async () => {
    active.name = 'plus'
    const { event } = await heldWithPrice()
    await registerPayment(owner, event.id, {
      idempotencyKey: randomUUID(),
      amount: '4500.00',
      method: 'CASH',
    })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe(
      'CONFIRMED',
    )
  })

  it.each(['starter', 'plus'] as const)('confirmar a mano funciona en %s', async (name) => {
    active.name = name
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: inOneHour() })
    await confirmWithoutDeposit(owner, event.id, { reason: 'Cliente de confianza' })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe(
      'CONFIRMED',
    )
  })

  it('Starter rechaza aceptar, rechazar y bajar el comprobante de un abono nacido en Max', async () => {
    const { event, paymentId } = await pendingTransfer()
    active.name = 'starter'
    await expect(
      acceptPayment(owner, paymentId, { idempotencyKey: randomUUID() }),
    ).rejects.toMatchObject(cobrosDenied)
    await expect(
      rejectPayment(owner, paymentId, { idempotencyKey: randomUUID(), reason: 'No coincide' }),
    ).rejects.toMatchObject(cobrosDenied)
    await expect(openPaymentProof(owner, paymentId)).rejects.toMatchObject(cobrosDenied)
    const download = await getProof(new Request(`http://local/api/payment-proofs/${paymentId}`), {
      params: Promise.resolve({ paymentId }),
    })
    expect(download.status).toBe(403)
    expect(await download.json()).toEqual({
      error: 'FORBIDDEN',
      message: 'Tu plan no incluye Cobros',
    })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe(
      'PENDING_REVIEW',
    )
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
  })

  it('Plus sigue pudiendo abrir un comprobante que no existe como no encontrado', async () => {
    active.name = 'plus'
    await expect(openPaymentProof(owner, randomUUID())).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('Starter no sube un comprobante', async () => {
    active.name = 'starter'
    await expect(stagePaymentProof(owner, await pngBytes())).rejects.toMatchObject(cobrosDenied)
    const form = new FormData()
    const png = Uint8Array.from(await pngBytes())
    form.set('file', new File([png], 'proof.png', { type: 'image/png' }))
    const draft = new Request('http://local/api/payment-proofs', { method: 'POST', body: form })
    const buf = await draft.arrayBuffer()
    const posted = await postProof(
      new Request('http://local/api/payment-proofs', {
        method: 'POST',
        headers: {
          'content-type': draft.headers.get('content-type') ?? '',
          'content-length': String(buf.byteLength),
        },
        body: buf,
      }),
    )
    expect(posted.status).toBe(403)
    const postedBody = (await posted.json()) as { error: string; message: string }
    expect(postedBody.error).toBe('FORBIDDEN')
    expect(postedBody.message.startsWith('Tu plan no incluye')).toBe(true)
    expect(await prisma.paymentProof.count()).toBe(0)
  })

  it('Starter no anula una devolución', async () => {
    active.name = 'starter'
    await expect(
      voidRefund(owner, randomUUID(), { idempotencyKey: randomUUID(), reason: 'No debería' }),
    ).rejects.toMatchObject(cobrosDenied)
  })

  it('Plus no anula una devolución inexistente por el plan', async () => {
    active.name = 'plus'
    await expect(
      voidRefund(owner, randomUUID(), { idempotencyKey: randomUUID(), reason: 'No existe' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('la descarga de un documento en Starter es 403 y en Plus vuelve a salir', async () => {
    const { doc } = await readyReceipt()
    active.name = 'starter'
    const denied = await getDocument(new Request(`http://local/api/documents/${doc.id}`), {
      params: Promise.resolve({ id: doc.id }),
    })
    expect(denied.status).toBe(403)
    const deniedBody = (await denied.json()) as { error: string; message: string }
    expect(deniedBody.error).toBe('FORBIDDEN')
    expect(deniedBody.message.startsWith('Tu plan no incluye')).toBe(true)
    expect(deniedBody.message).not.toContain('Módulo apagado')
    active.name = 'plus'
    const again = await getDocument(new Request(`http://local/api/documents/${doc.id}`), {
      params: Promise.resolve({ id: doc.id }),
    })
    expect(again.status).toBe(200)
    expect(again.headers.get('content-type')).toContain('application/pdf')
  })

  it('el exporte en Plus responde con el rechazo del plan', async () => {
    active.name = 'plus'
    const res = await getExport(new Request('http://local/api/exports/flujo'), {
      params: Promise.resolve({ report: 'flujo' }),
    })
    expect(res.status).toBe(403)
    const body = (await res.json()) as { error: string; message: string }
    expect(body.error).toBe('FORBIDDEN')
    expect(body.message.startsWith('Tu plan no incluye')).toBe(true)
    expect(body.message).not.toContain('Módulo apagado')
  })

  it('en Plus el cron no revisa y el envío queda con la etiqueta del plan', async () => {
    active.name = 'max'
    const { appointmentId } = await bookVisit()
    const messages = await messagesOf(appointmentId)
    expect(messages.length).toBeGreaterThan(1)
    const pending = messages[0]!
    const watched = messages[1]!
    await prisma.outboundMessage.update({
      where: { id: watched.id },
      data: {
        status: 'ACCEPTED',
        providerMessageId: 'prov-plan',
        acceptedAt: new Date(Date.now() - 2 * 24 * 3_600_000),
      },
    })
    active.name = 'plus'
    expect(await reconcileReminders(systemCtx(REMINDER_ACTOR))).toEqual({ checked: 0 })
    expect(
      await prisma.outboundMessage.findUniqueOrThrow({ where: { id: watched.id } }),
    ).toMatchObject({
      status: 'ACCEPTED',
    })
    expect(await sendReminder(systemCtx(REMINDER_ACTOR), pending.id, { finalAttempt: false })).toBe(
      'cancelled',
    )
    active.name = 'max'
    const row = (await notificationsQueries.list(owner, 'cancelados')).find(
      (m) => m.id === pending.id,
    )
    expect(row?.cancelReason).toBe('PLAN')
    expect(CANCEL_REASON_LABEL.PLAN).toBe('Tu plan no incluye avisos de WhatsApp')
    expect(renderToStaticMarkup(createElement(MessageLine, { message: row! }))).toContain(
      'Tu plan no incluye avisos de WhatsApp',
    )
  })

  it('Plus no reintenta un aviso ni edita una plantilla', async () => {
    active.name = 'plus'
    await expect(
      retryMessage(owner, randomUUID(), { idempotencyKey: randomUUID() }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Tu plan no incluye avisos de WhatsApp',
    })
    await expect(
      updateMessageTemplate(owner, {
        key: 'appointment.created',
        body: MESSAGE_TEMPLATE_DEFAULTS['appointment.created'],
        recipients: 'BOTH',
        enabled: true,
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Tu plan no incluye avisos de WhatsApp',
    })
  })

  it('Starter responde 404 en las tres rutas de citas', async () => {
    active.name = 'max'
    const venue = await seedVenue()
    await assign('u-seller', venue.id)
    const customer = await seedCustomer()
    const { appointmentId } = await scheduleIn(sellerOf(venue.id), {
      customerId: customer.id,
      minutes: 180,
      venueId: venue.id,
    })
    active.name = 'starter'
    await expect(CitasPage({ searchParams: Promise.resolve({}) })).rejects.toSatisfy(isNotFound)
    await expect(NuevaCitaPage({ searchParams: Promise.resolve({}) })).rejects.toSatisfy(isNotFound)
    await expect(CitaPage({ params: Promise.resolve({ id: appointmentId }) })).rejects.toSatisfy(
      isNotFound,
    )
  })

  it('la ficha del cliente en Starter no muestra citas', async () => {
    active.name = 'max'
    const venue = await seedVenue()
    await assign('u-seller', venue.id)
    const customer = await seedCustomer()
    const { appointmentId } = await scheduleIn(sellerOf(venue.id), {
      customerId: customer.id,
      minutes: 180,
      venueId: venue.id,
    })
    active.name = 'starter'
    const withVisit = citaLinks(
      await ClienteFichaPage({ params: Promise.resolve({ id: customer.id }) }),
    )
    expect(withVisit.text.join(' ')).not.toContain('Nueva cita')
    expect(withVisit.hrefs.some((href) => href.includes('/citas'))).toBe(false)
    expect(withVisit.hrefs).not.toContain(`/citas/${appointmentId}`)

    const bare = await seedCustomer('6645550901', 'Sin citas')
    const empty = citaLinks(await ClienteFichaPage({ params: Promise.resolve({ id: bare.id }) }))
    expect(empty.text.join(' ')).not.toContain('Nueva cita')
    expect(empty.hrefs.some((href) => href.includes('/citas'))).toBe(false)

    active.name = 'plus'
    const plus = citaLinks(await ClienteFichaPage({ params: Promise.resolve({ id: customer.id }) }))
    expect(plus.text.filter((line) => line === 'Nueva cita')).toHaveLength(2)
    expect(plus.hrefs).toContain(`/citas/nueva?cliente=${customer.id}`)
    expect(plus.hrefs).toContain(`/citas/${appointmentId}`)
  })

  it('Inicio en Starter no muestra agendar ni próximas citas, y en Plus sí', async () => {
    active.name = 'starter'
    const starterHtml = await htmlOf(await InicioPage({ searchParams: Promise.resolve({}) }))
    expect(starterHtml).not.toContain('Agendar cita')
    expect(starterHtml).not.toContain('Próximas citas')
    active.name = 'plus'
    const plusHtml = await htmlOf(await InicioPage({ searchParams: Promise.resolve({}) }))
    expect(plusHtml).toContain('Agendar cita')
    expect(plusHtml).toContain('Próximas citas')
  })
})
