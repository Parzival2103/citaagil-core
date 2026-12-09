// Páginas de la consola (diseño §2): HTML + CSS propio (tokens de la app), sin JavaScript
// y sin atributos `style`. Todo valor pasa por `esc`; cada formulario POST lleva el token.
import { esTipoPlantilla } from './acciones.mjs'
import { esc } from './html.mjs'

/** Misma paleta clara de `src/lib/theme/tokens.ts` (PRODUCT_LIGHT + primario de fábrica). */
const ESTILOS = `
:root {
  --background: #EEF1F4;
  --foreground: #1B2430;
  --card: #F8F9FB;
  --muted: #E2E7EC;
  --muted-foreground: #4E5966;
  --border: #D5DCE3;
  --border-control: #7E8A96;
  --primary: #366EDD;
  --primary-foreground: #FFFFFF;
  --danger: #8C2F2F;
  --success: #145C38;
  --warning: #6E4A12;
  --radius: 0.625rem;
  --content-max: 72rem;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  font-size: 1rem;
  line-height: 1.5;
  color: var(--foreground);
  background: var(--background);
}
a { color: var(--primary); }
main {
  max-width: var(--content-max);
  margin: 0 auto;
  padding: 1.25rem 1rem 3rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 1rem 1.25rem;
}
h1 { font-size: 1.5rem; margin: 0 0 0.5rem; }
h2 { font-size: 1.15rem; margin: 0 0 0.75rem; }
h3, h4 { font-size: 1rem; margin: 1rem 0 0.5rem; }
p, ul, ol { margin: 0.5rem 0; }
.muted { color: var(--muted-foreground); }
.aviso { color: var(--warning); }
.error { color: var(--danger); font-weight: 600; }
.ok { color: var(--success); }
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.875rem;
  display: block;
  overflow-x: auto;
}
th, td {
  border: 1px solid var(--border);
  padding: 0.5rem 0.65rem;
  text-align: left;
  white-space: nowrap;
}
th { background: var(--muted); font-weight: 600; }
details {
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--card);
  padding: 0.75rem 1rem;
  margin: 0.75rem 0;
}
summary {
  cursor: pointer;
  font-weight: 600;
  min-height: 44px;
  display: flex;
  align-items: center;
}
label { display: block; font-weight: 500; margin-bottom: 0.25rem; }
input, select, textarea, button {
  font: inherit;
  color: inherit;
}
input, select, textarea {
  width: 100%;
  max-width: 28rem;
  min-height: 44px;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--border-control);
  border-radius: var(--radius);
  background: #fff;
}
textarea { min-height: 6rem; }
button {
  min-height: 44px;
  min-width: 44px;
  padding: 0.5rem 1rem;
  border: none;
  border-radius: var(--radius);
  background: var(--primary);
  color: var(--primary-foreground);
  font-weight: 600;
  cursor: pointer;
}
button:hover { filter: brightness(0.95); }
.campo { margin: 0.75rem 0; }
pre {
  background: var(--muted);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 0.75rem 1rem;
  overflow-x: auto;
  font-size: 0.85rem;
}
code { font-size: 0.9em; }
.fila-acciones { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
.fila-acciones form { margin: 0; }
.doc-tipo { border-top: 1px solid var(--border); margin-top: 0.75rem; padding-top: 0.25rem; }
h5 { font-size: 1rem; margin: 0.5rem 0 0.25rem; }
`.replace(/\n/g, '')

export const COLUMNAS = [
  ['etiqueta', 'Cliente'],
  ['url', 'URL'],
  ['puerto', 'Puerto'],
  ['plan', 'Plan'],
  ['topeSalones', 'Tope de salones'],
  ['topeUsuarios', 'Tope de usuarios'],
  ['estado', 'Estado'],
  ['version', 'Versión'],
  ['mantenimiento', 'Mantenimiento'],
  ['migracion', 'Migración'],
  ['latido', 'Latido del worker'],
  ['usuarios', 'Usuarios'],
  ['salones', 'Salones'],
  ['alta', 'Alta'],
  ['ultimoInicioSesion', 'Último inicio de sesión'],
  ['eventosProximos', 'Eventos próximos'],
  ['eventosCreados30d', 'Eventos creados (30 d)'],
  ['citas30d', 'Citas (30 d)'],
  ['mensajesEnviados30d', 'Mensajes enviados (30 d)'],
  ['mensajesFallidos30d', 'Mensajes fallidos (30 d)'],
  ['documentos30d', 'Documentos (30 d)'],
  ['avisosFallidos', 'Avisos fallidos'],
  ['mensajesInciertos', 'Mensajes inciertos'],
  ['documentosRotos', 'Documentos rotos'],
  ['fallas', 'Fallas abiertas'],
  ['respaldoLocal', 'Respaldo local'],
  ['respaldoSubida', 'Última subida'],
  ['ensayo', 'Último ensayo'],
  ['ram', 'RAM'],
]

// Los campos de cada acción, para repetirlos en la revisión.
export const CAMPOS = {
  alta: ['cliente', 'dominio', 'alias', 'version', 'plan', 'salones', 'correo', 'nombre'],
  actualizar: ['cliente', 'version'],
  enlace: ['cliente', 'correo'],
  dominio: ['cliente', 'dominio', 'alias'],
  // La confirmación no se guarda: el reintento vuelve a pedirla.
  baja: ['cliente'],
  'landing-simular': ['cliente'],
  'landing-publicar': ['cliente'],
  'vitrina-publicar': ['etiqueta', 'dominio', 'empresa', 'capacidad', 'zona', 'version'],
  'vitrina-baja': ['etiqueta', 'dominio'],
  'plantillas-traer': ['cliente', 'tipo'],
  'plantillas-vista': ['cliente', 'tipo'],
  'plantillas-publicar': ['cliente', 'tipo'],
  // Grupo de avisos (avisos-del-sistema §7): el id no es un secreto, así que vuelve a la revisión.
  grupo: ['cliente', 'grupo', 'quitar'],
  'grupo-prueba': ['cliente'],
}

