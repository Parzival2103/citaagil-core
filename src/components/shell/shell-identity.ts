/** Nombre que deja el sistema antes de que alguien escriba el suyo. No es una empresa real. */
export const COMPANY_NAME_PLACEHOLDER = 'Mi empresa'

export type ShellIdentity = {
  title: string
  subtitle: string
  /** `initials` usa las dos letras del título. `venues` es el icono de varios salones sin empresa. */
  mark: 'initials' | 'venues'
  initials: string
}

function clean(name: string): string {
  return name.trim()
}

function hasCommercialName(companyName: string): boolean {
  const name = clean(companyName)
  return (
    name.length > 0 &&
    name.toLocaleLowerCase('es') !== COMPANY_NAME_PLACEHOLDER.toLocaleLowerCase('es')
  )
}

function initialsOf(name: string): string {
  const skip = new Set(['de', 'del', 'la', 'las', 'los', 'y'])
  const words = clean(name)
    .split(/\s+/)
    .filter((word) => word && !skip.has(word.toLocaleLowerCase('es')))
  const chosen = (words.length > 0 ? words : clean(name).split(/\s+/)).slice(0, 2)
  return chosen.map((word) => word[0]?.toUpperCase() ?? '').join('')
}

function countLine(count: number, kind: 'plain' | 'managed'): string {
  if (count === 0) return 'Sin salones asignados'
  const noun = count === 1 ? 'salón' : 'salones'
  const managed = kind === 'managed' ? (count === 1 ? ' administrado' : ' administrados') : ''
  return `${count} ${noun}${managed}`
}

/**
 * Qué muestra la cabecera. Sin nombre comercial no se inventa una empresa:
 * un salón usa su nombre; varios, «Mis salones».
 */
export function shellIdentity(input: {
  companyName: string
  venues: readonly { name: string }[]
}): ShellIdentity {
  const count = input.venues.length
  if (!hasCommercialName(input.companyName)) {
    if (count === 1) {
      const title = clean(input.venues[0]?.name ?? '') || 'Mis salones'
      return { title, subtitle: 'Salón de eventos', mark: 'initials', initials: initialsOf(title) }
    }
    return {
      title: 'Mis salones',
      subtitle: countLine(count, 'managed'),
      mark: 'venues',
      initials: '',
    }
  }
  const title = clean(input.companyName)
  return {
    title,
    subtitle: countLine(count, 'plain'),
    mark: 'initials',
    initials: initialsOf(title),
  }
}
