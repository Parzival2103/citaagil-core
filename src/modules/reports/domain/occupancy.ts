export function occupancyPercent(sold: number, sellable: number): number | null {
  if (sellable === 0) return null
  return Math.round((sold / sellable) * 100)
}

const SHIFTS_NOTE = 'Este salón se renta por turnos y todavía no se aparta desde la app.'

export function occupancyOf(input: {
  venueName: string
  mode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'
  soldDates: number
  sellableDates: number
}): {
  venueName: string
  mode: string
  soldDates: number | null
  sellableDates: number | null
  percent: number | null
  note: string | null
} {
  if (input.mode === 'SHIFTS') {
    return {
      venueName: input.venueName,
      mode: input.mode,
      soldDates: null,
      sellableDates: null,
      percent: null,
      note: SHIFTS_NOTE,
    }
  }
  return {
    venueName: input.venueName,
    mode: input.mode,
    soldDates: input.soldDates,
    sellableDates: input.sellableDates,
    percent: occupancyPercent(input.soldDates, input.sellableDates),
    note: null,
  }
}