// Acciones que se reintentan con los datos guardados.
const REINTENTABLES = [
  'alta',
  'actualizar',
  'dominio',
  'baja',
  'landing-publicar',
  'landing-simular',
  'vitrina-publicar',
  'vitrina-baja',
  'plantillas-traer',
  'plantillas-vista',
  'plantillas-publicar',
  'grupo',
  'grupo-prueba',
]
// Reintentables que corren directo, sin pantalla de revisión.
const DIRECTAS = ['landing-simular', 'plantillas-traer', 'plantillas-vista', 'grupo-prueba']

// Tipos de plantilla de documentos, en el orden de la ficha.
const NOMBRE_TIPO = {
  contrato: 'Contrato',
  recibo: 'Recibo',
  'estado-de-cuenta': 'Estado de cuenta',
}

const NOMBRE_ACCION = {
  alta: 'Alta de cliente',
  actualizar: 'Actualizar versión',
  enlace: 'Enlace de acceso del Propietario',
  dominio: 'Cambiar dominio o agregar alias',
  baja: 'Dar de baja',
  'vitrina-publicar': 'Publicar vitrina',
  'vitrina-baja': 'Dar de baja una vitrina',
  'plantillas-traer': 'Traer la plantilla actual',
  'plantillas-vista': 'Vista previa de la plantilla',
  'plantillas-publicar': 'Publicar plantilla',
  whatsapp: 'Configurar WhatsApp',
  grupo: 'Grupo de avisos',
  'grupo-prueba': 'Enviar prueba al grupo',
}

// WhatsApp (diseño whatsapp-conexion §5). Sin «Reintentar»: el token no se guarda y hay que volver a escribirlo.
const PROVEEDOR = { fake: 'Simulado', lebytek: 'Lebytek', greenapi: 'Green API' }
const ESTADO_WA = {
  connected: 'conectado',
  waiting_qr: 'esperando QR',
  starting: 'iniciando',
  error: 'error',
  unconfigured: 'sin configurar',
}
/** El token como `••••` + sus últimos 4. Lo único del token que llega a una página. */
export const mascara = (t) => `••••${String(t ?? '').slice(-4)}`

/** `AAAA-MM-DD HH:mm` en la zona dada. */
export function fechaHora(ms, zona) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: zona,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(ms))
      .map((x) => [x.type, x.value]),
  )
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`
}

/** El sello `AAAAMMDDTHHMMSSZ` de una bitácora como `AAAA-MM-DD HH:mm` en la zona dada. */
export function deSello(s, zona) {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(String(s))
  return m ? fechaHora(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]), zona) : String(s)
}

export function documento(cuerpo, { refrescar = false } = {}) {
  return (
    '<!doctype html>\n<html lang="es">\n<head>\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    (refrescar ? '<meta http-equiv="refresh" content="2">\n' : '') +
    '<title>Consola Cita Ágil</title>\n' +
    `<style>${ESTILOS}</style>\n` +
    '</head>\n<body>\n<main>\n' +
    cuerpo +
    '\n</main>\n</body>\n</html>\n'
  )
}

const tokenOculto = (token) => `<input type="hidden" name="token" value="${esc(token)}">`
const oculto = (n, v) => `<input type="hidden" name="${esc(n)}" value="${esc(v)}">`
const formulario = (accion, token, dentro, boton) =>
  `<form method="post" action="${esc(accion)}">
${tokenOculto(token)}
${dentro}
<p class="fila-acciones"><button type="submit">${esc(boton)}</button></p>
</form>`
const formularioMulti = (accion, token, dentro, boton) =>
  `<form method="post" action="${esc(accion)}" enctype="multipart/form-data">
