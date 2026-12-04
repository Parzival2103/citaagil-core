import { fileURLToPath } from 'node:url'

// Sin `::1`: `hostPermitido` solo acepta `localhost` y `127.0.0.1`, y la página no abriría.
const LOOPBACK = ['127.0.0.1', 'localhost']

/** Rutas y puerto de la consola (diseño §1). Todo se puede cambiar por variable para las pruebas. */
export function config(env = process.env) {
  const direccion = env.CONSOLA_DIRECCION ?? '127.0.0.1'
  if (!LOOPBACK.includes(direccion)) {
    throw new Error(`la consola solo escucha en loopback, no en ${direccion}`)
  }
  const puerto = Number(env.CONSOLA_PUERTO ?? 3099)
  if (!Number.isInteger(puerto) || puerto < 1024 || puerto > 65535) {
    throw new Error(`CONSOLA_PUERTO inválido: ${env.CONSOLA_PUERTO}`)
  }
  // Un valor malo daría NaN, y `setInterval` con NaN corre cada ~1 ms.
  const cadaMs = Number(env.CONSOLA_CADA_MS ?? 300_000)
  if (!Number.isInteger(cadaMs) || cadaMs < 10_000) {
    throw new Error(`CONSOLA_CADA_MS inválido: ${env.CONSOLA_CADA_MS}`)
  }
  return {
    direccion,
    puerto,
    // scripts/ops/, sin la barra final.
    ops: env.CITAAGIL_OPS ?? fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, ''),
    estado: env.CITAAGIL_ESTADO ?? '/var/lib/citaagil/estado',
    logs: env.CITAAGIL_LOGS ?? '/var/log/citaagil',
    fichas: env.CONSOLA_FICHAS ?? '/etc/citaagil/consola/clientes.json',
    trabajo: env.CONSOLA_TRABAJO ?? '/var/lib/citaagil/consola/trabajo.json',
    // Donde viven las instalaciones (CITAAGIL_ROOT de lib/comun.sh).
    raiz: env.CITAAGIL_ROOT ?? '/srv/citaagil',
    registro: env.CITAAGIL_REGISTRO ?? 'ghcr.io/parzival2103/citaagil',
    // Página pública: carpeta de trabajo y corridas (diseño consola-landing §2).
    landingWork: env.LANDING_WORK_ROOT ?? '/root/landing-work',
    landingRoot: env.LANDING_ROOT ?? '/root/landing',
    // Páginas de muestra: una carpeta por subdominio, servidas por una sola web.
    vitrinaWork: env.VITRINA_WORK_ROOT ?? '/root/vitrina-work',
    // Plantillas de documentos: carpeta de trabajo (diseño plantillas-documentos §7). Misma variable
    // que lee plantillas-remote.sh.
    plantillasWork: env.PLANTILLAS_WORK_ROOT ?? '/root/plantillas-work',
    zona: 'America/Monterrey',
    cadaMs,
  }
}
