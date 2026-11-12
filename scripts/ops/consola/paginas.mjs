// Páginas de la consola (diseño §2): HTML plano, sin CSS, sin JavaScript y sin atributos `style`.
// Todo valor pasa por `esc`; cada formulario POST lleva el token.
import { esc } from './html.mjs'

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
}

// Acciones que se reintentan con los datos guardados.
const REINTENTABLES = ['alta', 'actualizar', 'dominio', 'baja', 'landing-publicar', 'landing-simular']

const NOMBRE_ACCION = {
  alta: 'Alta de cliente',
  actualizar: 'Actualizar versión',
  enlace: 'Enlace de acceso del Propietario',
  dominio: 'Cambiar dominio o agregar alias',
  baja: 'Dar de baja',
  'landing-simular': 'Simular página pública',
  'landing-publicar': 'Publicar página pública',
}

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
    '<meta name="viewport" content="width=device-width">\n' +
    (refrescar ? '<meta http-equiv="refresh" content="2">\n' : '') +
    '<title>Consola Cita Ágil</title>\n</head>\n<body>\n' +
    cuerpo +
    '\n</body>\n</html>\n'
  )
}

const tokenOculto = (token) => `<input type="hidden" name="token" value="${esc(token)}">`
const oculto = (n, v) => `<input type="hidden" name="${esc(n)}" value="${esc(v)}">`
const formulario = (accion, token, dentro, boton) =>
  `<form method="post" action="${esc(accion)}">\n${tokenOculto(token)}\n${dentro}\n<p><button type="submit">${esc(boton)}</button></p>\n</form>`
const formularioMulti = (accion, token, dentro, boton) =>
  `<form method="post" action="${esc(accion)}" enctype="multipart/form-data">\n${tokenOculto(token)}\n${dentro}\n<p><button type="submit">${esc(boton)}</button></p>\n</form>`
const entrada = (etq, nombre, valor = '', extra = '') =>
  `<p><label>${esc(etq)}<br><input name="${esc(nombre)}" value="${esc(valor)}"${extra}></label></p>`