${tokenOculto(token)}
${dentro}
<p class="fila-acciones"><button type="submit">${esc(boton)}</button></p>
</form>`
/** Un botón suelto (POST con token y campos ocultos), para ponerlo en una `.fila-acciones`. */
const boton = (accion, token, ocultos, texto) =>
  `<form method="post" action="${esc(accion)}">${tokenOculto(token)}${ocultos.join('')}<button type="submit">${esc(texto)}</button></form>`
const entrada = (etq, nombre, valor = '', extra = '') =>
  `<p class="campo"><label>${esc(etq)}<br><input name="${esc(nombre)}" value="${esc(valor)}"${extra}></label></p>`
const enlaceTrabajo = (t) =>
  `<a href="/trabajo/${esc(t.id)}">${esc(t.accion)} ${esc(t.cliente)}</a>`
const tarjeta = (titulo, cuerpo) =>
  `<section class="card">\n<h2>${esc(titulo)}</h2>\n${cuerpo}\n</section>`

function formAlta(token, v = {}) {
  return formulario(
    '/revisar',
    token,
    [
      oculto('accion', 'alta'),
      entrada(
        'Cliente (carpeta: minúsculas, números y guiones)',
        'cliente',
        v.cliente,
        ' required',
      ),
      entrada('Dominio (sin https://)', 'dominio', v.dominio, ' required'),
      `<p class="campo"><label>Alias (uno por línea, opcional)<br><textarea name="alias" rows="3">${esc(v.alias)}</textarea></label></p>`,
      entrada('Versión (X.Y.Z o main-sha7)', 'version', v.version, ' required'),
      `<p class="campo"><label>Plan<br><select name="plan">${['starter', 'plus', 'max']
        .map((p) => `<option${p === v.plan ? ' selected' : ''}>${p}</option>`)
        .join('')}</select></label></p>`,
      entrada('Salones (vacío: los del plan)', 'salones', v.salones, ' inputmode="numeric"'),
      entrada('Correo del Propietario', 'correo', v.correo, ' type="email" required'),
      entrada('Nombre del Propietario', 'nombre', v.nombre, ' required maxlength="120"'),
    ].join('\n'),
    'Revisar',
  )
}

function formFicha(token, cliente, f = {}) {
  const c = f.contacto ?? {}
  const t = f.trato ?? {}
  const cobro = f.cobro ?? {}
  return formulario(
    `/ficha/${cliente}`,
    token,
    [
      entrada('Nombre de contacto', 'nombre', c.nombre),
      entrada('Teléfono', 'telefono', c.telefono),
      entrada('Correo', 'correo', c.correo, ' type="email"'),
      entrada('Plan acordado', 'plan', t.plan),
      entrada('Precio', 'precio', t.precio),
      entrada('Prueba hasta', 'pruebaHasta', f.pruebaHasta, ' type="date"'),
      entrada('Día de cobro (1 a 28)', 'dia', cobro.dia ?? '', ' inputmode="numeric"'),
      `<p class="campo"><label>Notas<br><textarea name="notas" rows="4">${esc(f.notas)}</textarea></label></p>`,
    ].join('\n'),
    'Guardar ficha',
  )
}

function landingDe(token, fila, work, enCurso) {
  const c = fila.etiqueta
  const w = work ?? { tieneJson: false, fotos: [] }
  const fotos =
    Array.isArray(w.fotos) && w.fotos.length
      ? `<ul>${w.fotos.map((n) => `<li><code>${esc(n)}</code></li>`).join('')}</ul>`
      : '<p class="muted">Sin fotos en la carpeta de trabajo.</p>'
  const pub = fila.landing
  let estadoPub = '—'
  if (pub && !pub.error) {
    estadoPub = pub.publicado
      ? `publicado${pub.actualizado ? ` (${esc(String(pub.actualizado))})` : ''}`
      : 'no publicado'
  } else if (pub?.error) estadoPub = '—'
  const ocupado = enCurso
    ? `<p class="muted">Hay un trabajo en curso: no se puede simular ni publicar ahora.</p>`
    : ''
  return [
    '<h4>Página pública</h4>',
    `<p>Contenido en trabajo: ${w.tieneJson ? 'sí' : 'no'}. Publicado: ${estadoPub}.</p>`,
    fotos,
    `<p><a href="/landing/plantilla">Descargar plantilla</a></p>`,
    formularioMulti(
      `/landing/${encodeURIComponent(c)}/contenido`,
      token,
      '<p class="campo"><label>contenido.json<br><input type="file" name="contenido" accept=".json,application/json" required></label></p>',
      'Subir contenido.json',
    ),
    formularioMulti(
      `/landing/${encodeURIComponent(c)}/fotos`,
      token,
      '<p class="campo"><label>Fotos<br><input type="file" name="fotos" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" multiple required></label></p>',
      'Subir fotos',
    ),
    ocupado,
    enCurso
      ? ''
      : formulario(
          '/ejecutar',
          token,
          [oculto('accion', 'landing-simular'), oculto('cliente', c)].join('\n'),
          'Simular',
        ),
    enCurso
      ? ''
      : formulario(
          '/revisar',
          token,
          [oculto('accion', 'landing-publicar'), oculto('cliente', c)].join('\n'),
          'Publicar',
        ),
  ].join('\n')
}

/** Base de las rutas de la carpeta de trabajo de un tipo: `/plantillas/<cliente>/<tipo>`. */
const basePlantilla = (c, tipo) =>
  `/plantillas/${encodeURIComponent(c)}/${encodeURIComponent(tipo)}`
const enlace = (href, texto) => `<a href="${esc(href)}">${esc(texto)}</a>`

/**
 * Sección Documentos (diseño plantillas-documentos §7): una fila por tipo con la versión activa
 * (`templates status`), lo que hay en la carpeta de trabajo y sus acciones.
 */
function plantillasDe(token, fila, work, enCurso) {
  const c = fila.etiqueta
  const activas = fila.plantillas && !fila.plantillas.error ? fila.plantillas : {}
  const partes = [
    '<h4>Documentos</h4>',
    '<p class="muted">Plantillas de contrato, recibo y estado de cuenta: <code>plantilla.txt</code> y <code>datos.json</code> en la carpeta de trabajo del servidor. Publicar crea una versión nueva; los documentos ya emitidos no cambian.</p>',
    enCurso
      ? '<p class="muted">Hay un trabajo en curso: no se puede traer, ver ni publicar ahora.</p>'
      : '',
  ]
  for (const [tipo, nombre] of Object.entries(NOMBRE_TIPO)) {
    const w = work?.[tipo] ?? { plantilla: false, datos: false, prueba: false }
    const v = activas[tipo]
    const activa = v ? `versión ${v.version} (formato ${v.layoutVersion}), desde ${v.desde}` : '—'
    const base = basePlantilla(c, tipo)
    const ocultos = [oculto('cliente', c), oculto('tipo', tipo)]
    const listos = w.plantilla && w.datos
    const si = (b) => (b ? 'sí' : 'no')
    const descargas = [
      w.plantilla ? enlace(`${base}/plantilla.txt`, 'Descargar plantilla.txt') : '',
      w.datos ? enlace(`${base}/datos.json`, 'Descargar datos.json') : '',
      w.prueba ? enlace(`${base}/prueba.pdf`, 'Descargar PDF de prueba') : '',
      `<span>Descargar ejemplo: ${enlace(`/plantillas-ejemplo/${tipo}/plantilla.txt`, 'plantilla.txt')} · ${enlace(`/plantillas-ejemplo/${tipo}/datos.json`, 'datos.json')}</span>`,
    ].filter(Boolean)
    const botones = enCurso
      ? []
      : [
          boton(
            '/ejecutar',
            token,
            [oculto('accion', 'plantillas-traer'), ...ocultos],
            'Traer la actual',
          ),
          ...(listos
            ? [
                boton(
                  '/ejecutar',
                  token,
                  [oculto('accion', 'plantillas-vista'), ...ocultos],
                  'Vista previa',
                ),
                boton(
                  '/revisar',
                  token,
                  [oculto('accion', 'plantillas-publicar'), ...ocultos],
                  'Publicar',
                ),
              ]
            : []),
        ]
    partes.push(
      '<div class="doc-tipo">',
      `<h5>${esc(nombre)}</h5>`,
      `<p>Activa: ${esc(activa)}. En la carpeta de trabajo: plantilla.txt ${si(w.plantilla)}, datos.json ${si(w.datos)}, PDF de prueba ${si(w.prueba)}.</p>`,
      `<p class="fila-acciones">${descargas.join('\n')}</p>`,
      formularioMulti(
        base,
        token,
        [
          '<p class="campo"><label>plantilla.txt (hasta 64 KB, UTF-8)<br><input type="file" name="plantilla" accept=".txt,text/plain"></label></p>',
          '<p class="campo"><label>datos.json (hasta 256 KB)<br><input type="file" name="datos" accept=".json,application/json"></label></p>',
          '<p class="muted">Sube uno o los dos: el que subas reemplaza al de la carpeta de trabajo.</p>',
        ].join('\n'),
        `Subir ${nombre.toLowerCase()}`,
      ),
      listos
        ? ''
        : '<p class="muted">Para la vista previa y para publicar hacen falta plantilla.txt y datos.json: súbelos o trae la actual.</p>',
      botones.length ? `<div class="fila-acciones">${botones.join('\n')}</div>` : '',
      '</div>',
    )
  }
  return partes.join('\n')
}

function whatsappDe(token, fila) {
  const c = fila.etiqueta
  const w = fila.whatsapp ?? { error: 'sin dato' }
  const estado = w.estado
    ? `${ESTADO_WA[w.estado] ?? w.estado}${w.detalle ? ` (${w.detalle})` : ''}`
    : `sin dato${w.error ? `: ${w.error}` : ''}`
  const partes = [
    '<h4>WhatsApp</h4>',
    `<p>Proveedor: ${esc(PROVEEDOR[w.proveedor] ?? w.proveedor ?? '—')}. Instancia: ${esc(w.instancia ?? '—')}. Estado: ${esc(estado)}.</p>`,
    `<p>Grupo de avisos: ${esc(w.grupo ?? 'sin grupo')}.</p>`,
  ]
  partes.push(
    formulario(
      '/revisar',
      token,
      [
        oculto('accion', 'whatsapp'),
        oculto('cliente', c),
        `<p class="campo"><label>Proveedor<br><select name="proveedor">${Object.entries(PROVEEDOR)
          .map(
            ([v, t]) =>
              `<option value="${esc(v)}"${v === w.proveedor ? ' selected' : ''}>${esc(t)}</option>`,
          )
          .join('')}</select></label></p>`,
        entrada(
          'URL (con Lebytek, vacía usa la de siempre; con Green API, la de su instancia)',
          'url',
          w.proveedor === 'greenapi' ? (w.url ?? '') : '',
          ' inputmode="url"',
        ),
        entrada(
          'Instancia (Green API: solo dígitos)',
          'instancia',
          w.proveedor === 'fake' ? '' : (w.instancia ?? ''),
        ),
        // Nunca con valor: el token no vuelve a ninguna página.
        entrada(
          'Token (no se guarda en la consola)',
          'apiToken',
          '',
          ' type="password" autocomplete="off"',
        ),
        '<p class="muted">Con Simulado no hace falta URL, instancia ni token.</p>',
      ].join('\n'),
      'Revisar',
    ),
  )
  partes.push(grupoDe(token, c, w))
  return partes.join('\n')
}

/**
 * Grupo de avisos del sistema (diseño avisos-del-sistema §7): el id se pega (no es un secreto), se guarda o
 * se quita con `whatsapp-remote.sh` (modo «solo grupo») y «Enviar prueba» manda un mensaje de prueba.
 */
function grupoDe(token, c, w) {
  const ocultos = [oculto('cliente', c)]
  return [
    '<h4>Grupo de avisos</h4>',
    '<p class="muted">Los avisos del sistema (borradores, abonos, gastos y cambios de eventos) llegan a un grupo de WhatsApp. Solo con Green API: Lebytek no admite grupos. Copia el id del grupo del panel de Green API (termina en <code>@g.us</code>).</p>',
    formulario(
      '/revisar',
      token,
      [
        oculto('accion', 'grupo'),
        ...ocultos,
        entrada('Id del grupo (termina en @g.us)', 'grupo', w.grupo ?? '', ' autocomplete="off"'),
      ].join('\n'),
      'Guardar grupo',
    ),
    `<div class="fila-acciones">${[
      boton(
        '/revisar',
        token,
        [oculto('accion', 'grupo'), ...ocultos, oculto('quitar', '1')],
        'Quitar grupo',
      ),
      boton('/ejecutar', token, [oculto('accion', 'grupo-prueba'), ...ocultos], 'Enviar prueba'),
    ].join('\n')}</div>`,
  ].join('\n')
}

function accionesDe(token, fila, ficha, { work, plantillas, enCurso } = {}) {
  const c = fila.etiqueta
  const partes = [
    whatsappDe(token, fila),
    landingDe(token, fila, work, enCurso),
    plantillasDe(token, fila, plantillas, enCurso),
    '<h4>Actualizar versión</h4>',
    formulario(
      '/revisar',
      token,
      [
        oculto('accion', 'actualizar'),
        oculto('cliente', c),
        `<p>Versión actual: ${esc(fila.version)}</p>`,
        entrada('Versión nueva', 'version', '', ' required'),
      ].join('\n'),
      'Revisar',
    ),
    '<h4>Enlace de acceso del Propietario</h4>',
    formulario(
      '/revisar',
      token,
      [
        oculto('accion', 'enlace'),
        oculto('cliente', c),
        entrada(
          'Correo del Propietario',
          'correo',
          ficha?.contacto?.correo,
          ' type="email" required',
        ),
      ].join('\n'),
      'Revisar',
    ),
  ]
  // staging no es un cliente de /srv/citaagil: dominio-remote.sh no lo acepta.
  if (c !== 'staging') {
    partes.push(
      '<h4>Cambiar dominio o agregar alias</h4>',
      formulario(
        '/revisar',
        token,
        [
          oculto('accion', 'dominio'),
          oculto('cliente', c),
          entrada('Dominio (sin https://)', 'dominio', '', ' required'),
          '<p><label><input type="checkbox" name="alias" value="1"> Solo agregar como alias (el canónico no cambia)</label></p>',
        ].join('\n'),
        'Revisar',
      ),
    )
    partes.push(
      '<h4>Dar de baja</h4>',
      '<p>Borra la instalación, sus contenedores, sus datos y su sitio. Los respaldos del hosting se conservan.</p>',
      formulario(
        '/revisar',
        token,
        [oculto('accion', 'baja'), oculto('cliente', c)].join('\n'),
        'Revisar',
      ),
    )
  }
  return partes.join('\n')
}

/** La página principal. */
export function principal({
  token,
  toma,
  avisos,
  enCurso,
  historial,
  fichas,
  landingWork = {},
  plantillasWork = {},
  vitrinas = [],
  zona,
  error,
  campos,
}) {
  const out = []
  out.push(
    `<header class="card"><h1>Consola Cita Ágil</h1>`,
    `<p class="muted">Última toma: ${toma.hora ? esc(fechaHora(toma.hora, zona)) : 'todavía no hay'}${toma.tomando ? ' (tomando otra…)' : ''}${toma.error ? `. La última falló: ${esc(toma.error)}` : ''}</p>`,
    formulario('/actualizar', token, '', 'Actualizar ahora'),
    error ? `<p class="error">No se pudo: ${esc(error)}</p>` : '',
    `</header>`,
  )

  out.push(
    tarjeta(
      'Avisos',
      avisos.length
        ? `<ul class="aviso">\n${avisos.map((a) => `<li>${esc(a)}</li>`).join('\n')}\n</ul>`
        : '<p class="muted">Sin avisos.</p>',
    ),
  )

  out.push(
    tarjeta(
      'Trabajo en curso',
      enCurso
        ? `<p>${enlaceTrabajo(enCurso)} desde ${esc(fechaHora(Date.parse(enCurso.inicio), zona))}${enCurso.tarde ? ' (sin terminar a tiempo)' : ''}. Mientras corre no se puede lanzar otro.</p>`
        : '<p class="muted">Ninguno.</p>',
    ),
  )

  const instalaciones = []
  if (toma.filas.length) {
    instalaciones.push(
      '<table>',
      `<tr>${COLUMNAS.map(([, t]) => `<th>${esc(t)}</th>`).join('')}</tr>`,
      ...toma.filas.map(
        (f) => `<tr>${COLUMNAS.map(([k]) => `<td>${esc(f[k])}</td>`).join('')}</tr>`,
      ),
      '</table>',
    )
    for (const f of toma.filas) {
      const ficha = Object.hasOwn(fichas, f.etiqueta) ? fichas[f.etiqueta] : undefined
      instalaciones.push(
        `<details>\n<summary>${esc(f.etiqueta)}: ficha y acciones</summary>`,
        '<h3>Ficha</h3>',
        formFicha(token, f.etiqueta, ficha),
        '<h3>Acciones</h3>',
        enCurso ? `<p>Hay un trabajo en curso: ${enlaceTrabajo(enCurso)}.</p>` : '',
        accionesDe(token, f, ficha, {
          work: landingWork[f.etiqueta],
          plantillas: plantillasWork[f.etiqueta],
          enCurso,
        }),
        '</details>',
      )
    }
  } else {
    instalaciones.push('<p class="muted">Sin datos todavía.</p>')
  }
  out.push(tarjeta('Instalaciones', instalaciones.join('\n')))

  out.push(
    tarjeta(
      'Últimos trabajos',
      historial.length
        ? `<ul>\n${historial
            .map(
              (t) =>
                `<li>${esc(deSello(t.fecha, zona))} · ${enlaceTrabajo(t)} · ${esc(t.corriendo ? 'en curso' : t.code === null ? 'sin código' : `código ${t.code}`)}: ${esc(t.significado)}</li>`,
            )
            .join('\n')}\n</ul>`
        : '<p class="muted">Ninguno todavía.</p>',
    ),
  )

  out.push(
    tarjeta(
      'Alta de cliente',
      (enCurso ? `<p>Hay un trabajo en curso: ${enlaceTrabajo(enCurso)}.</p>` : '') +
        formAlta(token, campos?.accion === 'alta' ? campos : {}),
    ),
  )
  out.push(tarjeta('Vitrinas de prueba', cuerpoVitrina(token, vitrinas, campos, enCurso)))
  return documento(out.join('\n'))
}

function camposPublicarVitrina(v, etiquetaFija) {
  return [
    oculto('accion', 'vitrina-publicar'),
    etiquetaFija
      ? oculto('etiqueta', v.etiqueta ?? '')
      : entrada('Etiqueta', 'etiqueta', v.etiqueta ?? '', ' required'),
    entrada('Subdominio (sin https://)', 'dominio', v.dominio ?? '', ' required'),
    entrada('Nombre del salón', 'empresa', v.empresa ?? '', ' required'),
    entrada(
      'Capacidad (personas)',
      'capacidad',
      v.capacidad ?? '',
      ' required inputmode="numeric"',
    ),
    entrada('Zona horaria', 'zona', v.zona ?? 'America/Monterrey', ' required'),
    entrada(
      'Versión de la imagen',
      'version',
      v.version ?? '',
      ' required placeholder="1.2.0 o main-b1a97eb"',
    ),
  ].join('\n')
}

/** Una vitrina ya creada: volver a publicar el JSON o quitar solo ese subdominio. */
function tarjetaVitrina(token, x, campos, enCurso) {
  const f = x.ficha ?? {}
  const corregir =
    campos?.accion === 'vitrina-publicar' && campos.etiqueta === x.etiqueta ? campos : {}
  const v = {
    etiqueta: x.etiqueta,
    dominio: corregir.dominio || f.dominio || '',
    empresa: corregir.empresa || f.empresa || '',
    capacidad: corregir.capacidad || f.capacidad || '',
    zona: corregir.zona || f.zona || 'America/Monterrey',
    version: corregir.version || f.version || '',
  }
  const json = x.estado?.tieneJson ? 'con contenido.json' : 'sin contenido.json'
  const fotos = x.estado?.fotos?.length ?? 0
  const sitio = v.dominio ? ` · https://${esc(v.dominio)}` : ''
  const ocupado = enCurso
    ? `<p class="muted">Hay un trabajo en curso: ${enlaceTrabajo(enCurso)}.</p>`
    : ''
  return [
    `<details>\n<summary>${esc(x.etiqueta)}${sitio}</summary>`,
    `<p>${esc(json)} · ${fotos} fotos. Sube el JSON corregido y publica otra vez con el mismo subdominio: la página se reemplaza.</p>`,
    formularioMulti(
      '/vitrina/contenido',
      token,
      [
        oculto('etiqueta', x.etiqueta),
        '<p class="campo"><label>contenido.json<br><input type="file" name="contenido" accept="application/json,.json" required></label></p>',
      ].join('\n'),
      'Subir contenido.json',
    ),
    formularioMulti(
      '/vitrina/fotos',
      token,
      [
        oculto('etiqueta', x.etiqueta),
        '<p class="campo"><label>Fotos<br><input type="file" name="fotos" accept="image/jpeg,image/png,image/webp" multiple required></label></p>',
      ].join('\n'),
      'Subir fotos',
    ),
    '<h4>Publicar de nuevo</h4>',
    ocupado,
    enCurso ? '' : formulario('/revisar', token, camposPublicarVitrina(v, true), 'Revisar'),
    '<h4>Dar de baja</h4>',
    f.dominio
      ? '<p>Quita este subdominio y su página. Las demás vitrinas siguen en el mismo contenedor.</p>'
      : '<p class="muted">No consta su subdominio. Publícala una vez y después podrás darla de baja.</p>',
    f.dominio ? ocupado : '',
    enCurso || !f.dominio
      ? ''
      : formulario(
          '/revisar',
          token,
          [
            oculto('accion', 'vitrina-baja'),
            oculto('etiqueta', x.etiqueta),
            oculto('dominio', f.dominio),
          ].join('\n'),
          'Revisar',
        ),
    '</details>',
  ].join('\n')
}

