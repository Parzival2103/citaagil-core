import { addLocalDays, type LocalDate } from '@/lib/time'

export function rollingWindow(today: LocalDate, days: 7 | 30): { from: LocalDate; to: LocalDate } {
  return { from: today, to: addLocalDays(today, days - 1) }
}

export function dateInWindow(date: LocalDate, window: { from: LocalDate; to: LocalDate }): boolean {
  return date >= window.from && date <= window.to
}
