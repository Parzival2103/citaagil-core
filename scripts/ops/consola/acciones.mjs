// Acciones de la consola (diseño §3). Valida el formulario y arma los pasos: script y argumentos
// como arreglo para `spawn`, nunca una cadena de shell. La consola no reimplementa los scripts:
// las reglas de aquí son copia de `lib/alta.sh` y de la cabecera de cada script; si difieren, manda
// el script, que vuelve a validar todo.
import { basename, join } from 'node:path'
import { CORREO } from './fichas.mjs'

// validar_cliente (lib/alta.sh).
export const CLIENTE = /^[a-z0-9][a-z0-9-]{0,22}[a-z0-9]$/
// validar_dominio (lib/alta.sh): sin esquema, sin barra, en minúsculas.
export const DOMINIO = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/
export const VERSION = /^(\d+\.\d+\.\d+|main-[0-9a-f]{7})$/
export const PLAN = /^(starter|plus|max)$/
export const SALONES = /^\d{1,2}$/
// ALTA_RESERVADOS (lib/alta.sh): el sitio público, el sistema anterior y staging.
export const RESERVADOS = [
  'citaagil.com',
  'www.citaagil.com',
  'app.citaagil.com',
  'portal.citaagil.com',
  'api.citaagil.com',
  'staging.citaagil.com',
  'demo.citaagil.com',
]
const TOPE_ALIAS = 10
// Tipos de plantilla en la consola ↔ `--kind` del CLI (diseño plantillas-documentos §7). Lista cerrada,
// la misma de `plantillas-remote.sh`.
export const TIPOS_PLANTILLA = Object.freeze({
  contrato: 'contract',
  recibo: 'receipt',
  'estado-de-cuenta': 'statement',
})
export const esTipoPlantilla = (t) => typeof t === 'string' && Object.hasOwn(TIPOS_PLANTILLA, t)

// Acciones de la sección Documentos → modo de `plantillas-remote.sh`. `plantillas-publicar-simular` es
// solo la simulación de la revisión: `/ejecutar` no la acepta.
const MODO_PLANTILLAS = {
  'plantillas-traer': 'export',
  'plantillas-vista': 'preview',
  'plantillas-publicar': 'apply',
  'plantillas-publicar-simular': 'dry-run',
}

