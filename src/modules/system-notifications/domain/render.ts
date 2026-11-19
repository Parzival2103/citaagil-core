import { formatDayMonthDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import { formatMxPhone } from '@/lib/phone-mx'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import { EVENT_STATUS_PAINT } from '@/modules/scheduling/status-paint'
import type {
  EventChange,
  EventRef,
  SystemNotificationKind,
  SystemNotificationPayload,
} from './payload'

export const SYSTEM_NOTIFICATION_LABEL: Record<SystemNotificationKind, string> = {
  'event.created': 'Evento registrado',
  'payment.registered': 'Abono registrado',
  'expense.registered': 'Gasto registrado',
  'event.changed': 'Cambio de detalles',
}

const money = (cents: string) => formatMoney(BigInt(cents))
const line = (icon: string, text: string | null | undefined) => (text ? `${icon} ${text}` : null)
const join = (head: string, rows: (string | null)[]) =>
  [head, '', ...rows.filter((r): r is string => r !== null)].join('\n')

function customerLine(e: EventRef): string {
  return e.customerPhone ? `${e.customerName} · ${formatMxPhone(e.customerPhone)}` : e.customerName
}

function changeLine(c: EventChange): string {
  switch (c.field) {
    case 'date':
      return `🗓️ Fecha: ${formatDayMonthDate(c.before)} → ${formatDayMonthDate(c.after)}`
    case 'total':
      return `💲 Total: ${money(c.before)} → ${money(c.after)}`
    case 'time':
      return `🕐 Horario: ${c.before ?? '—'} → ${c.after ?? '—'}`
    case 'venue':
      return `🗺️ Salón: ${c.before ?? '—'} → ${c.after ?? '—'}`
    case 'attendees':
      return `👥 Asistentes: ${c.before ?? '—'} → ${c.after ?? '—'}`
    case 'line':
      return `🧩 ${c.after ?? c.before ?? ''}`.trimEnd()
    case 'cancelled':
      return '🚫 Evento cancelado'
  }
}

export function renderSystemNotification(p: SystemNotificationPayload): string {
  switch (p.kind) {
    case 'event.created':
      return join('🆕 Nuevo evento registrado', [
        line(
          '📌',
          [p.event.eventType, EVENT_STATUS_PAINT[p.event.status].label].filter(Boolean).join(' · '),
        ),
        line('👤', customerLine(p.event)),
        line('🗓️', formatDayMonthDate(p.event.eventDate)),
        line('🗺️', p.event.venueName),
        line('✍️', `Registró: ${p.actor}`),
      ])
    case 'payment.registered':
      return join('💰 Nuevo abono registrado', [
        line('👤', `${p.event.customerName} · ${formatDayMonthDate(p.event.eventDate)}`),
        line('💵', `Abono: ${money(p.amount)} (${PAYMENT_METHOD_LABEL[p.method]})`),
        line(
          '📊',
          `Pagado ${money(p.collected)} de ${money(p.contracted)} · Pendiente ${money(p.pending)}`,
        ),
        p.confirmed ? '✅ El evento quedó confirmado' : null,
        line('✍️', `Registró: ${p.actor}`),
      ])
    case 'expense.registered':
      return join('🧾 Nuevo gasto registrado', [
        line('📝', p.concept),
        line('💵', money(p.amount)),
        p.event
          ? line(
              '👤',
              `Evento de ${p.event.customerName} · ${formatDayMonthDate(p.event.eventDate)}`,
            )
          : null,
        line('✍️', `Registró: ${p.actor}`),
      ])
    case 'event.changed':
      return join('✏️ Cambio en el evento', [
        line('👤', p.event.customerName),
        ...p.changes.map(changeLine),
        line('✍️', `Cambió: ${p.actor}`),
      ])
  }
}