/** Carpeta de trabajo de una página de muestra y el alta de su subdominio. */
function cuerpoVitrina(token, vitrinas, campos, enCurso) {
  const v = campos?.accion === 'vitrina-publicar' ? campos : {}
  const lista =
    vitrinas.length === 0
      ? '<p class="muted">Todavía no hay vitrinas. La primera se crea abajo.</p>'
      : vitrinas.map((x) => tarjetaVitrina(token, x, campos, enCurso)).join('\n')
  return [
    '<p>Una sola aplicación sirve todas. Cada una es solo la página pública, en su subdominio, sin base de datos, sin worker y sin acceso del equipo. El DNS del subdominio tiene que apuntar a este VPS antes de publicar.</p>',
    '<p><a href="/landing/plantilla">Descargar plantilla</a></p>',
    lista,
    '<h3>Nueva</h3>',
    formularioMulti(
      '/vitrina/contenido',
      token,
      [
        entrada('Etiqueta', 'etiqueta', v.etiqueta ?? '', ' required'),
        '<p class="campo"><label>contenido.json<br><input type="file" name="contenido" accept="application/json,.json" required></label></p>',
      ].join('\n'),
      'Subir contenido.json',
    ),
    formularioMulti(
      '/vitrina/fotos',
      token,
      [
        entrada('Etiqueta', 'etiqueta', v.etiqueta ?? '', ' required'),
        '<p class="campo"><label>Fotos<br><input type="file" name="fotos" accept="image/jpeg,image/png,image/webp" multiple required></label></p>',
      ].join('\n'),
      'Subir fotos',
    ),
    '<h4>Publicar</h4>',
    enCurso ? `<p>Hay un trabajo en curso: ${enlaceTrabajo(enCurso)}.</p>` : '',
    enCurso ? '' : formulario('/revisar', token, camposPublicarVitrina(v, false), 'Revisar'),
  ].join('\n')
}