// WhatsApp (diseño whatsapp-conexion §5). Mismas reglas que `whatsapp-remote.sh`, que vuelve a validar.
export const PROVEEDORES = ['fake', 'lebytek', 'greenapi']
export const LEBYTEK_URL = 'https://api.lebytek.com/api/v1'
const URL_HTTPS = /^https:\/\/[A-Za-z0-9.-]+(:\d{1,5})?(\/[A-Za-z0-9._~/-]*)?$/
const INSTANCIA = /^[A-Za-z0-9_-]{1,64}$/
// Green API: solo dígitos, como el esquema de la app (src/lib/config.ts).
const INSTANCIA_GREEN = /^\d{1,64}$/
// Sin espacios, comillas, `$`, comilla invertida ni barra invertida: el script los rechaza.
const TOKEN = /^[^\s"'$`\\]{8,256}$/
const VARIABLES = {
  lebytek: ['LEBYTEK_API_URL', 'LEBYTEK_INSTANCE_ID', 'LEBYTEK_API_TOKEN'],
  greenapi: ['GREENAPI_API_URL', 'GREENAPI_ID_INSTANCE', 'GREENAPI_API_TOKEN'],
}

// Grupo de avisos (diseño avisos-del-sistema §7). Mismo formato que la app (group-id.ts); el script vuelve a validar.
const GRUPO = /^\d{8,}(-\d+)?@g\.us$/

const mal = (error) => ({ ok: false, error })
const campo = (campos, k) => String(campos?.[k] ?? '').trim()

/** `null` si vale; si no, el motivo. Misma regla y mismo texto que `validar_cliente`. */
export function errorCliente(c) {
  if (!CLIENTE.test(c)) return `nombre inválido: «${c}» (minúsculas, números y guiones; 2 a 24)`
  if (c.startsWith('citaagil') || c.startsWith('staging')) return `nombre reservado: ${c}`
  return null
}

/** `null` si vale; si no, el motivo. Misma regla y mismo texto que `validar_dominio`. */
export function errorDominio(d) {
  if (!DOMINIO.test(d)) return `dominio inválido: «${d}» (sin https:// ni barra, en minúsculas)`
  if (RESERVADOS.includes(d)) return `dominio reservado: ${d}`
  return null
}

/** Como `limites_de_plan` de `lib/alta.sh`: starter 1, plus 3, max 5 o más. */
export function planCuadra(plan, salones) {
  if (salones !== '' && !SALONES.test(salones)) return false
  const v = salones === '' ? null : Number(salones)
  if (plan === 'starter') return v === null || v === 1
  if (plan === 'plus') return v === null || v === 3
  if (plan === 'max') return v === null || v >= 5
  return false
}

function errorNombre(n) {
  if (n.length < 1 || n.length > 120) return 'el nombre del Propietario va de 1 a 120 caracteres'
  if (/[\r\n]/.test(n)) return 'el nombre del Propietario no admite saltos de línea'
  return null
}

const errorCorreo = (c) => (CORREO.test(c) && c.length <= 200 ? null : `correo inválido: ${c}`)

/** Directorio de una instalación de la lista, por su etiqueta. El `dir` nunca sale del formulario. */
function dirDe(ctx, cliente) {
  return (ctx.instalaciones ?? []).find((i) => i.etiqueta === cliente)?.dir ?? null
}

/**
 * ¿Existe la instalación a dar de baja? Está en la lista, o su carpeta `<raíz>/<cliente>` sigue en
 * disco con `.env` o con `.baja` (una baja a medias ya no sale en la lista). Nunca del formulario.
 */
function hayParaBaja(ctx, cliente) {
  if (dirDe(ctx, cliente)) return true
  if (!ctx.raiz || typeof ctx.existe !== 'function') return false
  const dir = join(ctx.raiz, cliente)
  return ctx.existe(join(dir, '.env')) || ctx.existe(join(dir, '.baja'))
}

function validarAlta(campos) {
  const v = {
    cliente: campo(campos, 'cliente'),
    dominio: campo(campos, 'dominio'),
    version: campo(campos, 'version'),
    plan: campo(campos, 'plan'),
    salones: campo(campos, 'salones'),
    correo: campo(campos, 'correo'),
    nombre: campo(campos, 'nombre'),
  }
  const alias = [
    ...new Set(
      String(campos?.alias ?? '')
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ]
  const e =
    errorCliente(v.cliente) ??
    errorDominio(v.dominio) ??
    alias.map(errorDominio).find(Boolean) ??
    (alias.includes(v.dominio)
      ? `${v.dominio} es el dominio canónico; no puede ser también su alias`
      : null) ??
    (alias.length > TOPE_ALIAS ? `hasta ${TOPE_ALIAS} alias` : null) ??
    (VERSION.test(v.version) ? null : `versión inválida: «${v.version}» (X.Y.Z o main-<sha7>)`) ??
    (PLAN.test(v.plan) ? null : `plan inválido: «${v.plan}» (starter, plus o max)`) ??
    (planCuadra(v.plan, v.salones)
      ? null
      : `PLAN=${v.plan} con ${v.salones || 'sus'} salones no cuadra (starter 1, plus 3, max 5 o más)`) ??
    errorCorreo(v.correo) ??
    errorNombre(v.nombre)
  return e ? mal(e) : { ok: true, v: { ...v, alias } }
}

/**
 * Valida el formulario de WhatsApp. → `{ ok, v: { proveedor, url, instancia, apiToken }, entrada }`.
 * `entrada` son las líneas `CLAVE=valor` para la entrada estándar del script. Ningún motivo de error
 * lleva el token.
 */
function validarWhatsapp(campos) {
  const proveedor = campo(campos, 'proveedor')
  if (!PROVEEDORES.includes(proveedor))
    return mal(`proveedor inválido: «${proveedor}» (Simulado, Lebytek o Green API)`)
  if (proveedor === 'fake')
    return {
      ok: true,
      v: { proveedor, url: '', instancia: '', apiToken: '' },
      entrada: 'WHATSAPP_PROVIDER=fake\n',
    }
  const url = campo(campos, 'url') || (proveedor === 'lebytek' ? LEBYTEK_URL : '')
  const instancia = campo(campos, 'instancia')
  const apiToken = campo(campos, 'apiToken')
  const e =
    (url.length <= 200 && URL_HTTPS.test(url) ? null : `URL inválida: «${url}» (https://…)`) ??
    (proveedor === 'greenapi'
      ? INSTANCIA_GREEN.test(instancia)
        ? null
        : `instancia inválida: «${instancia}» (Green API: solo dígitos)`
      : INSTANCIA.test(instancia)
        ? null
        : `instancia inválida: «${instancia}» (letras, números, _ o -; hasta 64)`) ??
    (TOKEN.test(apiToken)
      ? null
      : 'token inválido: de 8 a 256 caracteres, sin espacios, comillas, $ ni barra invertida')
  if (e) return mal(e)
  const [kUrl, kInst, kTok] = VARIABLES[proveedor]
  return {
    ok: true,
    v: { proveedor, url, instancia, apiToken },
    entrada:
      `WHATSAPP_PROVIDER=${proveedor}\n${kUrl}=${url}\n${kInst}=${instancia}\n` +
      `${kTok}=${apiToken}\n`,
  }
}

/**
 * Valida el formulario del grupo de avisos. → `{ ok, v: { grupo }, entrada }`. Con `quitar=1` la entrada
 * es `WHATSAPP_GROUP_ID=-` (borra la variable) y la caja se ignora. El id no es un secreto.
 */
function validarGrupo(campos) {
  if (campo(campos, 'quitar') === '1')
    return { ok: true, v: { grupo: '' }, entrada: 'WHATSAPP_GROUP_ID=-\n' }
  const grupo = campo(campos, 'grupo')
  if (!GRUPO.test(grupo)) return mal(`grupo inválido: «${grupo}» (dígitos y termina en @g.us)`)
  return { ok: true, v: { grupo }, entrada: `WHATSAPP_GROUP_ID=${grupo}\n` }
}

/**
 * Arma los pasos de una acción.
 * `ctx = { ops, registro, instalaciones: [{ dir, etiqueta }], raiz, existe }` (`existe(ruta)` es
 * `existsSync` en producción; solo la baja lo usa).
 * → `{ ok: true, cliente, pasos: [{ script, args, largo, secreto, entrada? }] }` o `{ ok: false, error }`.
 * `entrada` (WhatsApp y grupo de avisos) va a la entrada estándar del script: nunca a argumentos ni a disco.
 */
export function armar(accion, campos, ctx) {
  const s = (nombre) => `${ctx.ops}/${nombre}`
  const enlace = (cliente, correo) => ({
    script: s('enlace-propietario.sh'),
    args: [cliente, correo, 'consola'],
    largo: false,
    secreto: true,
  })

  if (accion === 'alta-simular' || accion === 'alta') {
    const r = validarAlta(campos)
    if (!r.ok) return r
    const { cliente, dominio, version, plan, salones, correo, nombre, alias } = r.v
    const args = [
      ...(accion === 'alta-simular' ? ['--dry-run'] : []),
      '--operador',
      'consola',
      ...alias.flatMap((a) => ['--alias', a]),
      cliente,
      dominio,
      `${ctx.registro}:${version}`,
      plan,
      salones || '-',
      correo,
      nombre,
    ]
    const alta = { script: s('alta-remote.sh'), args, largo: accion === 'alta', secreto: false }
    return {
      ok: true,
      cliente,
      pasos: accion === 'alta' ? [alta, enlace(cliente, correo)] : [alta],
    }
  }

  if (accion === 'actualizar') {
    const cliente = campo(campos, 'cliente')
    const version = campo(campos, 'version')
    const dir = CLIENTE.test(cliente) ? dirDe(ctx, cliente) : null
    if (!dir) return mal(`no existe la instalación «${cliente}»`)
    if (!VERSION.test(version)) return mal(`versión inválida: «${version}» (X.Y.Z o main-<sha7>)`)
    // Los mismos argumentos que le pasa upgrade.sh, sin --forzar.
    const args = [dir, `${ctx.registro}:${version}`, version]
    return {
      ok: true,
      cliente,
      pasos: [{ script: s('upgrade-remote.sh'), args, largo: true, secreto: false }],
    }
  }

  if (accion === 'enlace') {
    const cliente = campo(campos, 'cliente')
    const correo = campo(campos, 'correo')
    if (!CLIENTE.test(cliente) || !dirDe(ctx, cliente))
      return mal(`no existe la instalación «${cliente}»`)
    const e = errorCorreo(correo)
    return e ? mal(e) : { ok: true, cliente, pasos: [enlace(cliente, correo)] }
  }

  if (accion === 'dominio') {
    const cliente = campo(campos, 'cliente')
    const dominio = campo(campos, 'dominio')
    // dominio-remote.sh solo trabaja en $CITAAGIL_ROOT/<cliente>: staging no pasa validar_cliente.
    const e = errorCliente(cliente)
    if (e) return mal(e)
    if (!dirDe(ctx, cliente)) return mal(`no existe la instalación «${cliente}»`)
    const ed = errorDominio(dominio)
    if (ed) return mal(ed)
    const alias = ['1', 'on', 'si', 'sí'].includes(campo(campos, 'alias'))
    const args = [...(alias ? ['--alias'] : []), '--operador', 'consola', cliente, dominio]
    return {
      ok: true,
      cliente,
      pasos: [{ script: s('dominio-remote.sh'), args, largo: true, secreto: false }],
    }
  }

  if (accion === 'baja-simular' || accion === 'baja') {
    const cliente = campo(campos, 'cliente')
    // staging no pasa validar_cliente: baja-remote.sh tampoco lo aceptaría.
    const e = errorCliente(cliente)
    if (e) return mal(e)
    if (!hayParaBaja(ctx, cliente)) return mal(`no existe la instalación «${cliente}»`)
    // La confirmación es exacta (sin recortar) y solo se exige al ejecutar.
    if (accion === 'baja' && String(campos?.confirmacion ?? '') !== cliente)
      return mal(`escribe «${cliente}» para confirmar la baja`)
    const args = [
      ...(accion === 'baja-simular' ? ['--dry-run'] : []),
      '--operador',
      'consola',
      '--confirmar',
      cliente,
      cliente,
    ]
    return {
      ok: true,
      cliente,
      pasos: [{ script: s('baja-remote.sh'), args, largo: accion === 'baja', secreto: false }],
    }
  }

  if (
    accion === 'landing-simular' ||
    accion === 'landing-publicar' ||
    accion === 'landing-publicar-simular'
  ) {
    const cliente = campo(campos, 'cliente')
    // staging sí puede: solo exige estar en la lista (CLIENTE, no errorCliente).
    if (!CLIENTE.test(cliente) || !dirDe(ctx, cliente))
      return mal(`no existe la instalación «${cliente}»`)
    const modo = accion === 'landing-publicar' ? 'apply' : 'dry-run'
    return {
      ok: true,
      cliente,
      pasos: [
        {
          script: s('landing-work-remote.sh'),
          args: [cliente, modo, 'consola'],
          // apply es largo; dry-run (simular o revisión) también puede tardar minutos.
          largo: true,
          secreto: false,
        },
      ],
    }
  }

  if (accion === 'vitrina-baja' || accion === 'vitrina-baja-simular') {
    const etiqueta = campo(campos, 'etiqueta')
    const dominio = campo(campos, 'dominio')
    const e = errorCliente(etiqueta)
    if (e) return mal(e)
    const ed = errorDominio(dominio)
    if (ed) return mal(ed)
    const work = ctx.vitrinaWork
    if (!work || !ctx.existe?.(join(work, etiqueta))) return mal(`no hay una vitrina «${etiqueta}»`)
    if (accion === 'vitrina-baja' && String(campos?.confirmacion ?? '') !== etiqueta)
      return mal(`escribe «${etiqueta}» para confirmar la baja`)
    return {
      ok: true,
      cliente: etiqueta,
      pasos: [
        {
          script: s('vitrina-baja.sh'),
          args: [etiqueta, dominio, accion === 'vitrina-baja' ? 'apply' : 'dry-run', 'consola'],
          largo: true,
          secreto: false,
        },
      ],
    }
  }

  if (accion === 'vitrina-publicar' || accion === 'vitrina-publicar-simular') {
    const etiqueta = campo(campos, 'etiqueta')
    const dominio = campo(campos, 'dominio')
    const empresa = campo(campos, 'empresa')
    const capacidad = campo(campos, 'capacidad')
    const zona = campo(campos, 'zona') || 'America/Monterrey'
    const version = campo(campos, 'version')
    const e = errorCliente(etiqueta)
    if (e) return mal(e)
    const ed = errorDominio(dominio)
    if (ed) return mal(ed)
    if (empresa.length < 1 || empresa.length > 120 || /[\r\n]/.test(empresa))
      return mal('empresa inválida (1 a 120 caracteres, una línea)')
    if (!/^\d{1,4}$/.test(capacidad) || Number(capacidad) < 1 || Number(capacidad) > 5000)
      return mal('capacidad inválida (entero de 1 a 5000)')
    if (!/^[A-Za-z0-9_+-]+(?:\/[A-Za-z0-9_+-]+){1,2}$/.test(zona))
      return mal(`zona inválida: «${zona}»`)
    if (!VERSION.test(version)) return mal(`versión inválida: «${version}»`)
    const work = ctx.vitrinaWork
    if (!work || !ctx.existe?.(join(work, etiqueta, 'contenido.json')))
      return mal(`falta contenido.json de «${etiqueta}»; súbelo antes de publicar`)
    const modo = accion === 'vitrina-publicar' ? 'apply' : 'dry-run'
    return {
      ok: true,
      cliente: etiqueta,
      pasos: [
        {
          script: s('vitrina-publicar.sh'),
          args: [
            etiqueta,
            dominio,
            empresa,
            capacidad,
            zona,
            modo,
            'consola',
            `${ctx.registro}:${version}`,
          ],
          largo: true,
          secreto: false,
        },
      ],
    }
  }

  if (Object.hasOwn(MODO_PLANTILLAS, accion)) {
    const cliente = campo(campos, 'cliente')
    const tipo = campo(campos, 'tipo')
    // staging sí puede, como la página pública: solo exige estar en la lista.
    if (!CLIENTE.test(cliente) || !dirDe(ctx, cliente))
      return mal(`no existe la instalación «${cliente}»`)
    if (!esTipoPlantilla(tipo))
      return mal(`tipo inválido: «${tipo}» (contrato, recibo o estado-de-cuenta)`)
    return {
      ok: true,
      cliente,
      pasos: [
        {
          script: s('plantillas-remote.sh'),
          args: [cliente, tipo, MODO_PLANTILLAS[accion], 'consola'],
          // Cada una arranca un contenedor y puede esperar el candado del CLI.
          largo: true,
          secreto: false,
        },
      ],
    }
  }

  if (accion === 'whatsapp') {
    const cliente = campo(campos, 'cliente')
    // Como whatsapp-remote.sh: validar_cliente, salvo staging (la puerta de la entrega lo configura).
    const e = cliente === 'staging' ? null : errorCliente(cliente)
    if (e) return mal(e)
    if (!dirDe(ctx, cliente)) return mal(`no existe la instalación «${cliente}»`)
    const w = validarWhatsapp(campos)
    if (!w.ok) return w
    return {
      ok: true,
      cliente,
      whatsapp: w.v,
      pasos: [
        {
          script: s('whatsapp-remote.sh'),
          args: [cliente],
          // Recrea web y worker y espera la salud: hasta un par de minutos.
          largo: true,
          secreto: false,
          entrada: w.entrada,
        },
      ],
    }
  }

  if (accion === 'grupo' || accion === 'grupo-prueba') {
    const cliente = campo(campos, 'cliente')
    // Como whatsapp-remote.sh y grupo-prueba-remote.sh: validar_cliente, salvo staging.
    const e = cliente === 'staging' ? null : errorCliente(cliente)
    if (e) return mal(e)
    if (!dirDe(ctx, cliente)) return mal(`no existe la instalación «${cliente}»`)
    if (accion === 'grupo-prueba')
      // Solo manda un mensaje al grupo: no toca el .env ni recrea nada, así que corre en segundos.
      return {
        ok: true,
        cliente,
        pasos: [
          { script: s('grupo-prueba-remote.sh'), args: [cliente], largo: false, secreto: false },
        ],
      }
    const g = validarGrupo(campos)
    if (!g.ok) return g
    return {
      ok: true,
      cliente,
      pasos: [
        {
          script: s('whatsapp-remote.sh'),
          args: [cliente],
          // Guardar o quitar el grupo recrea web y worker y espera la salud, como WhatsApp.
          largo: true,
          secreto: false,
          entrada: g.entrada,
        },
      ],
    }
  }

  return mal(`acción desconocida: «${accion}»`)
}

/** El comando para la pantalla de revisión. Solo para mostrar: nunca se ejecuta. */
export function comoTexto(paso) {
  const q = (a) =>
    /^[A-Za-z0-9_@%+=:,./-]+$/.test(a) ? a : `'${String(a).replaceAll("'", `'\\''`)}'`
  return [paso.script, ...paso.args].map(q).join(' ')
}

// La cabecera de cada script (Salida: …).
const SIGNIFICADOS = {
  'alta-remote.sh': {
    0: 'lista',
    2: 'uso',
    3: 'se detuvo sin cambiar nada',
    4: 'falló a medias, volver a correr',
  },
  'baja-remote.sh': {
    0: 'lista',
    2: 'uso o confirmación distinta',
    3: 'se detuvo sin cambiar nada (no existe u otra operación en curso)',
    4: 'falló a medias, volver a correr',
  },
  'upgrade-remote.sh': {
    0: 'actualizado',
    3: 'sin cambios',
    4: 'falló y volvió',
    5: 'falló tras reabrir',
    6: 'no pudo volver o no pudo cerrar el mantenimiento',
  },
  'dominio-remote.sh': {
    0: 'listo',
    2: 'uso',
    3: 'sin cambios',
    4: 'falló a medias, volver a correr',
    5: 'se volvió al .env anterior',
  },
  'enlace-propietario.sh': { 0: 'listo', 2: 'no existe la instalación' },
  'landing-work-remote.sh': {
    0: 'lista',
    1: 'error de contenido o candado',
    2: 'uso',
    3: 'lista con avisos',
  },
  'plantillas-remote.sh': {
    0: 'lista',
    1: 'plantilla inválida, plan sin documentos o faltan archivos (ver la bitácora)',
    2: 'uso',
    75: 'otro comando del CLI ocupaba la instalación; vuelve a intentarlo',
  },
  'whatsapp-remote.sh': {
    0: 'listo',
    2: 'uso o datos inválidos',
    3: 'sin cambios (no existe u otra operación en curso)',
    4: 'no sanó; volvió al .env anterior',
  },
  'grupo-prueba-remote.sh': {
    0: 'aceptado',
    1: 'rechazado o sin grupo',
    2: 'uso',
    3: 'no existe u otra operación en curso',
  },
  'landing-remote.sh': {
    0: 'lista',
    1: 'error de contenido o candado',
    2: 'uso',
    3: 'lista con avisos',
  },
  'vitrina-publicar.sh': {
    0: 'lista',
    1: 'contenido inválido',
    2: 'uso',
    3: 'simulación con avisos o el dominio no apunta',
    4: 'falló a medias',
  },
  'vitrina-baja.sh': {
    0: 'baja lista',
    2: 'uso',
    3: 'se detuvo sin cambiar nada',
    4: 'falló a medias',
  },
}

/** Qué quiere decir el código de salida de un script. */
export function significado(script, code) {
  const s = SIGNIFICADOS[basename(String(script ?? ''))]
  if (code === null || code === undefined) return 'sin código de salida'
  return (s && Object.hasOwn(s, code) && s[code]) || `código ${code}`
}
