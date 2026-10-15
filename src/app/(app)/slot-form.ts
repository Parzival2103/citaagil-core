/**
 * Lee los campos de `TimeRangeFields`. En salones FULL_DAY el formulario no los muestra y aquí no
 * se envían horas; el caso de uso las ignora de todos modos (`slotTimesFor`).
 */
export function readSlotTimes(fd: FormData): {
  startLocal?: string
  endLocal?: string
  endsNextDay: boolean
} {
  const startLocal = String(fd.get('startLocal') ?? '').trim()
  const endLocal = String(fd.get('endLocal') ?? '').trim()
  return {
    ...(startLocal ? { startLocal } : {}),
    ...(endLocal ? { endLocal } : {}),
    endsNextDay: fd.get('endsNextDay') === '1',
  }
}
