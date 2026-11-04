export type FieldError = { field?: string; message: string } | null

/** El mensaje solo se ve mientras el campo siga siendo el que falló y no se haya editado. */
export function visibleFieldError(
  error: FieldError,
  edited: ReadonlySet<string>,
  field: string,
): string | null {
  if (!error || error.field !== field) return null
  return edited.has(field) ? null : error.message
}

/**
 * Campo al que pertenece un control: el `data-field` del ancestro más cercano (así los turnos
 * cuentan como un solo campo) o, si no hay, su `name`.
 */
export function editedKey(target: EventTarget | null): string | null {
  if (!(target instanceof HTMLElement)) return null
  const withField = target.closest<HTMLElement>('[data-field]')
  if (withField?.dataset.field) return withField.dataset.field
  const named = target.closest<HTMLElement>('[name]')
  return named?.getAttribute('name') ?? null
}
