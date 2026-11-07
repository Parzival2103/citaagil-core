# Consola del operador — diseño

> **For agentic workers:** este documento fija qué es la consola del operador, dónde corre y qué puede ver y hacer. El usuario aprobó el enfoque el 2026-11-06 en el chat de la sesión coordinadora: consola que **ejecuta** acciones, con las acciones y la ficha que se listan abajo. Spec de producto: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` §2.3 (exclusiones) y §10 (operación). Donde este diseño cambia el spec, el cambio está en «Parche al spec», aprobado por el usuario el 2026-11-06 y aplicado en la r13. El plan es `docs/superpowers/plans/2026-11-06-consola-operador-implementation.md`.

**Goal:** que el operador vea en una sola página el estado de todas las instalaciones del VPS y lance desde ahí el alta de un cliente, la actualización de versión, el enlace de acceso del Propietario y el cambio de dominio, sin escribir comandos a mano. La misma página guarda la ficha de cada cliente: contacto, trato, prueba, cobro y notas.

## Decisiones (usuario, 2026-11-06)

| Pregunta | Respuesta |
|---|---|
| ¿La consola ejecuta o solo arma el comando? | **Ejecuta.** |
| ¿Qué acciones? | Alta de cliente, actualizar versión, acceso del Propietario, cambiar dominio. Respaldo y ensayo **no**: siguen por cron. |
| ¿Qué guarda la ficha? | Contacto, trato y prueba, fechas de cobro, notas. |
| ¿Estilos? | Ninguno. Una página de HTML plano. |

## 1. Forma

- **Un programa Node sin dependencias** (`node:http`, `node:child_process`, `node:fs`), en `scripts/ops/consola.mjs` más su carpeta `scripts/ops/consola/`. Llega al VPS con `subir-ops.sh`, igual que los demás scripts, a `/opt/citaagil/ops/scripts/ops/`.
- **Corre en el VPS como servicio de systemd** (`citaagil-consola.service`), como root: las acciones mueven Docker, CloudPanel y `/srv/citaagil`, y ya corren como root cuando se lanzan por ssh.
- **Escucha solo en `127.0.0.1:3099`.** El operador la abre con un túnel: `ssh -L 3099:localhost:3099 lebytek-vps` y `http://localhost:3099`. No tiene dirección pública, ni sitio en CloudPanel, ni usuario y contraseña propios: la protege la llave ssh del operador.
- **Node del host:** el VPS tiene Node 22 en el `PATH` (comprobado el 2026-11-06). La consola usa solo módulos de Node estables desde la 18; el servicio guarda la ruta absoluta que da `command -v node` al instalarlo.
- **No es parte de la app.** La app de cada cliente no sabe que la consola existe, no recibe tokens nuevos ni abre rutas nuevas. La consola lee lo que ya existe y llama a los scripts de `scripts/ops/`.

## 2. La página

Una sola página, sin CSS ni JavaScript. Se recarga con un botón; las vistas de un trabajo en curso se recargan solas con `<meta http-equiv="refresh">`.

1. **Avisos** arriba: prueba que vence en 7 días o menos, prueba vencida, cobro vencido, instalación caída o degradada, falla abierta de respaldo, documentos o WhatsApp, último ensayo fallido.
2. **Tabla de instalaciones**, una fila por cada carpeta que da `instalaciones` (`scripts/ops/lib/comun.sh`, la misma lista que usan respaldos, vigilancia y ensayos; staging incluido con la etiqueta `staging`):

   | Columna | Fuente |
   |---|---|
   | Cliente, URL, puerto | `.env`: `APP_URL`, `WEB_PORT` |
   | Plan y topes | `.env`: `PLAN`, `MAX_VENUES`, `MAX_USERS` |
   | Estado, versión, mantenimiento, migración, latido del worker | `GET http://127.0.0.1:<WEB_PORT>/api/health` |
   | Usuarios y salones contra el tope, alta, último inicio de sesión, eventos, citas, mensajes, documentos | `pnpm cli stats --json` dentro del contenedor `web` (§4). Con una versión que aún no lo trae: «—». |
   | Avisos fallidos, mensajes inciertos, documentos rotos | `pnpm cli check --json` (ya existe) |
   | Fallas abiertas | archivos de `/var/lib/citaagil/estado/<etiqueta>.*` que dicen `falla` (los escribe `healthcheck.sh` con `marcar`) |
   | Último respaldo local y última subida | fecha de `backups/ULTIMO_LOCAL` y `backups/ULTIMA_SUBIDA` de la instalación, con el mismo umbral de 26 h que `healthcheck.sh` |
   | Último ensayo | última línea de esa instalación en `/var/log/citaagil/ensayos.log` |
   | RAM | `docker stats --no-stream` de los contenedores del proyecto |

