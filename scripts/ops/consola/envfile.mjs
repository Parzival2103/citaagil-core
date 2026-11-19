/** Las únicas claves del .env que la consola lee (diseño §6). Nunca agregar secretos (ningún `*_TOKEN`). */
export const CLAVES = [
  'APP_URL',
  'WEB_PORT',
  'APP_VERSION',
  'APP_MODE',
  'PLAN',
  'MAX_VENUES',
  'MAX_USERS',
  // WhatsApp (diseño whatsapp-conexion §5): proveedor e instancia, nunca el token.
  'WHATSAPP_PROVIDER',
  'LEBYTEK_INSTANCE_ID',
  'GREENAPI_ID_INSTANCE',
  'GREENAPI_API_URL',
  // Grupo de avisos del sistema (diseño avisos-del-sistema §7): un id de chat, no un secreto.
  'WHATSAPP_GROUP_ID',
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
