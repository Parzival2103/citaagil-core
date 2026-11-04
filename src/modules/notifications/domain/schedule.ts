import type { TemplateKey } from './templates'

const MINUTE = 60_000

export const REMINDER_KEYS = [
  'appointment.created',
  'appointment.h1',
  'appointment.m30',
  'appointment.start',
] as const satisfies readonly TemplateKey[]

/** D-21: al reprogramar no se repite `created`; `rescheduled` sale de inmediato. */
export const RESCHEDULE_KEYS = [
  'appointment.h1',
  'appointment.m30',
  'appointment.start',
  'appointment.rescheduled',
] as const satisfies readonly TemplateKey[]

const OFFSET_MIN: Partial<Record<TemplateKey, number>> = {
  'appointment.h1': -60,
  'appointment.m30': -30,
  'appointment.start': 0,
}

export type PlannedMessage = {
  templateKey: TemplateKey
  recipientRole: 'STAFF' | 'CUSTOMER'
  scheduledFor: Date
  tooLate: boolean
}

/**
 * §8.1: un mensaje por plantilla habilitada y por rol que pida su `recipients`. `created` y
 * `rescheduled` salen ahora; los demás, relativos al inicio. Si la hora ya pasó, nacen tarde
 * (`CANCELLED(TOO_LATE)` al guardarse).
 */
export function planMessages(p: {
  keys: readonly TemplateKey[]
  templates: readonly { key: string; recipients: 'STAFF' | 'CUSTOMER' | 'BOTH'; enabled: boolean }[]
  startsAt: Date
  now: Date
}): PlannedMessage[] {
  const out: PlannedMessage[] = []
  for (const key of p.keys) {
    const template = p.templates.find((t) => t.key === key)
    if (!template?.enabled) continue
    const offset = OFFSET_MIN[key]
    const scheduledFor =
      offset === undefined ? p.now : new Date(p.startsAt.getTime() + offset * MINUTE)
    const tooLate = offset !== undefined && scheduledFor.getTime() < p.now.getTime()
    const roles: ('STAFF' | 'CUSTOMER')[] =
      template.recipients === 'BOTH' ? ['STAFF', 'CUSTOMER'] : [template.recipients]
    for (const recipientRole of roles)
      out.push({ templateKey: key, recipientRole, scheduledFor, tooLate })
  }
  return out
}
