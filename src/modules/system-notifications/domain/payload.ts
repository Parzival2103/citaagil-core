export type EventRef = {
  customerName: string
  customerPhone: string | null // 10 dígitos o null
  eventDate: string // YYYY-MM-DD local
  venueName: string
  eventType: string | null
  status: 'DRAFT' | 'QUOTED' | 'HOLD' | 'CONFIRMED' | 'EXPIRED' | 'CANCELLED' | 'COMPLETED'
}

export type EventChange =
  | { field: 'date'; before: string; after: string } // ISO local
  | { field: 'total'; before: string; after: string } // centavos, cadena
  | {
      field: 'time' | 'venue' | 'attendees' | 'line'
      before: string | null
      after: string | null
    } // texto legible
  | { field: 'cancelled' }

export type SystemNotificationPayload =
  | { kind: 'event.created'; actor: string; event: EventRef }
  | {
      kind: 'payment.registered'
      actor: string
      event: EventRef
      amount: string
      method: 'CASH' | 'TRANSFER' | 'OTHER'
      collected: string
      contracted: string
      pending: string
      confirmed: boolean
    }
  | {
      kind: 'expense.registered'
      actor: string
      concept: string
      amount: string
      event: EventRef | null
    }
  | { kind: 'event.changed'; actor: string; event: EventRef; changes: EventChange[] }

export type SystemNotificationKind = SystemNotificationPayload['kind']

export const SYSTEM_NOTIFICATION_KINDS: readonly SystemNotificationKind[] = [
  'event.created',
  'payment.registered',
  'expense.registered',
  'event.changed',
]
