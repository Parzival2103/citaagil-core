'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { MessageLine } from '../../mensajes/message-line'
import type { MessageRow } from '@/modules/notifications/queries'
import { groupAppointmentNotices } from './notice-groups'

export function AppointmentMessages({ messages }: { messages: MessageRow[] }) {
  const [open, setOpen] = useState(false)
  const groups = groupAppointmentNotices(messages)

  return (
    <div className="grid gap-3">
      {open ? null : (
        <ul className="grid gap-1 text-sm">
          {groups.map((group) => (
            <li key={group.key} className="[overflow-wrap:anywhere]">
              {group.summary}
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-11 items-center gap-1 self-start font-semibold text-primary-on-page"
      >
        {open ? 'Ocultar historial' : 'Ver historial completo'}
        <ChevronDown
          aria-hidden="true"
          className={`size-4 transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open ? (
        <div className="motion-reveal grid gap-4">
          {groups.map((group) => (
            <div key={group.key} className="grid gap-2">
              <h3 className="text-sm font-semibold">{group.label}</h3>
              <ul className="grid gap-2">
                {group.items.map((message) => (
                  <li
                    key={message.id}
                    className="rounded-card bg-background px-3 py-2 ring-1 ring-foreground/10"
                  >
                    <MessageLine message={message} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}