const enlaceTrabajo = (t) =>
  `<a href="/trabajo/${esc(t.id)}">${esc(t.accion)} ${esc(t.cliente)}</a>`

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
      `<p><label>Alias (uno por línea, opcional)<br><textarea name="alias" rows="3" cols="40">${esc(v.alias)}</textarea></label></p>`,
      entrada('Versión (X.Y.Z o main-sha7)', 'version', v.version, ' required'),
      `<p><label>Plan<br><select name="plan">${['starter', 'plus', 'max']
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
      entrada('Prueba hasta (AAAA-MM-DD)', 'pruebaHasta', f.pruebaHasta, ' type="date"'),
      entrada('Día de cobro (1 a 28)', 'dia', cobro.dia ?? '', ' inputmode="numeric"'),
      entrada('Pagado hasta (AAAA-MM-DD)', 'pagadoHasta', cobro.pagadoHasta, ' type="date"'),
      `<p><label>Notas<br><textarea name="notas" rows="4" cols="60">${esc(f.notas)}</textarea></label></p>`,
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

function accionesDe(token, fila, ficha, { work, enCurso } = {}) {
  const c = fila.etiqueta
  const partes = [
    landingDe(token, fila, work, enCurso),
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
  zona,
  error,
  campos,
}) {
  const out = ['<h1>Consola Cita Ágil</h1>']
  out.push(
    `<p>Última toma: ${toma.hora ? esc(fechaHora(toma.hora, zona)) : 'todavía no hay'}${toma.tomando ? ' (tomando otra…)' : ''}${toma.error ? `. La última falló: ${esc(toma.error)}` : ''}</p>`,
    formulario('/actualizar', token, '', 'Actualizar ahora'),
  )
  if (error) out.push(`<p><strong>No se pudo: ${esc(error)}</strong></p>`)

  out.push('<h2>Avisos</h2>')
  out.push(
    avisos.length
      ? `<ul>\n${avisos.map((a) => `<li>${esc(a)}</li>`).join('\n')}\n</ul>`
      : '<p>Sin avisos.</p>',
  )

  out.push('<h2>Trabajo en curso</h2>')
  out.push(
    enCurso
      ? `<p>${enlaceTrabajo(enCurso)} desde ${esc(fechaHora(Date.parse(enCurso.inicio), zona))}${enCurso.tarde ? ' (sin terminar a tiempo)' : ''}. Mientras corre no se puede lanzar otro.</p>`
      : '<p>Ninguno.</p>',
  )

  out.push('<h2>Instalaciones</h2>')
  if (toma.filas.length) {
    out.push(
      '<table border="1">',
      `<tr>${COLUMNAS.map(([, t]) => `<th>${esc(t)}</th>`).join('')}</tr>`,
      ...toma.filas.map(
        (f) => `<tr>${COLUMNAS.map(([k]) => `<td>${esc(f[k])}</td>`).join('')}</tr>`,
      ),
      '</table>',
    )
    for (const f of toma.filas) {
      const ficha = Object.hasOwn(fichas, f.etiqueta) ? fichas[f.etiqueta] : undefined
      out.push(
        `<details>\n<summary>${esc(f.etiqueta)}: ficha y acciones</summary>`,
        '<h3>Ficha</h3>',
        formFicha(token, f.etiqueta, ficha),
        '<h3>Acciones</h3>',
        enCurso ? `<p>Hay un trabajo en curso: ${enlaceTrabajo(enCurso)}.</p>` : '',
        accionesDe(token, f, ficha, {
          work: landingWork[f.etiqueta],
          enCurso,
        }),
        '</details>',
      )
    }
  } else {
    out.push('<p>Sin datos todavía.</p>')
  }

  out.push('<h2>Últimos trabajos</h2>')
  out.push(
    historial.length
      ? `<ul>\n${historial
          .map(
            (t) =>
              `<li>${esc(deSello(t.fecha, zona))} · ${enlaceTrabajo(t)} · ${esc(t.corriendo ? 'en curso' : t.code === null ? 'sin código' : `código ${t.code}`)}: ${esc(t.significado)}</li>`,
          )
          .join('\n')}\n</ul>`
      : '<p>Ninguno todavía.</p>',
  )

  out.push('<h2>Alta de cliente</h2>')
  if (enCurso) out.push(`<p>Hay un trabajo en curso: ${enlaceTrabajo(enCurso)}.</p>`)
  out.push(formAlta(token, campos?.accion === 'alta' ? campos : {}))
  return documento(out.join('\n'))
}

/** La pantalla de revisión: el comando exacto y, para el alta, la simulación. */
export function revision({ token, accion, campos, pasos, comoTexto, simulacion, actual }) {
  const out = [`<h1>Revisar: ${esc(NOMBRE_ACCION[accion] ?? accion)}</h1>`]
  if (actual) out.push(`<p>Versión actual → nueva: ${esc(actual)} → ${esc(campos.version)}</p>`)
  if (simulacion) {
    out.push(
      `<h2>Simulación (--dry-run): ${esc(simulacion.significado)}</h2>`,
      `<pre>${esc(simulacion.salida)}</pre>`,
    )
  }
  out.push(
    '<h2>Se va a correr</h2>',
    `<ol>\n${pasos.map((p) => `<li><code>${esc(comoTexto(p))}</code>${p.secreto ? ' (la salida se ve una vez y no se guarda)' : ''}</li>`).join('\n')}\n</ol>`,
  )
  const simBloquea =
    simulacion &&
    !(
      simulacion.code === 0 ||
      (accion === 'landing-publicar' && simulacion.code === 3)
    )
  if (simBloquea) {
    out.push(
      accion === 'alta'
        ? '<p><strong>La simulación no terminó bien: corrige el formulario antes de ejecutar.</strong></p>'
        : '<p><strong>La simulación no terminó bien. No se puede ejecutar: revisa la salida de la simulación.</strong></p>',
    )
    if (accion === 'alta') {
      out.push(
        formulario(
          '/corregir',
          token,
          [oculto('accion', 'alta'), ...CAMPOS.alta.map((k) => oculto(k, campos[k] ?? ''))].join(
            '\n',
          ),
          'Corregir los datos',
        ),
      )
    }
  } else {
    if (accion === 'landing-publicar' && simulacion?.code === 3) {
      out.push('<p><strong>Hay avisos; puedes publicar de todos modos.</strong></p>')
    }
    out.push(
      formulario(
        '/ejecutar',
        token,
        [
          oculto('accion', accion),
          ...(CAMPOS[accion] ?? []).map((k) => oculto(k, campos[k] ?? '')),
          // La baja es irreversible: se escribe el nombre del cliente para poder ejecutar.
          ...(accion === 'baja'
            ? [
                entrada(
                  `Escribe «${String(campos.cliente ?? '').trim()}» para confirmar`,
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
  out.push('<p><a href="/">Volver sin ejecutar</a></p>')
  return documento(out.join('\n'))
}

/**
 * La bitácora de un trabajo. El secreto solo llega como respuesta al POST del botón
 * (`hayEnlace` lo ofrece, con el token) y se pinta esta única vez.
 */
export function trabajo({ info, secreto, hayEnlace = false, token, zona = 'America/Monterrey' }) {
  const out = [
    `<h1>${esc(NOMBRE_ACCION[info.accion] ?? info.accion)}: ${esc(info.cliente)}</h1>`,
    `<p>Desde ${esc(deSello(info.fecha, zona))}. ${info.corriendo ? `En curso${info.tarde ? ', sin terminar a tiempo' : ''}; esta página se recarga sola.` : `Terminó: ${esc(info.code === null ? 'sin código' : `código ${info.code}`)}, ${esc(info.significado)}.`}</p>`,
  ]
  const datos = info.datos
  if (!info.corriendo && info.code !== 0 && datos && REINTENTABLES.includes(info.accion)) {
    const rutaReintento = info.accion === 'landing-simular' ? '/ejecutar' : '/revisar'
    out.push(
      '<h2>Reintentar</h2>',
      info.accion === 'landing-simular'
        ? '<p>Vuelve a simular con la carpeta de trabajo actual.</p>'
        : '<p>Vuelve a revisar y a simular con estos datos; el script sigue donde quedó.</p>',
      formulario(
        rutaReintento,
        token,
        [
          oculto('accion', info.accion),
          ...(CAMPOS[info.accion] ?? []).map((k) => oculto(k, datos.campos?.[k] ?? '')),
        ].join('\n'),
        'Reintentar con los mismos datos',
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
      '<h2>Otro enlace de acceso</h2>',
      '<p>El enlace del Propietario ya no está a la mano; revisa y genera otro.</p>',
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
    )
  }
  if (hayEnlace && (secreto === null || secreto === undefined)) {
    out.push(
      '<h2>Enlace de acceso del Propietario</h2>',
      '<p>Se muestra una sola vez y no se guarda: tenlo listo para copiarlo.</p>',
      formulario(`/trabajo/${info.id}/enlace`, token, '', 'Mostrar el enlace'),
    )
  }
  if (secreto !== null && secreto !== undefined) {
    out.push(
      '<h2>Cópialo ahora: no se guarda</h2>',
      `<pre>${esc(secreto)}</pre>`,
      '<p>Si cierras esta página se pierde; genera otro con «Enlace de acceso del Propietario».</p>',
    )
  }
  out.push('<h2>Bitácora</h2>', `<pre>${esc(info.texto)}</pre>`, '<p><a href="/">Volver</a></p>')
  return documento(out.join('\n'), { refrescar: info.corriendo })
}

/** Una página corta con un mensaje (ocupado, no existe, error). */
export function mensaje({ titulo, texto, enlace }) {
  return documento(
    [
      `<h1>${esc(titulo)}</h1>`,
      `<p>${esc(texto)}</p>`,
      enlace ? `<p><a href="${esc(enlace.href)}">${esc(enlace.texto)}</a></p>` : '',
      '<p><a href="/">Volver</a></p>',
    ].join('\n'),
  )
}