/**
 * La pantalla de revisión: el comando exacto y, para el alta, la simulación. Con `whatsapp`
 * ({ proveedor, url, instancia, mascara }) y `borrador`, los datos de WhatsApp: el token solo
 * enmascarado y, en el formulario, solo el id del borrador que lo guarda en memoria.
 */
export function revision({
  token,
  accion,
  campos,
  pasos,
  comoTexto,
  simulacion,
  actual,
  whatsapp,
  borrador,
}) {
  const bloques = [
    `<header class="card"><h1>Revisar: ${esc(NOMBRE_ACCION[accion] ?? accion)}</h1>`,
    actual ? `<p>Versión actual → nueva: ${esc(actual)} → ${esc(campos.version)}</p>` : '',
    accion === 'plantillas-publicar'
      ? `<p>${esc(NOMBRE_TIPO[campos.tipo] ?? campos.tipo)} de ${esc(campos.cliente)}: se publica lo que hay en su carpeta de trabajo como una versión nueva.</p>`
      : '',
    accion === 'grupo'
      ? `<p>${campos.quitar === '1' ? 'Se quita el grupo de avisos' : `Grupo de avisos: ${esc(campos.grupo)}`} de ${esc(campos.cliente)}. El .env de la instalación cambia y web y worker se recrean (un momento sin servicio); si la app no sana, vuelve al .env anterior.</p>`
      : '',
    `</header>`,
  ]
  if (whatsapp) {
    const filas = [
      ['Instalación', campos.cliente],
      ['Proveedor', PROVEEDOR[whatsapp.proveedor] ?? whatsapp.proveedor],
      ...(whatsapp.proveedor === 'fake'
        ? []
        : [
            ['URL', whatsapp.url],
            ['Instancia', whatsapp.instancia],
            ['Token', whatsapp.mascara],
          ]),
    ]
    bloques.push(
      tarjeta(
        'WhatsApp',
        `<table>${filas.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>` +
          '<p>El .env de la instalación cambia y web y worker se recrean (un momento sin servicio). Si la app no sana, vuelve al .env anterior.</p>',
      ),
    )
  }
  if (simulacion) {
    bloques.push(
      tarjeta(
        `Simulación (--dry-run): ${simulacion.significado}`,
        `<pre>${esc(simulacion.salida)}</pre>`,
      ),
    )
  }
  bloques.push(
    tarjeta(
      'Se va a correr',
      `<ol>\n${pasos.map((p) => `<li><code>${esc(comoTexto(p))}</code>${p.secreto ? ' (la salida se ve una vez y no se guarda)' : ''}${typeof p.entrada === 'string' ? (accion === 'grupo' ? ' (el id del grupo va por la entrada estándar, no en el comando)' : ' (proveedor, instancia y token van por la entrada estándar, no en el comando)') : ''}</li>`).join('\n')}\n</ol>`,
    ),
  )
  const acciones = []
  const simBloquea =
    simulacion &&
    !(
      simulacion.code === 0 ||
      ((accion === 'landing-publicar' || accion === 'vitrina-publicar') && simulacion.code === 3)
    )
  if (simBloquea) {
    acciones.push(
      accion === 'alta'
        ? '<p class="error">La simulación no terminó bien: corrige el formulario antes de ejecutar.</p>'
        : '<p class="error">La simulación no terminó bien. No se puede ejecutar: revisa la salida de la simulación.</p>',
    )
    if (accion === 'alta' || accion === 'vitrina-publicar') {
      acciones.push(
        formulario(
          '/corregir',
          token,
          [
            oculto('accion', accion),
            ...(CAMPOS[accion] ?? []).map((k) => oculto(k, campos[k] ?? '')),
          ].join('\n'),
          'Corregir los datos',
        ),
      )
    }
  } else {
    if (
      (accion === 'landing-publicar' || accion === 'vitrina-publicar') &&
      simulacion?.code === 3
    ) {
      acciones.push('<p class="error">Hay avisos; puedes publicar de todos modos.</p>')
    }
    acciones.push(
      formulario(
        '/ejecutar',
        token,
        [
          oculto('accion', accion),
          ...(CAMPOS[accion] ?? []).map((k) => oculto(k, campos[k] ?? '')),
          ...(borrador ? [oculto('borrador', borrador)] : []),
          // La baja es irreversible: se escribe el nombre del cliente para poder ejecutar.
          ...(accion === 'baja' || accion === 'vitrina-baja'
            ? [
                entrada(
                  `Escribe «${String((accion === 'vitrina-baja' ? campos.etiqueta : campos.cliente) ?? '').trim()}» para confirmar`,
                  'confirmacion',
                  '',
                  ' required autocomplete="off"',
                ),
              ]
            : []),
        ].join('\n'),
        'Ejecutar',
      ),
    )
  }
  acciones.push('<p><a href="/">Volver sin ejecutar</a></p>')
  bloques.push(tarjeta('Acción', acciones.join('\n')))
  return documento(bloques.join('\n'))
}

