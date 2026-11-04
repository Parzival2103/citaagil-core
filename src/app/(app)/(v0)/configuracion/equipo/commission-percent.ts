import { ValidationError } from '@/lib/errors'

/** Convierte puntos porcentuales enteros del formulario (0–100) a bps; rechaza decimales. */
export function commissionPercentFromForm(
  fd: FormData,
  field = 'defaultCommissionPercent',
): number {
  const raw = String(fd.get(field) ?? '').trim()
  if (raw === '') throw new ValidationError('Indica el porcentaje de comisión', field)
  if (!/^\d+$/.test(raw)) {
    throw new ValidationError('El porcentaje debe ser un número entero', field)
  }
  const pct = Number(raw)
  if (pct < 0 || pct > 100) {
    throw new ValidationError('El porcentaje debe estar entre 0 y 100', field)
  }
  return pct * 100
}
