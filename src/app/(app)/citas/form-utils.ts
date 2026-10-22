/** Texto recortado o `undefined` si el campo viene vacío. Módulo normal: no es una Server Action. */
export function optional(fd: FormData, name: string): string | undefined {
  const v = String(fd.get(name) ?? '').trim()
  return v ? v : undefined
}