/**
 * La bitácora de un trabajo. El secreto solo llega como respuesta al POST del botón
 * (`hayEnlace` lo ofrece, con el token) y se pinta esta única vez.
 */
export function trabajo({ info, secreto, hayEnlace = false, token, zona = 'America/Monterrey' }) {
  const out = [
    `<header class="card"><h1>${esc(NOMBRE_ACCION[info.accion] ?? info.accion)}: ${esc(info.cliente)}</h1>`,
    `<p>Desde ${esc(deSello(info.fecha, zona))}. ${info.corriendo ? `En curso${info.tarde ? ', sin terminar a tiempo' : ''}; esta página se recarga sola.` : `Terminó: ${esc(info.code === null ? 'sin código' : `código ${info.code}`)}, ${esc(info.significado)}.`}</p></header>`,
  ]
  const datos = info.datos
  // Traer la actual o la vista previa listas: los archivos ya están en la carpeta de trabajo.
  const c = datos?.campos?.cliente
  const tipo = datos?.campos?.tipo
  if (
    !info.corriendo &&
    info.code === 0 &&
    (info.accion === 'plantillas-traer' || info.accion === 'plantillas-vista') &&
    /^[a-z0-9-]+$/.test(String(c ?? '')) &&
    esTipoPlantilla(tipo)
  ) {
    const base = basePlantilla(c, tipo)
    out.push(
      tarjeta(
        'Archivos',
        `<p class="fila-acciones">${(info.accion === 'plantillas-vista'
          ? [enlace(`${base}/prueba.pdf`, 'Descargar PDF de prueba')]
          : [
              enlace(`${base}/plantilla.txt`, 'Descargar plantilla.txt'),
              enlace(`${base}/datos.json`, 'Descargar datos.json'),
            ]
        ).join('\n')}</p>`,
      ),
    )
  }
  if (!info.corriendo && info.code !== 0 && datos && REINTENTABLES.includes(info.accion)) {
    const directa = DIRECTAS.includes(info.accion)
    const rutaReintento = directa ? '/ejecutar' : '/revisar'
    out.push(
      tarjeta(
        'Reintentar',
        (directa
          ? '<p>Vuelve a correr con la carpeta de trabajo actual.</p>'
          : '<p>Vuelve a revisar y a simular con estos datos; el script sigue donde quedó.</p>') +
          formulario(
            rutaReintento,
            token,
            [
              oculto('accion', info.accion),
              ...(CAMPOS[info.accion] ?? []).map((k) => oculto(k, datos.campos?.[k] ?? '')),
            ].join('\n'),
            'Reintentar con los mismos datos',
          ),
      ),
    )
  }
  // Alta lista pero sin enlace a la mano (ya se mostró o la consola se reinició): otro enlace.
  if (
    !info.corriendo &&
    info.code === 0 &&
    info.accion === 'alta' &&
    !hayEnlace &&
    (secreto === null || secreto === undefined) &&
    datos?.campos
  ) {
    out.push(
      tarjeta(
        'Otro enlace de acceso',
        '<p>El enlace del Propietario ya no está a la mano; revisa y genera otro.</p>' +
          formulario(
            '/revisar',
            token,
            [
              oculto('accion', 'enlace'),
              oculto('cliente', datos.campos.cliente ?? ''),
              oculto('correo', datos.campos.correo ?? ''),
            ].join('\n'),
            'Generar otro enlace',
          ),
      ),
    )
  }
  if (hayEnlace && (secreto === null || secreto === undefined)) {
    out.push(
      tarjeta(
        'Enlace de acceso del Propietario',
        '<p>Se muestra una sola vez y no se guarda: tenlo listo para copiarlo.</p>' +
          formulario(`/trabajo/${info.id}/enlace`, token, '', 'Mostrar el enlace'),
      ),
    )
  }
  if (secreto !== null && secreto !== undefined) {
    out.push(
      tarjeta(
        'Cópialo ahora: no se guarda',
        `<pre>${esc(secreto)}</pre>` +
          '<p>Si cierras esta página se pierde; genera otro con «Enlace de acceso del Propietario».</p>',
      ),
    )
  }
  out.push(tarjeta('Bitácora', `<pre>${esc(info.texto)}</pre><p><a href="/">Volver</a></p>`))
  return documento(out.join('\n'), { refrescar: info.corriendo })
}

/** Una página corta con un mensaje (ocupado, no existe, error). */
export function mensaje({ titulo, texto, enlace }) {
  return documento(
    tarjeta(
      titulo,
      [
        `<p>${esc(texto)}</p>`,
        enlace ? `<p><a href="${esc(enlace.href)}">${esc(enlace.texto)}</a></p>` : '',
        '<p><a href="/">Volver</a></p>',
      ].join('\n'),
    ),
  )
}
