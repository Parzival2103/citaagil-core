/** Las únicas claves del .env que la consola lee (diseño §6). Nunca agregar secretos. */
export const CLAVES = [
  'APP_URL',
  'WEB_PORT',
  'APP_VERSION',
  'APP_MODE',
  'PLAN',
  'MAX_VENUES',
  'MAX_USERS',
]

/** Lee del texto de un .env solo las claves de `CLAVES`, sin comillas. El resto ni se guarda. */
export function leerEnv(texto) {
  const out = {}
  for (const linea of String(texto).split('\n')) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(linea)
    if (!m || !CLAVES.includes(m[1])) continue
    out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return out
}