3. **Ficha** de cada cliente (desplegable) con su formulario de edición.
4. **Formularios de acción**: alta, y por instalación: actualizar, enlace del Propietario, cambiar dominio o agregar alias.
5. **Últimos trabajos**: los 20 más recientes, con su resultado y su bitácora.

Las métricas se juntan en segundo plano cada 5 minutos y con el botón «Actualizar ahora». La página muestra la hora de la última toma; nunca espera a que respondan todas las instalaciones para pintarse. Cada fuente tiene su propio tope de tiempo y, si falla, su celda dice «sin dato» y el motivo, sin tumbar la fila.

## 3. Acciones

Cada acción llama a un script que ya existe o que trae el plan de alta (`docs/superpowers/plans/2026-11-06-alta-cliente-implementation.md`). La consola **no reimplementa** nada de lo que hacen los scripts: arma los argumentos, los muestra, los corre y enseña su salida.

| Acción | Script (en el VPS) | Paso de revisión antes de ejecutar |
|---|---|---|
| Alta de cliente | `alta-remote.sh … <cliente> <dominio> <imagen:versión> <plan> <salones\|-> <correo> <nombre>`, y al terminar bien `enlace-propietario.sh <cliente> <correo> consola` | Corre primero el mismo comando con `--dry-run` y muestra su salida (puerto, URL y por qué se detendría). |
| Actualizar versión | `upgrade-remote.sh <dir> ghcr.io/parzival2103/citaagil:<versión> <versión>`, los mismos argumentos que le pasa hoy `upgrade.sh` (sin `--forzar`) | Muestra versión actual → versión nueva y el comando. |
| Acceso del Propietario | `enlace-propietario.sh <cliente> <correo> consola` | Muestra el comando. |
| Cambiar dominio / agregar alias | `dominio-remote.sh [--alias] --operador consola <cliente> <dominio>` | Muestra el comando. |

Reglas comunes:

- **Dos pasos:** el formulario lleva a una pantalla de revisión con el comando exacto; solo el botón «Ejecutar» de esa pantalla lo corre.
- **Un trabajo a la vez** en toda la consola. Mientras corre uno, los formularios dicen cuál está en curso y enlazan a él. Los scripts mantienen además sus propios candados.
- **Bitácora** de cada trabajo en `/var/log/citaagil/consola/<fecha>-<acción>-<cliente>.log`, con el comando, la salida, el código de salida y su significado según el script (por ejemplo, `4` de `alta-remote.sh` = «falló a medias: volver a correr»).
- **El enlace de acceso del Propietario se muestra una sola vez** en la pantalla del trabajo y no se escribe en la bitácora ni en disco; la bitácora dice «enlace generado (no se guarda)». Cerrar la página lo pierde; se genera otro.
- **Los trabajos largos sobreviven a la consola.** Alta, actualización y dominio arrancan como proceso aparte (`detached`, su propio grupo), con la salida directo a su bitácora, como hace hoy `upgrade.sh` con `setsid nohup`. Si la consola se reinicia (por ejemplo, al correr `subir-ops.sh`) en medio de una actualización, la actualización sigue y la ventana de mantenimiento se cierra igual. El servicio usa `KillMode=process` para que systemd no mate a esos procesos. El trabajo en curso queda anotado en `/var/lib/citaagil/consola/trabajo.json` (pid, acción, cliente, bitácora); al arrancar, la consola lo retoma si el pid sigue vivo.
- **El enlace del Propietario es la excepción:** dura segundos y su salida se guarda solo en memoria.
- **Tope de 30 minutos** por trabajo. Si se pasa, la consola lo marca «sin terminar a tiempo» y avisa por `alerta.sh`, **sin matarlo**: cortar una actualización a medias es peor que esperar. Los scripts se pueden volver a correr y siguen donde quedaron.
- `OPERATOR=consola` en el entorno de cada trabajo, para la auditoría de la app.
- **La baja de un cliente no está en la consola.** Sigue siendo manual.

## 4. `pnpm cli stats --json` (en la app)

El único cambio a la app. Comando de solo lectura que imprime una línea de JSON con **conteos y fechas, nunca datos de los clientes del salón** (sin nombres, teléfonos, importes ni textos):

