import type { EventStatus } from '@/generated/prisma/enums'
import type { VenueOption } from './scheduling-actions'

export type Line = { id: string; description: string; quantity: number; amount: string }
export type EventDetail = {
  id: string
  status: EventStatus
  eventDate: string
  startLocal: string | null
  endLocal: string | null
  endsNextDay: boolean
  attendees: number | null
  type: string | null
  notes: string | null
  cancellationChargeAmount: string | null
  holdExpiresLabel: string | null
  /** Apartado cuyo plazo ya se cumplió (con o sin dinero): la cabecera no anuncia «vence». */
  holdExpired: boolean
  /** El evento tiene una ocupación guardada (Apartado o Confirmado). */
  occupies: boolean
  customer: { name: string }
  venue: {
    id: string
    name: string
    occupancyMode: VenueOption['occupancyMode']
    capacity: number
  }
  seller: { id: string; name: string }
  lines: Line[]
}
export type CatalogOption = { id: string; name: string; price: string }
export type SellerOption = { id: string; name: string }
export type CommentRow = {
  id: string
  body: string
  authorName: string
  atLabel: string
}

export type HistoryRow = {
  id: string
  atLabel: string
  action: string
  actorName: string
  reason: string | null
}
