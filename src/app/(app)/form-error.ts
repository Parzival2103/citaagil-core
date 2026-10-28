import { unstable_rethrow } from 'next/navigation'
import { ZodError } from 'zod'
import { isAppError } from '@/lib/errors'
import { fail, toResult, type Result } from '@/lib/result'

const ENGLISH_ZOD = /^(Too small:|Too big:|Invalid email address|Invalid input:|Invalid option:)/

function spanishMessage(field: string, message: string): string {
  if (message.startsWith('Too small:')) {
    if (field === 'password') return 'La contraseña debe tener al menos 10 caracteres.'
    if (field === 'name' && message.includes('>=1')) return 'Indica el nombre.'
    if (field === 'name') return 'El nombre debe tener al menos 2 caracteres.'
    if (field === 'capacity') return 'La capacidad no puede ser negativa.'
    if (field === 'bufferBeforeMin') return 'El montaje no puede ser negativo.'
    if (field === 'bufferAfterMin') return 'La limpieza no puede ser negativa.'
    return 'El valor es demasiado corto.'
  }
  if (message.startsWith('Too big:')) {
    if (field === 'name') return 'El nombre no puede pasar de 120 caracteres.'
    if (field === 'legalName') return 'La razón social no puede pasar de 200 caracteres.'
    if (field === 'address') return 'La dirección no puede pasar de 300 caracteres.'
    if (field === 'phone') return 'El teléfono no puede pasar de 20 caracteres.'
    if (field === 'password') return 'La contraseña no puede pasar de 128 caracteres.'
    if (field === 'capacity') return 'La capacidad no puede pasar de 100 000.'
    if (field === 'bufferBeforeMin') return 'El montaje no puede pasar de un día.'
    if (field === 'bufferAfterMin') return 'La limpieza no puede pasar de un día.'
    return 'El valor es demasiado largo.'
  }
  if (message === 'Invalid email address') return 'El correo no es válido.'
  if (message.startsWith('Invalid input:')) {
    if (field === 'capacity') return 'La capacidad debe ser un número entero.'
    if (field === 'bufferBeforeMin') return 'El montaje debe ser un número entero de minutos.'
    if (field === 'bufferAfterMin') return 'La limpieza debe ser un número entero de minutos.'
    return 'El valor no es válido.'
  }
  if (message.startsWith('Invalid option:')) {
    if (field === 'occupancyMode') return 'Elige día completo, por horario o por turnos.'
    if (field === 'role') return 'El rol no es válido.'
    return 'La opción no es válida.'
  }
  return message
}

/** Rethrows `redirect()`. Zod defaults become Spanish sentences; other errors use `toResult`. */
export function formError(e: unknown): Result<never> {
  unstable_rethrow(e)
  if (e instanceof ZodError) {
    const issue = e.issues[0]
    const field = issue ? String(issue.path[0] ?? '') : ''
    const message = spanishMessage(field, issue?.message ?? 'Datos inválidos.')
    return fail(field ? { code: 'VALIDATION', message, field } : { code: 'VALIDATION', message })
  }
  if (isAppError(e) && ENGLISH_ZOD.test(e.message)) {
    const field = e.field ?? ''
    const message = spanishMessage(field, e.message)
    return fail(e.field ? { code: e.code, message, field: e.field } : { code: e.code, message })
  }
  return toResult(e)
}