```json
{
  "v": 1,
  "usuarios": { "activos": 4, "archivados": 1 },
  "salones": { "activos": 2, "archivados": 0 },
  "alta": "2026-11-20T18:04:11.000Z",
  "ultimoInicioSesion": "2026-12-01T15:30:00.000Z",
  "eventos": { "proximos": 12, "creados30d": 7 },
  "citas30d": 9,
  "mensajes30d": { "enviados": 31, "fallidos": 1 },
  "documentos30d": 14
}
```

- `alta` = `Company.onboardingConfirmedAt`; `null` si el Propietario no ha terminado `/empezar`.
- `ultimoInicioSesion` = la `Session` más reciente por `createdAt`; `null` si no hay.
- `eventos.proximos` = eventos `HOLD` o `CONFIRMED` con `eventDate` ≥ hoy en la zona de la instalación (`src/lib/time`). Los demás conteos son de los últimos 30 días por `createdAt` (`issuedAt` en documentos). Mensajes enviados = `SENT` o `ACCEPTED`; fallidos = `FAILED` o `FAILED_PROVIDER`.
- `v` cambia solo si cambia el significado de un campo; la consola muestra «—» para una `v` que no conoce.
- Llega a cada cliente con la versión que lo traiga; antes, la consola muestra «—» en esas columnas.

## 5. La ficha del cliente

- Archivo `/etc/citaagil/consola/clientes.json`, permisos `600`, dueño root. Se escribe a un temporal y se renombra, para no dejar un archivo a medias.
- Una entrada por carpeta de instalación:

  | Campo | Contenido |
  |---|---|
  | `contacto` | `nombre`, `telefono`, `correo` |
  | `trato` | `plan` acordado (texto: puede no coincidir con `PLAN` del `.env`, por ejemplo durante una prueba), `precio` (texto tal como se acordó, p. ej. `1500 MXN/mes`) |
  | `pruebaHasta` | fecha `AAAA-MM-DD` o vacío |
  | `cobro` | `dia` (1–28) y `pagadoHasta` (`AAAA-MM-DD`) |
  | `notas` | texto libre |

- El formulario de alta crea la ficha con el nombre y el correo del Propietario. Las demás se llenan después.
- **Es solo un registro.** La consola no cobra, no bloquea y no avisa al cliente. La app no lo lee (D-24).
- Las fechas de los avisos se calculan en `America/Monterrey`, la misma zona del resumen diario del vigía.
- **Respaldo:** `backup.sh --todos` sube la ficha cifrada a `cifrado:_consola/clientes.json` cada noche, si existe. Si la subida falla, se marca y avisa como los demás respaldos (`_consola.ficha`: empieza con `_` para que no se confunda con el estado de un cliente).

## 6. Seguridad

La consola no tiene usuario y contraseña porque solo se alcanza por el túnel ssh. Eso deja dos riesgos que se cierran así:

- **Otra página del navegador del operador** podría enviar un formulario a `http://localhost:3099` mientras el túnel está abierto. Toda petición `POST` exige: un token aleatorio que el servidor genera al arrancar y pone en sus propios formularios, y un encabezado `Origin` igual a `http://localhost:3099` o `http://127.0.0.1:3099`. Si falta cualquiera, responde 403 sin hacer nada.
- **Rebinding de DNS:** cualquier petición cuyo `Host` no sea `localhost:3099` ni `127.0.0.1:3099` recibe 403.
- Encabezados en todas las respuestas: `Cache-Control: no-store`, `X-Frame-Options: DENY`, `Content-Security-Policy: default-src 'none'; form-action 'self'; frame-ancestors 'none'`. La página no necesita estilos ni scripts, así que la política puede cerrarlo todo.
- **Sin secretos en pantalla:** del `.env` solo se leen las claves de una lista cerrada (`APP_URL`, `WEB_PORT`, `APP_VERSION`, `APP_MODE`, `PLAN`, `MAX_VENUES`, `MAX_USERS`). Todo valor que llega a la página se escapa como HTML.
- **Entradas validadas** antes de armar un comando: nombre de cliente con la misma regla que `alta-remote.sh`, dominio, versión (`X.Y.Z` o `main-<sha7>`), plan, correo. Los argumentos van como arreglo a `spawn`, nunca dentro de una cadena de shell.
- Si el servicio se configura para escuchar en una dirección que no sea `127.0.0.1` ni `localhost`, no arranca.

## 7. Pruebas

