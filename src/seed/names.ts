/**
 * Diccionario sintético de la semilla: pilas, apellidos, conceptos de gasto y teléfonos MX.
 *
 * Inspirado en etiquetas de eventos y conceptos del dump legacy del operador, pero **sin** copiar
 * el dump: no hay teléfonos, correos ni nombres completos reales. Las listas se mezclan por RNG.
 */
import type { Rng } from './rng'

export const GIVEN_NAMES: readonly string[] = [
  'Omar',
  'Violeta',
  'Andrés',
  'Patricia',
  'Mariana',
  'Diego',
  'Lucía',
  'Elena',
  'Rosa',
  'Claudia',
  'Fernanda',
  'Regina',
  'Andrea',
  'Sofía',
  'Valeria',
  'Ximena',
  'Camila',
  'Renata',
  'Natalia',
  'Paola',
  'Karina',
  'Daniela',
  'Gabriela',
  'Alejandra',
  'Mónica',
  'Verónica',
  'Lorena',
  'Silvia',
  'Adriana',
  'Carolina',
  'Beatriz',
  'Guadalupe',
  'José',
  'Luis',
  'Carlos',
  'Ricardo',
  'Miguel',
  'Jorge',
  'Raúl',
  'Héctor',
  'Arturo',
  'Emilio',
  'Santiago',
  'Mateo',
  'Sebastián',
  'Rodrigo',
  'Iván',
  'Óscar',
  'Frida',
  'Citlali',
]

export const FAMILY_NAMES: readonly string[] = [
  'Coronado',
  'Ibarra',
  'García',
  'Ortega',
  'Navarro',
  'Rentería',
  'Calderón',
  'Méndez',
  'Salinas',
  'Solís',
  'Ríos',
  'Herrera',
  'Ruiz',
  'Mendoza',
  'Castillo',
  'Ramírez',
  'Torres',
  'Flores',
  'Aguilar',
  'Medina',
  'Castro',
  'Delgado',
  'Vargas',
  'Guzmán',
  'Chávez',
  'Domínguez',
  'Robles',
  'Cárdenas',
  'Espinoza',
  'Valenzuela',
  'Beltrán',
  'Cuevas',
  'Arellano',
  'Montaño',
  'Zamora',
  'Villalobos',
  'Pacheco',
  'Ochoa',
  'Meza',
  'Acosta',
  'Fuentes',
  'Tapia',
  'Quintero',
  'Lozano',
]

/** Conceptos de caja con vocabulario de salón; `history.ts` les asigna categoría. */
export const EXPENSE_CONCEPTS: readonly string[] = [
  'Limpieza del salón',
  'Químicos para limpieza',
  'Internet del mes',
  'Decoración floral',
  'Cloro y artículos de limpieza',
  'Mantenimiento del jardín',
  'Renta de sillas',
  'Mantelería',
  'Vajilla y cristalería',
  'Servicio de meseros',
  'Música y sonido',
  'Fletes y acarreos',
  'Gasolina de la camioneta',
  'Recibo de luz',
  'Recibo de agua',
  'Papelería e impresión',
  'Publicidad en redes',
  'Mantenimiento del aire acondicionado',
  'Reparación de baños',
  'Insumos de cocina',
  'Hielo y bebidas',
  'Uniformes del personal',
  'Fumigación',
  'Renta de carpa',
]

/** Nombre completo sintético: una pila y dos apellidos distintos. */
export function personName(rng: Rng): string {
  const given = rng.pick(GIVEN_NAMES)
  const first = rng.pick(FAMILY_NAMES)
  let second = rng.pick(FAMILY_NAMES)
  while (second === first) second = rng.pick(FAMILY_NAMES)
  return `${given} ${first} ${second}`
}

const MX_PREFIXES = ['55', '33', '664', '686'] as const

/**
 * Teléfono MX sintético de 10 dígitos con prefijo plausible (`55`, `33`, `664`, `686`).
 * Reintenta hasta no repetir uno de `used`; no lo agrega (el llamador decide cuándo marcarlo).
 */
export function mxPhone(rng: Rng, used: Set<string>): string {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const prefix = rng.pick(MX_PREFIXES)
    let rest = ''
    for (let i = prefix.length; i < 10; i += 1) rest += String(rng.int(0, 9))
    const phone = `${prefix}${rest}`
    if (!used.has(phone)) return phone
  }
  throw new Error('No se pudo generar un teléfono sintético libre; revisa el conjunto usado')
}