- **`cli stats`:** prueba de base de datos (`tests/db/`) con datos de dos salones que comprueba cada conteo, los cortes de 30 días y de «hoy», y que la salida no contiene ningún nombre ni teléfono de cliente.
- **Consola:** `node --test` (entra en `pnpm test:ops`). Funciones puras (leer el `.env` por lista cerrada, armar la fila de métricas, avisos de la ficha con «hoy» fijo, validar y armar los argumentos de cada acción, escapar HTML) y el servidor levantado en un puerto libre con scripts dobles: 403 sin token, sin `Origin` o con otro `Host`; revisión y ejecución de un alta simulada; un solo trabajo a la vez; el enlace no queda en la bitácora.
- **Puerta en el VPS** con un cliente de prueba: alta, enlace, alias, actualización y la ficha; luego la baja manual de esa instalación.

## Criterios de aceptación

1. Con el túnel abierto, `http://localhost:3099` muestra una fila por instalación, con staging, y la hora de la última toma.
2. Desde fuera del VPS, el puerto 3099 no responde.
3. Un `POST` sin el token, sin `Origin` o con `Host` ajeno responde 403 y no ejecuta nada.
4. El alta muestra primero la simulación; solo después de «Ejecutar» crea la instalación. Al terminar enseña el enlace del Propietario una vez, y la bitácora no lo contiene.
5. Mientras corre un trabajo, no se puede lanzar otro, aunque la consola se haya reiniciado entre tanto; y reiniciar la consola no corta el trabajo.
6. Una instalación sin `cli stats` muestra «—» en esas columnas y el resto de la fila completo.
7. La ficha se guarda, sobrevive a un reinicio del servicio y está en el hosting cifrada a la mañana siguiente.
8. Una prueba que vence en 7 días o menos, o un cobro vencido, aparece en Avisos.
9. `pnpm cli stats --json` no contiene datos personales de los clientes del salón.

## Fuera de alcance

- Baja de clientes, respaldo y ensayo a mano desde la consola.
- Cobrar, facturar, bloquear por falta de pago o avisar al cliente.
- Tickets de soporte y correo de contacto desde la app (pieza 3 de la plática del CRM).
- Acceso desde internet, usuarios de la consola, varios VPS.
- Que la app lea o reciba algo de la consola.

## Parche al spec (aprobado por el usuario el 2026-11-06; aplicado en r13)

1. **§1.3, decisión nueva:**
   > - **D-29 Consola del operador.** El operador ve y opera sus instalaciones desde una página que corre en el VPS como root y escucha solo en `127.0.0.1`; se abre por túnel ssh. Lanza el alta, la actualización, el enlace de acceso del Propietario y el cambio de dominio llamando a los scripts de `scripts/ops/`, y guarda la ficha comercial de cada cliente fuera de la app. De cada instalación lee solo conteos, fechas, salud y configuración no secreta: nunca datos de los clientes del salón. La app no depende de la consola ni la conoce. Motivo: agilizar las altas sin abrir a internet un panel con poder de root (diseño `2026-11-06-consola-operador-design.md`).
2. **§2.3:** «panel central de instalaciones» pasa a «panel central de instalaciones expuesto a internet o dentro de la aplicación (la consola del operador de D-29 corre solo en el VPS)».
3. **§10, viñeta nueva** después de «Observabilidad»:
   > - **Consola del operador (D-29):** `scripts/ops/consola.mjs` como servicio `citaagil-consola` en `127.0.0.1:3099`. Lee de cada instalación `/api/health`, `cli check --json`, `cli stats --json` (solo conteos), el `.env` por lista cerrada, el estado de `healthcheck.sh`, los respaldos y los ensayos. Ejecuta `alta-remote.sh`, `upgrade-remote.sh`, `enlace-propietario.sh` y `dominio-remote.sh` con revisión previa, de a uno, con bitácora en `/var/log/citaagil/consola/`. La ficha de clientes vive en `/etc/citaagil/consola/clientes.json` y se respalda cifrada con los demás respaldos.
4. **Historial:** fila r13 con este parche.
5. **`docs/decisions.md`:** fila D-29. (D-28 la agrega el plan de alta de clientes.)

## Relación con otras entregas

- **Requiere:** PR #24 en `main` (lista compartida `instalaciones`) y el plan de alta de clientes ejecutado (`alta-remote.sh`, `dominio-remote.sh`, `enlace-propietario.sh`).
- **`cli stats`** no depende del alta: puede hacerse en paralelo, porque vive en la app.
- **El CRM** de `app.citaagil.com` sigue fuera. Si algún día existe, puede leer los mismos conteos de `cli stats`; esta consola no le abre ninguna ruta.
