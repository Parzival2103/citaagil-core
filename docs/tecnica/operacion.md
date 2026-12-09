# Operación

Cómo se empaqueta, se instala, se actualiza y se vigila una instalación. Una instalación es una empresa: un directorio con su `docker-compose.yml`, su `.env` propio, una base PostgreSQL y un volumen de archivos. Contrato: [spec §10](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md#10-despliegue-configuración-migraciones-respaldos-y-recuperación) y [diseño de V9](../superpowers/specs/2026-11-03-v9-actualizaciones-controladas-design.md).

Revisado: 2026-11-03 contra `bb93648` (V9). CI por PR y publicación de la imagen de `main` sin esperar a la CI: 2026-11-19 contra `389188c`. Variable `WHATSAPP_GROUP_ID`: 2026-11-19 contra `3ce67ce` (rama `feat/avisos-sistema`). Grupo de avisos en la consola (modo «solo grupo» de `whatsapp-remote.sh`, `grupo-prueba-remote.sh` y `whatsapp group-test`; En construcción, sin ejecutar contra una instalación real): 2026-11-19 contra `8a17d81` (rama `feat/avisos-sistema`).

> Esta página no contiene valores reales: ni contraseñas, ni claves, ni direcciones de servidores. Las variables se nombran por su propósito. Los valores de una instalación nunca se escriben en el repositorio.

Las reglas del producto en lenguaje llano están en [Operación](../funciones/operacion.md); esta página describe cómo se cumplen.

## La imagen (`Dockerfile`)

Imagen única para `web`, `worker` y CLI, en tres etapas:

1. **`base`**: Node 24 (`bookworm-slim`), `openssl` (Prisma lo necesita), `tini` y pnpm activado con Corepack a la versión fijada.
2. **`build`**: instala dependencias con el lockfile congelado, copia el código y corre `prisma generate` y `next build` con variables de compilación ficticias, solo para que el build no falle; después deja solo dependencias de producción. `APP_VERSION` entra como argumento de build.
3. **`runner`**: usuario `node`, copia `.next`, `node_modules`, `prisma` y `src` (el worker y el CLI se ejecutan con `tsx` desde `src`), crea `/app/files` y arranca con `pnpm start` (puerto 3000).

**Señales y apagado.** La entrada de la imagen es `tini`, que corre `scripts/docker/entrypoint.sh`. Para `pnpm start` (web) y `pnpm worker` (el `command` del servicio `worker` en Compose), el script lee el comando de `package.json` y lo ejecuta con `exec`, sin pasar por pnpm: así Node queda como hijo directo de `tini` y recibe el SIGTERM de `docker stop`. La envoltura de pnpm (`node pnpm.mjs` → `pnpm-native` → `sh`) no reenvía la señal. Antes de este cambio, el worker esperaba el tope de `docker stop` y moría por SIGKILL, sin su apagado ordenado. Ahora el worker escribe `apagando worker`, deja que pg-boss termine los trabajos activos (hasta 30 s) y sale con 0. `web` sale con 143, el código que Next usa tras su propio cierre ordenado. Cualquier otro comando (`pnpm cli …`, `pnpm prisma …`, `sh -c …`) pasa sin cambios al `docker-entrypoint.sh` de la imagen de Node. `ci-smoke.sh` comprueba que `worker` y `web` se detienen en menos de 15 s y que el worker deja su log de apagado.

El `HEALTHCHECK` de la imagen pide `/api/health` y considera sano un 200 o un 503 (el servicio responde, aunque esté degradado). El contenedor `worker` no sirve HTTP, así que Compose le pone otro healthcheck: `src/jobs/healthcheck.mjs`, que mira el latido en la base. Diferencias con el spec (imagen `standalone` y `worker.js` compilado): [H-13 en los hallazgos](../superpowers/plans/2026-10-21-documentacion-hallazgos.md).

La imagen se construye en GitHub Actions y se publica en `ghcr.io/parzival2103/citaagil`. En el VPS solo se descarga; no se compila allí.

## Compose (`docker-compose.yml`)

Dos perfiles en el mismo archivo.

| Perfil | Servicios                                                                                                                             | Para qué                                                                                                                                                                                                                                                           |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `dev`  | `postgres` (PostgreSQL 16, publicado solo en `127.0.0.1` con un puerto propio, con una segunda base `citaagil_test` para las pruebas) | Desarrollo y CI: `pnpm db:up`, `pnpm db:down`.                                                                                                                                                                                                                     |
| `prod` | `db` (PostgreSQL 16, sin puertos publicados), `web`, `worker`                                                                         | Una instalación. `web` publica solo en `127.0.0.1` el puerto configurado, para el proxy inverso del host. `web` y `worker` comparten el volumen `files` y esperan a que la base esté sana. Los tres reinician solos (`unless-stopped`) y tienen topes de recursos. |

El nombre del proyecto Compose de cada instalación es el de su directorio (lo fija `install.sh`); así los volúmenes y contenedores de dos instalaciones no se mezclan, ni con la base de desarrollo. Cada instalación necesita su propio `WEB_PORT` en el `.env`.

**Topes por contenedor.** Para que una instalación no tumbe a las demás ni a otros sitios del VPS, el perfil `prod` limita memoria, CPU y procesos (spec §10, «Seguridad»). La base reinicia sola desde la 1.0.0, igual que `web` y `worker`.

| Servicio | Memoria (`mem_limit` = `memswap_limit`) | CPU | Procesos (`pids_limit`) | `NODE_OPTIONS`             |
| -------- | --------------------------------------- | --- | ----------------------- | -------------------------- |
| `db`     | 512 MB                                  | —   | 200                     | —                          |
| `web`    | 768 MB                                  | 1   | 256                     | `--max-old-space-size=512` |
| `worker` | 640 MB                                  | 1   | 128                     | `--max-old-space-size=448` |

- **Cómo se ajustan.** Cada tope debe quedar al menos 1.5 veces sobre el pico medido con `docker stats` (subir una foto de celular, emitir un contrato y un estado de cuenta, exportar un CSV de 12 meses). `--max-old-space-size` va a unos dos tercios del tope, para que V8 recolecte antes de que el kernel mate el proceso. Si un contenedor llega a su tope, el kernel lo mata (`OOMKilled` en `docker inspect`) y Compose lo levanta otra vez.
- **Instalaciones de antes de la 1.0.0.** `upgrade-remote.sh` no copia el compose: solo cambia la imagen. A una instalación anterior se le copia el `docker-compose.yml` nuevo a mano, en una ventana, y se recrea con `docker compose --profile prod up -d`. Hoy eso aplica solo a staging. Desde la 1.0.0, cada alta trae el compose con topes.
- **Comprobación.** `ci-smoke.sh` revisa con `docker inspect` que los tres servicios tengan tope de memoria, tope de procesos y `unless-stopped`.

## Proxy inverso y tamaño de los comprobantes

`web` solo escucha en `127.0.0.1`; delante va el proxy del host (por ejemplo nginx con CloudPanel). `POST /api/payment-proofs` recibe la foto del comprobante: la aplicación acepta hasta 25 MB de archivo más el cuerpo multipart (`PROOF_MAX_UPLOAD_BYTES` y `MULTIPART_OVERHEAD` en `src/modules/payments/domain/`), así que el proxy debe permitir cuerpos de **al menos 26 MB** en esa ruta. El valor por defecto de nginx (`client_max_body_size 1m`) corta la subida con un 413 en HTML que la aplicación no genera; la pantalla lo muestra como «No se guardó nada.» y las fotos de celular nunca se guardan. La imagen se compacta después de aceptarla.

**Tope de cuerpo del vhost.** El nginx de CloudPanel deja pasar 64 MB a cualquier ruta (`client_max_body_size 64M` global). El vhost de cada cliente lo baja a **2 MB** en el `server`: alcanza para las Server Actions (1 MB, por ejemplo el logo) y corta los cuerpos grandes sin sesión en `/api/auth/*`. Solo `/api/payment-proofs` sube a **26 MB**:

```nginx
client_max_body_size 2m;
location = /api/payment-proofs {
  client_max_body_size 26m;
  try_files $uri @reverse_proxy;
}
```

Lo pone el alta (`asegurar_limites` en `lib/alta.sh`) en el archivo del vhost y en la plantilla de CloudPanel, antes del primer `location /`. Luego comprueba las dos cosas: 26 MiB pasan a `/api/payment-proofs`, y 3 MiB a `/api/auth/sign-in/email` reciben 413. A un sitio que ya existía se le aplica una vez con el mismo `asegurar_limites <dominio>`, que deja respaldo en `/var/lib/citaagil/vhosts`. Un alias solo redirige y no lo lleva.

**IP real.** nginx pone `X-Real-IP` con `$remote_addr`, y el límite de intentos de Better Auth la lee de ahí (`advanced.ipAddress.ipAddressHeaders` en `src/lib/auth.ts`). Sin esa cabecera, Better Auth junta a todos en un mismo cubo por ruta y lo avisa en el registro de `web`.

**Cabeceras.** La aplicación manda `Strict-Transport-Security` (un año, sin `includeSubDomains`), una CSP base (`frame-ancestors 'self'`, `object-src 'none'`, `base-uri 'self'` y `form-action 'self'`, sin `script-src`), `Permissions-Policy` (cámara, micrófono y ubicación apagados) y `nosniff`. No manda `X-Powered-By` (`next.config.ts`). `X-Frame-Options` y `Referrer-Policy` las sigue poniendo el `global_settings` de CloudPanel.

Después de cada despliegue que toque el proxy o cambie de servidor, sube un comprobante real desde un abono por transferencia, pasando por el proxy (no por `127.0.0.1`), y comprueba que se guarda.

## Instalar en el teléfono

Cita Ágil se puede agregar a la pantalla de inicio. El manifiesto está en `src/app/manifest.ts`: abre en `/inicio`, a pantalla completa, con fondo `#E2E7EC` (el `muted` del tema claro, un paso más oscuro que el fondo de la página). El icono es el logo fijo de Cita Ágil (`public/pwa/logo.jpg`), no el logo de la empresa ni el color principal de la instalación. El navegador registra `public/sw.js`; ese worker no guarda páginas ni la sesión, solo permite la instalación. En el teléfono: Android, menú del navegador y «Instalar aplicación» o «Agregar a la pantalla principal»; iPhone, Compartir y «Agregar a inicio». Hace falta HTTPS, como en staging.

## Scripts de `scripts/ops/`

Los scripts de la tabla son bash, salvo `hosting/vigia.php` (PHP), `consola.mjs` (Node) y `.env.template` (plantilla). Los que corren en el VPS se copian con `subir-ops.sh`; los de la Mac se ejecutan desde el repositorio.

| Script                   | Dónde   | Uso                                                                                                                                                                                                                                                                                               | Qué hace                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `install.sh`             | VPS     | `[WEB_PORT=…] PLAN=… MAX_VENUES=… MAX_USERS=… install.sh <directorio> <imagen:versión> <url> [modo]`                                                                                                                                                                                              | Crea el directorio, copia el `docker-compose.yml`, genera un `.env` nuevo desde `.env.template` con contraseña de base y secreto de sesión aleatorios (permisos 600; si ya existe, no lo toca), escribe `backups/INSTALADA` si no existe (la hora de la alta, para la gracia de 26 h de los respaldos), levanta la base y espera a que su healthcheck la dé por sana (si no sana, sale con error), aplica las migraciones (`prisma migrate deploy`), levanta `web` y `worker` y espera a que `/api/health` responda. Exige `PLAN`, `MAX_VENUES` y `MAX_USERS`. El puerto: `WEB_PORT` del entorno manda sobre el `:puerto` de la URL; sin ninguno, 3000. Se niega si el proyecto Compose se llamaría como el de desarrollo. Un `.env` existente necesita las líneas `PLAN`, `MAX_VENUES` y `MAX_USERS` antes del siguiente despliegue. |
| `backup.sh`              | VPS     | `backup.sh <directorio>` · `backup.sh --ventana <destino> <directorio>` · `backup.sh --todos`                                                                                                                                                                                                     | Respaldo consistente: primero `pg_dump -Fc` verificado con `pg_restore --list`, después un `tar` de los archivos. Conserva 3 diarios locales, escribe `backups/ULTIMO_LOCAL` y, si existe `/etc/citaagil/rclone.conf`, sube cifrado al hosting y escribe `backups/ULTIMA_SUBIDA`. `--ventana` es el respaldo de la actualización: sin candado y solo `db.dump`. `--todos` recorre todas las instalaciones y staging, y sube la ficha de la consola a `cifrado:_consola/clientes.json`.                                                                                                                                                                                                                                                                                                                                                |
| `restore.sh`             | VPS     | `restore.sh <directorio de una instalación vacía> <origen> [marca] [--expect-migration X]`                                                                                                                                                                                                        | Solo sobre una instalación recién creada con `install.sh` y sin uso (no lo comprueba). Detiene `web` y `worker`, restaura la base en una base temporal y la renombra, restaura los archivos desde `files-<marca>.tgz` o desde `<origen>/archivos/`, aplica migraciones, levanta los servicios y corre `pnpm cli verify-restore`. Para ensayos, instalar con el modo `rehearsal`.                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `upgrade.sh`             | Mac     | `upgrade.sh --host <alias> [--dir <ruta>] [--forzar] <cliente> <versión>` · `upgrade.sh --host <alias> [--dir <ruta>] --seguir <cliente>`                                                                                                                                                         | Copia los scripts al VPS, lanza `upgrade-remote.sh` con `setsid nohup`, muestra la bitácora hasta `RESULTADO:` y devuelve el código de ese resultado. `--seguir` se reengancha a la última bitácora.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `upgrade-remote.sh`      | VPS     | Lo llama `upgrade.sh`; no se usa a mano                                                                                                                                                                                                                                                           | Hace la ventana de mantenimiento: candado, comprobaciones previas, mantenimiento, worker en pausa, respaldo `pre-*`, migraciones, cambio de imagen, prueba de humo, reapertura y, si falla antes de reabrir, vuelta atrás. Deja la última línea `RESULTADO:`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `alta-cliente.sh`        | Mac     | `alta-cliente.sh --host <alias> --version <X.Y.Z\|main-sha7> --plan <starter\|plus\|max> [--salones <n>] --propietario <correo> --nombre '<nombre>' [--alias <d>]... [--dry-run] [--forzar-ram] [--sin-subir] <cliente> <dominio>` · `alta-cliente.sh --host <alias> --enlace <cliente> <correo>` | Alta en un paso: sube los scripts (solo desde `main` sin cambios e igual a `origin/main`; si no, sale 2; nunca con `--dry-run` ni `--sin-subir`), corre `alta-remote.sh`, comprueba `/api/health` desde fuera, muestra `versiones.sh` e imprime el enlace de un solo uso del Propietario. `--enlace` pide otro enlace. Devuelve el código del script remoto (4 también si la comprobación desde fuera falla). Ver [Alta de un cliente](#alta-de-un-cliente).                                                                                                                                                                                                                                                                                                                                                                          |
| `alta-remote.sh`         | VPS     | Lo llama `alta-cliente.sh`; no se usa a mano                                                                                                                                                                                                                                                      | Revisiones previas (nombre, dominio, plan, puerto desde 3100, RAM, disco, DNS e imagen), `install.sh`, Propietario con contraseña aleatoria, proxy y certificado en CloudPanel, límite de 26 MB, alias con 301, `vigia.ini`, salud y aviso `ALTA`. Cada paso revisa si ya está hecho. Bitácora en `/var/log/citaagil/altas.log`; última línea `RESULTADO:`. Sale 0 lista · 2 uso · 3 sin cambios · 4 falló a medias.                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `enlace-propietario.sh`  | VPS     | `enlace-propietario.sh <cliente> <correo> [operador]`                                                                                                                                                                                                                                             | Imprime el enlace de `cli reset-access` (un solo uso, 30 min). Solo por la salida estándar: no va a bitácoras ni alertas. Sale 2 si no existe la instalación.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `dominio-cliente.sh`     | Mac     | `dominio-cliente.sh --host <alias> [--alias] [--sin-subir] <cliente> <dominio>`                                                                                                                                                                                                                   | Sube los scripts (solo desde `main` al día, salvo `--sin-subir`) y corre `dominio-remote.sh`; sin `--alias` comprueba `/api/health` del dominio nuevo desde fuera. Ver [Cambiar el dominio](#cambiar-el-dominio-de-un-cliente).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `dominio-remote.sh`      | VPS     | Lo llama `dominio-cliente.sh`; no se usa a mano                                                                                                                                                                                                                                                   | Cambia el canónico (recrea `web` y `worker`; vuelve al `.env` anterior si la app no responde) o agrega un alias con 301 editando el vhost en el archivo y en el sqlite de CloudPanel. Sale 0 listo · 2 uso · 3 sin cambios · 4 falló a medias · 5 volvió al `.env` anterior.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `baja-remote.sh`         | VPS     | `baja-remote.sh [--dry-run] [--operador <nombre>] --confirmar <cliente> <cliente>`                                                                                                                                                                                                                | Baja de una instalación, irreversible; la lanza la consola («Dar de baja»). Rechaza staging y `citaagil*`. Ver [Baja de un cliente](#baja-de-un-cliente).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `subir-ops.sh`           | Mac     | `subir-ops.sh --host <alias>`                                                                                                                                                                                                                                                                     | Copia `docker-compose.yml` y `scripts/ops/` (sin `hosting/` ni `tests/`) a `/opt/citaagil/ops/`, crea `/var/log/citaagil` y `/var/lib/citaagil/estado`, instala el bloque de cron de root (reemplaza solo su bloque) e instala y reinicia el servicio `citaagil-consola`. Si el VPS no tiene `node`, avisa y sale 1 después de copiar los scripts y el cron.                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `consola.mjs`            | VPS     | Servicio `citaagil-consola` (lo instala `subir-ops.sh`); se abre por túnel: `ssh -L 3099:localhost:3099 <alias>` y `http://localhost:3099`                                                                                                                                                        | Consola del operador en `127.0.0.1:3099`: estado de todas las instalaciones, ficha de clientes, y alta, actualización, enlace del Propietario, cambio de dominio y baja con revisión previa, de a uno. Node sin dependencias. Ver [Consola del operador](#consola-del-operador).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `versiones.sh`           | Mac     | `versiones.sh --host <alias>`                                                                                                                                                                                                                                                                     | Tabla de cada instalación de `/srv/citaagil/*` y staging: versión, última migración, si está en mantenimiento, fecha del último respaldo local y de la última subida, y estado. Omite `_ensayo-*`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `release.sh`             | Mac     | `release.sh X.Y.Z`                                                                                                                                                                                                                                                                                | Exige `main`, árbol limpio y al día; aplica la regla del número; crea la etiqueta anotada `vX.Y.Z` y la sube. No construye: GitHub Actions publica la imagen.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `deploy-staging.sh`      | Mac     | `deploy-staging.sh [--dry-run] [--yes] [--rollback] [ref]`                                                                                                                                                                                                                                        | Despliega staging por el mismo camino que un cliente: llama `upgrade.sh --forzar staging main-<sha7>`. `--rollback` vuelve a la imagen anterior sin revertir migraciones. Después comprueba `sharp` y la escritura en `proofs/`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `alerta.sh`              | VPS     | `alerta.sh "texto"`                                                                                                                                                                                                                                                                               | Única vía de alerta: manda WhatsApp por Green API con el prefijo `[Cita Ágil]`, o `[Cita Ágil · <instalación> · <dominio>]` con `ALERTA_QUIEN`; reintenta 3 veces y, si no sale, lo deja en `/var/log/citaagil/alertas.log`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `healthcheck.sh`         | VPS     | Cron cada 5 min; `--profundo` fuerza la revisión completa                                                                                                                                                                                                                                         | Vigila cada instalación desde dentro: salud y latido del worker, mantenimiento, disco, pendientes de avisos y documentos, y antigüedad de los respaldos (la revisión a fondo corre `check` con `cli_web`: node directo y de uno en uno por instalación, con el mismo candado que la consola). Avisa al pasar a falla, con la instalación en la cabecera, y recuerda cada 2 h; la recuperación no avisa: va en el latido al resumen del vigía.                                                                                                                                                                                                                                                                                                                                                                                         |
| `ensayo-restauracion.sh` | Mac     | `ensayo-restauracion.sh --host <alias> <cliente> [AAAAMMDD]`                                                                                                                                                                                                                                      | Sube los scripts y corre el ensayo en el servidor. Devuelve el código del ensayo.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `ensayo-remote.sh`       | VPS     | `ensayo-remote.sh <cliente\|staging> [AAAAMMDD]` · `ensayo-remote.sh --todos`                                                                                                                                                                                                                     | Baja del hosting el dump y el espejo de archivos, crea `/srv/citaagil/_ensayo-<carpeta>` con la misma imagen y modo `rehearsal`, restaura con `--expect-migration`, anota la duración en `/var/log/citaagil/ensayos.log`, avisa el resultado y borra la instalación temporal.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `importar.sh`            | Mac     | `scripts/import/importar.sh <instalación> <carpeta-csv> (--dry-run\|--apply) --operator <nombre> [--host <alias>]`                                                                                                                                                                                | Sube los CSV canónicos que haya (`clientes`, `eventos`, `lineas`, `abonos`, `gastos`) y el mapa, corre la simulación o la carga en el VPS y deja el reporte. Ver [Importar datos de un sistema anterior](#importar-datos-de-un-sistema-anterior).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `importar-remote.sh`     | VPS     | `importar-remote.sh <instalación> <corrida> <dry-run\|apply> <operador>` (lo llama `importar.sh`)                                                                                                                                                                                                 | Respalda (en `apply`), toma el candado, corre `pnpm cli import run` en un contenedor efímero y borra la carpeta de la corrida al salir.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `landing.sh`             | Mac     | `scripts/ops/landing.sh <instalación> <carpeta\|-> (--dry-run\|--apply\|--unpublish) --operator <nombre> [--host <alias>]`                                                                                                                                                                        | Sube la carpeta con `contenido.json` y las fotos, y simula (`--dry-run`), publica (`--apply`) o apaga (`--unpublish`, con `-` en lugar de carpeta) la página pública de la instalación en el VPS; borra la carpeta subida al terminar.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `landing-remote.sh`      | VPS     | `landing-remote.sh <instalación> <corrida\|-> <dry-run\|apply\|unpublish> <operador>` (lo llama `landing.sh`)                                                                                                                                                                                     | Corre en el VPS: toma el candado de la instalación, da la carpeta al usuario del contenedor, ejecuta `landing load` o `landing unpublish` en un contenedor `web` desechable y borra la carpeta de la corrida al terminar.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `whatsapp-remote.sh`     | VPS     | `whatsapp-remote.sh <cliente>` (secretos por la entrada estándar; lo lanza la consola). Modo «solo grupo»: la entrada es solo `WHATSAPP_GROUP_ID=<id>@g.us` (guardar) o `WHATSAPP_GROUP_ID=-` (quitar)                                                                                            | Da de alta el WhatsApp de una instalación en el VPS: escribe el proveedor y sus variables en el `.env`, recrea `web` y `worker` y espera la salud (45 × 2 s), con vuelta al `.env` anterior si no sana. En el modo «solo grupo» solo escribe o borra `WHATSAPP_GROUP_ID`: no toca el proveedor, la instancia ni el token. Valida el id con el formato de la app y rechaza guardar un grupo con Lebytek (quitarlo sí se permite). Candado `.ops.lock`. Salidas: 0 listo, 2 uso o datos inválidos, 3 sin cambios (no existe, otra operación en curso o no se pudo escribir el `.env`), 4 no sanó y volvió al `.env` anterior. Última línea `RESULTADO: …`. Ver [WhatsApp de una instalación](#whatsapp-de-una-instalación).                                                                                                             |
| `grupo-prueba-remote.sh` | VPS     | `grupo-prueba-remote.sh <cliente>` (sin entrada estándar; lo lanza la consola con «Enviar prueba»)                                                                                                                                                                                                | Corre `cli whatsapp group-test` en el `web` en marcha de la instalación y manda «Avisos de Cita Ágil conectados» al grupo de avisos. No toca el `.env` ni recrea contenedores. Toma el mismo candado `.ops.lock`; enmascara cualquier token del `.env` en la salida. Salidas: 0 aceptado por el proveedor, 1 rechazado o sin grupo configurado, 2 uso, 3 sin cambios (no existe, otra operación en curso u otro comando del CLI ocupaba la instalación). Última línea `RESULTADO: …`.                                                                                                                                                                                                                                                                                                                                                 |
| `ci-cambios-ops.sh`      | CI      | `ci-cambios-ops.sh <sha-base> [sha-cabeza]`                                                                                                                                                                                                                                                       | Imprime `ops=true` u `ops=false` según si los archivos cambiados tocan lo que prueba `ops-smoke`. Sin base válida contesta `ops=true`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `ci-cambios-app.sh`      | CI      | `ci-cambios-app.sh <sha-base> [sha-cabeza]`                                                                                                                                                                                                                                                       | Imprime `app=`, `db=` y `scripts=` (`true`/`false`) según si los archivos cambiados tocan lo que compila `build`, lo que prueban las pruebas de base de datos y los scripts (shellcheck y pruebas de ops). Sin base válida contesta todo `true`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `ci-smoke.sh`            | CI      | `ci-smoke.sh`                                                                                                                                                                                                                                                                                     | Prueba de humo de operación: construye la imagen, instala, crea un propietario, verifica `/api/health`, respalda, instala una segunda instalación, restaura y verifica. Al final comprueba que `worker` y `web` se detienen en segundos y que el worker deja su log de apagado.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `ci-upgrade.sh`          | CI      | `ci-upgrade.sh`                                                                                                                                                                                                                                                                                   | Prueba la ventana: actualización buena, falla antes de reabrir (vuelve sola) y falla después de reabrir (no restaura y avisa). Compila la app una sola vez (o reusa la imagen de `ci-smoke` con `CI_UPGRADE_BASE`); cada versión de prueba es una capa con su `APP_VERSION` y su migración.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `hosting/vigia.php`      | Hosting | `php vigia.php` (cron) · `php vigia.php --prueba`                                                                                                                                                                                                                                                 | Vigilante externo: consulta cada instalación desde fuera, vigila el certificado, el latido del VPS y los respaldos en su propio disco. Solo avisa de fallas; el resumen diario, con las fallas abiertas y las recuperaciones de 24 h del vigía y del VPS, es el único OK.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `.env.template`          | Repo    | —                                                                                                                                                                                                                                                                                                 | Plantilla del `.env` de una instalación (marcadores de posición, no valores).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

`pnpm test:ops` corre la prueba de la regla del número (`node --test scripts/ops/*.test.mjs`) y la suite de shell (`scripts/ops/tests/run.sh`). La suite necesita bash 4 o superior: en macOS se corre en el contenedor `bash:5` (la CI es Ubuntu). En CI (`.github/workflows/ci.yml`) corren además `quality` (versiones, lint, tipos, formato, pruebas unitarias), `db` (pruebas con PostgreSQL), `build` y `ops-smoke`. `ops-smoke` corre solo si el cambio toca lo que prueba: la imagen o su arranque (`Dockerfile`, `docker-compose.yml`, dependencias, `scripts/docker/`), `prisma/`, `scripts/ops/`, la CLI, la semilla, los documentos, `/api/health` o el propio `ci.yml`. Lo decide `scripts/ops/ci-cambios-ops.sh` (trabajo `changes`); ante la duda (sin commit base) corre. En un PR también se fuerza con la etiqueta `ops`. Un cambio solo de pantallas no lo corre, y la imagen `main-<sha>` sale ~12 min antes.

## Versiones y publicación

El número es `MAYOR.MENOR.PARCHE` y lo decide el contenido:

| Parte    | Cuándo                                                                                                       |
| -------- | ------------------------------------------------------------------------------------------------------------ |
| `PARCHE` | Arreglos que no traen migración.                                                                             |
| `MENOR`  | Funciones nuevas o **cualquier** migración.                                                                  |
| `MAYOR`  | La actualización pide un paso manual del operador; por ejemplo, una variable obligatoria nueva en el `.env`. |

La primera versión de un cliente es `1.0.0`.

Si una versión cambia `docker-compose.yml`, es **MAYOR**: `upgrade-remote.sh` no refresca ese archivo en las instalaciones —solo `subir-ops.sh` actualiza `/opt/citaagil/ops/`— y ningún script detecta el cambio. El operador copia `/opt/citaagil/ops/docker-compose.yml` sobre el de la instalación dentro de la ventana y conserva el anterior (por ejemplo `docker-compose.yml.bak-<versión>`) para poder volver.

`CHANGELOG.md` tiene una sección `## X.Y.Z — AAAA-MM-DD` por versión, con «Para el operador» (el paso manual, si es MAYOR), «Cambios» y «Migraciones». Se escribe antes de publicar.

### Publicar una versión

1. Agrega la sección de la versión al principio de `CHANGELOG.md` y haz el commit en `main`.
2. Desde la Mac, en `main`, con el árbol limpio y al día:

   ```bash
   scripts/ops/release.sh X.Y.Z
   ```

   El script se detiene si la etiqueta ya existe, si `X.Y.Z` no es mayor que la última etiqueta de versión (`vX.Y.Z`), si falta la sección en `CHANGELOG.md`, si un PARCHE trae una carpeta nueva en `prisma/migrations` o si `.env.template` ganó una variable sin valor por defecto y el número no es MAYOR.

3. La etiqueta `vX.Y.Z` dispara `.github/workflows/imagen.yml`, que construye con `APP_VERSION=X.Y.Z` y publica `ghcr.io/parzival2103/citaagil:X.Y.Z`. Si esa etiqueta ya está en el registro, el workflow falla: una versión no se reescribe. El paquete es privado.
4. En un push a `main` (por ejemplo, al mergear un PR), el mismo workflow publica `ghcr.io/parzival2103/citaagil:main-<sha7>` sin esperar a la CI. Es la imagen de staging. La CI (`.github/workflows/ci.yml`) corre en el PR, no se repite al mergear, y se puede lanzar a mano sobre cualquier rama (`workflow_dispatch`). En un PR, `changes` decide qué corre: lint, tipos, formato y pruebas unitarias siempre; `build` y las pruebas de base de datos solo si el cambio toca código, esquema, dependencias o scripts; shellcheck y las pruebas de ops solo si toca `scripts/`; y `ops-smoke` solo si toca lo de `ci-cambios-ops.sh` o el PR lleva la etiqueta `ops`. Un PR solo de documentos o de pruebas E2E corre lo mínimo.

Antes de dar por publicada una versión, `scripts/ops/versiones.sh --host <alias>` debe ver la instalación de staging en la imagen `main-<sha7>` del commit de la versión y los clientes en la que tenían.

### Staging

`deploy-staging.sh` ya no construye en el VPS: despliega `main-<sha7>` con la misma ventana que un cliente.

```bash
scripts/ops/deploy-staging.sh --dry-run
scripts/ops/deploy-staging.sh --yes
# o un commit concreto:
scripts/ops/deploy-staging.sh --yes <sha>
```

`--rollback` regresa a la imagen anterior del `.env.*.bak` más reciente **cuya imagen es distinta de la actual**; **no** revierte migraciones. El deploy termina comprobando que `sharp` funciona y que `/app/files/proofs` es escribible. Una imagen `main-*` no tiene orden de versión: la ventana la compara por la fecha de creación de las imágenes, así que `--forzar` aquí ya no hace falta (lo conserva este script; no se cambia).

## Actualizar una instalación

Cada cliente se actualiza por separado, cuando el operador decide, y queda fijo en su versión. Puede haber clientes en versiones distintas.

1. Mira el estado de la flota desde la Mac:

   ```bash
   scripts/ops/versiones.sh --host <alias>
   ```

2. Lanza la actualización:

   ```bash
   scripts/ops/upgrade.sh --host <alias> <cliente> <versión>
   ```

   Opciones: `--dir <ruta>` si la instalación no está en `/srv/citaagil/<cliente>` (lo usa staging con `/docker/staging-citaagil`); `--forzar` para saltar la comprobación de que la versión sea más nueva; solo para volver a propósito a una imagen más vieja (staging aún lo pasa con `main-<sha7>`).

3. `upgrade.sh` copia primero los scripts al VPS (`subir-ops.sh`) y después arranca `upgrade-remote.sh` con `setsid nohup`. La bitácora queda en `/srv/citaagil/<cliente>/upgrades/<UTC>-<versión>.log` y se muestra en vivo hasta la línea `RESULTADO:`. Si se corta la conexión, la actualización sigue en el servidor.

4. Para reengancharse a la última bitácora:

   ```bash
   scripts/ops/upgrade.sh --host <alias> --seguir <cliente>
   ```

   Si no hay bitácoras, lo dice y no espera.

El código de salida de `upgrade.sh` refleja el `RESULTADO`:

| `RESULTADO:`                                                                                                                  | Código | Qué significa                                                                                                                                                                                                                                                                                                        | Qué haces                                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------------- | -----: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `actualizado a X.Y.Z en N min`                                                                                                |      0 | La ventana terminó bien; se borró `MAINTENANCE` y se avisó `ACTUALIZADO`.                                                                                                                                                                                                                                            | Comprobar `versiones.sh`; no hay nada más.                                                                             |
| `sin cambios (…)`                                                                                                             |      3 | No se tocó nada. El paréntesis dice por qué: no existe el directorio, no responde, la versión no es mayor, poco disco, no se pudo descargar la imagen, no se pudo activar el mantenimiento o pausar el worker, falló el respaldo de la ventana, no se pudo guardar el `.env` anterior o hay otra operación en curso. | Corregir la causa y repetir. No hay alerta: la instalación sigue como estaba.                                          |
| `falló en <paso>, de vuelta en <versión anterior>`                                                                            |      4 | Falló antes de reabrir; la vuelta atrás automática dejó la versión y los datos anteriores, sin `MAINTENANCE`, y avisó `FALLA`.                                                                                                                                                                                       | Leer la bitácora. La instalación está abierta en la versión anterior; no hay que restaurar nada.                       |
| `falló después de reabrir; no se restauró` (o `no se pudo cerrar el mantenimiento`)                                           |      5 | La ventana terminó con la versión nueva, pero la comprobación posterior falló (o no se pudo quitar `MAINTENANCE`). No se restauró porque ya hubo escrituras. Si el mensaje es «no se pudo cerrar el mantenimiento», `MAINTENANCE` sigue puesto; si no, ya se quitó. Avisó `URGENTE`.                                 | Seguir la [conciliación](#conciliación-tras-una-falla-después-de-reabrir).                                             |
| `no se pudo quitar MAINTENANCE (…); sigue en mantenimiento` (o `falló en <paso> y no se pudo volver; sigue en mantenimiento`) |      6 | La ventana no se pudo cerrar (no se pudo quitar `MAINTENANCE`), o la vuelta atrás también falló. `MAINTENANCE` se queda puesto para que nadie escriba sobre algo a medias. Avisó `URGENTE`.                                                                                                                          | Atender de inmediato: la instalación no debe recibir escrituras hasta repararla. Revisar la bitácora y `versiones.sh`. |
| (ninguna línea `RESULTADO:`)                                                                                                  |      1 | No se pudo leer el resultado.                                                                                                                                                                                                                                                                                        | Revisar la bitácora y el estado de la instalación a mano.                                                              |

La ventana, en orden: comprueba `/api/health`, que haya disco para el doble de la base, que la imagen se pueda descargar y que la versión sea más nueva (salvo `--forzar`): entre `X.Y.Z` manda el orden de versiones; si alguna es `main-<sha7>` (o no es `X.Y.Z`) manda la fecha de creación de las dos imágenes, que debe ser estrictamente posterior a la actual, y si no se puede leer alguna fecha se detiene sin cambios; crea `MAINTENANCE`; para el worker (espera hasta 60 s; con la imagen actual tarda segundos, ver [Señales y apagado](#la-imagen-dockerfile)); respalda la base en `backups/pre-<UTC>-<versión>/` y la verifica; guarda `.env.<versión anterior>.bak`; corre `prisma migrate deploy` con la imagen nueva; fija `CITAAGIL_IMAGE` y `APP_VERSION`; levanta `web` y `worker`; prueba salud (versión nueva, migración esperada, base y latido de menos de 60 s), `GET /login` y `cli smoke`; borra `MAINTENANCE`; repite la comprobación. Si falla entre las migraciones y la reapertura, restaura el `pre-*`, regresa el `.env`, levanta la versión anterior y la prueba. Si falla después de reabrir, no restaura.

La ventana se ve en la aplicación: arriba aparece «Estamos actualizando Cita Ágil. Puedes consultar, pero no guardar cambios. Vuelve en unos minutos.». Las consultas siguen; guardar, iniciar sesión o subir un comprobante responde 503 con el aviso. El detalle para el usuario está en [Operación](../funciones/operacion.md#reglas).

### Conciliación tras una falla después de reabrir

Después de reabrir ya hubo escrituras, así que no hay vuelta atrás automática. `MAINTENANCE` normalmente ya no está; si el `RESULTADO` fue el código 6, o el 5 que dice «no se pudo cerrar el mantenimiento», sigue puesto y hay que resolverlo antes de nada. Lee la bitácora y decide entre estas dos salidas.

**Regresar la imagen sin bajar la base.** Solo vale si la migración nueva es compatible (la versión anterior funciona sobre el esquema nuevo).

- Si la versión que falló **no trajo migración**, la ventana normal sirve:

  ```bash
  scripts/ops/upgrade.sh --host <alias> --forzar <cliente> <versión anterior>
  ```

  Repite la ventana con la imagen anterior; como no cambió el esquema, la prueba de humo pasa. La ventana exige que `/api/health` responda antes de empezar: si está degradada, termina en `sin cambios` y el cambio de imagen se hace a mano (los comandos del punto siguiente).

- Si la versión que falló **sí trajo migración**, `upgrade.sh --forzar` no sirve para este regreso: su prueba de humo exige la migración de la imagen anterior y la base ya tiene la nueva, así que terminaría en `RESULTADO: falló…` y volvería a la versión nueva. Si la migración es compatible, cambia la imagen a mano:

  ```bash
  cd /srv/citaagil/<cliente>
  cp .env.<versión anterior>.bak .env
  docker compose --profile prod up -d web worker
  docker compose --profile prod exec -T web sh -c 'pnpm -s cli smoke'
  ```

  Si el `RESULTADO` fue el código 6 (o el 5 que dice «no se pudo cerrar el mantenimiento»), `MAINTENANCE` sigue puesto. Quítalo y comprueba que la salud ya no lo reporta:

  ```bash
  docker compose --profile prod exec -T web rm -f /app/files/MAINTENANCE
  curl -sS http://127.0.0.1:<puerto>/api/health   # "maintenance":false
  ```

  En esa misma respuesta, la versión debe ser la anterior. Los archivos no se tocan; solo crecen.

**Restaurar el `pre-*` perdiendo las escrituras desde la reapertura.** Solo si la migración no es compatible con la versión anterior. Avisa al cliente antes y después: se pierden las escrituras hechas desde que se reabrió. Los archivos no se tocan (los PDF y comprobantes son inmutables y solo se añaden), así que el dump antiguo sigue teniendo los suyos.

```bash
cd /srv/citaagil/<cliente>
set -a; . ./.env; set +a
source /opt/citaagil/ops/scripts/ops/lib/comun.sh
source /opt/citaagil/ops/scripts/ops/lib/db-restore.sh
dc stop web worker
restaurar_dump "backups/pre-<UTC>-<versión>/db.dump"
cp ".env.<versión anterior>.bak" .env
set -a; . ./.env; set +a
docker compose --profile prod up -d web worker
```

Si el `RESULTADO` fue el código 6 (o el 5 que dice «no se pudo cerrar el mantenimiento»), `MAINTENANCE` sigue puesto. Quítalo y comprueba que la salud ya no lo reporta:

```bash
docker compose --profile prod exec -T web rm -f /app/files/MAINTENANCE
curl -sS http://127.0.0.1:<puerto>/api/health   # "maintenance":false
```

Después corre `cli post-restore --backup-at <UTC del pre-* en ISO>` para que no salgan los avisos que se vencieron en el intervalo perdido, y revisa la lista que imprime. Termina con `versiones.sh` y una prueba de salud.

## Regla de migraciones

Una migración **solo agrega** (expand): columnas nuevas opcionales o con valor por defecto, tablas nuevas, índices nuevos, CHECK más amplios. La versión anterior tiene que seguir funcionando sobre el esquema nuevo, porque durante la ventana el `web` viejo sigue sirviendo consultas mientras corre `migrate deploy`.

Borrar o renombrar (contract) va en una versión **MENOR posterior**, cuando lo agregado ya salió en una versión anterior y esa versión ya lee y escribe la forma nueva. No se editan migraciones aplicadas y una migración ya publicada no se reescribe.

Ejemplo: renombrar `Event.notes` a `Event.observations` en dos versiones.

| Versión | Migración                                                                              | Código                                                                                                             |
| ------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `1.1.0` | Agrega `observations` (texto, nulo) y copia ahí el valor de `notes`. No borra `notes`. | Lee y escribe `observations`; `notes` se queda para que la `1.0.0` siga funcionando sobre el esquema nuevo.        |
| `1.2.0` | Borra `notes`, después de que `1.1.0` haya salido y se haya desplegado.                | Lee y escribe `observations`. La `1.1.0` sigue funcionando sobre el esquema nuevo, así que se puede volver a ella. |

En la `1.2.0`, si la actualización falla después de reabrir, no se puede volver a la `1.0.0` (escribiría `notes`, que ya no existe): toca restaurar el `pre-*` y asumir la pérdida de escrituras. Por eso el contrato se deja para una versión posterior y no se mezcla con el expand. La plantilla de PR pregunta esto en cada cambio.

## Preparar el VPS (una vez)

1. El VPS tiene Docker y el proxy del host (CloudPanel o equivalente). Instala `rclone` desde el paquete de la distribución y comprueba `docker --version` y `rclone version`.
2. Inicia sesión en el registro con un token de **solo lectura** (`read:packages`), como root, para que el cron y los despliegues puedan descargar:

   ```bash
   docker login ghcr.io -u <usuario> --password-stdin
   ```

3. Crea `/etc/citaagil/alertas.env` (root, permisos 600) con las variables de la alerta. Son del host, no de la aplicación:

   ```text
   GREEN_API_URL=https://api.green-api.com
   GREEN_API_INSTANCE=<instancia>
   GREEN_API_TOKEN=<token>
   ALERTA_CHAT_ID=<521…@c.us o …@g.us>
   VIGIA_URL=https://<hosting>/<ruta>/vigia.php
   VIGIA_TOKEN=<token largo y aleatorio>
   ```

4. Crea `/etc/citaagil/rclone.conf` (root, 600) con `rclone --config /etc/citaagil/rclone.conf config`:
   - un remoto `hosting`, por SFTP o FTP, con la cuenta y la carpeta de respaldos del hosting. Con FTP, usa `explicit_tls = true` para no mandar la contraseña en claro. Si el certificado del hosting no vale para `ftp.<dominio>` (rclone dice `certificate is valid for …`), pon en `host` el nombre que sí aparece en el certificado: es el mismo servidor;
   - un remoto `cifrado`, de tipo `crypt`, que envuelve `hosting:<carpeta>`, con `filename_encryption = off` y `directory_name_encryption = false`. Los scripts lo buscan con ese nombre exacto. En el hosting los archivos quedan con la extensión `.bin`.

   > ⚠ **Guarda la contraseña de `cifrado` en el gestor de contraseñas del operador.** Sin ella, los respaldos del hosting no se pueden abrir. No está en el repositorio y el VPS puede perderse.

   Sin este archivo, `backup.sh` hace el respaldo local pero no sube nada y no escribe `ULTIMA_SUBIDA`; el healthcheck avisa cuando pasan 26 h.

5. Desde la Mac, copia los scripts y el cron:

   ```bash
   scripts/ops/subir-ops.sh --host <alias>
   ```

   Deja `/opt/citaagil/ops/` con `docker-compose.yml` y `scripts/ops/`, crea `/var/log/citaagil` y `/var/lib/citaagil/estado`, e instala el bloque de cron de root (ver [Cron del VPS y del hosting](#cron-del-vps-y-del-hosting)). Vuelve a correrlo después de cambiar cualquier script de `scripts/ops/`; `upgrade.sh` y `ensayo-restauracion.sh` lo hacen solos.

## Preparar el hosting

El hosting es del operador y no necesita root: solo una carpeta web, PHP y una cuenta SFTP o FTP.

1. Sube `scripts/ops/hosting/vigia.php` y una copia de `scripts/ops/hosting/vigia.ini.example` como `vigia.ini`, en una carpeta servida por web (por ejemplo `https://<dominio>/vigia/`). Los nombres de `[instalaciones]` deben ser los de la carpeta de cada instalación (`staging-citaagil` para staging): con ellos busca sus respaldos en el hosting.
2. Rellena `vigia.ini`:
   - `[vigia]`: `token_latido` (el mismo `VIGIA_TOKEN` del VPS), `resumen_hora` y `zona`;
   - `[green_api]`: los mismos datos que `/etc/citaagil/alertas.env`;
   - `[respaldos]`: la ruta del hosting donde caen los respaldos;
   - `[instalaciones]`: una línea por cliente, `nombre = https://<dominio>`.
3. Protege la carpeta: `vigia.ini` no debe servirse nunca (permisos 600 y una regla del servidor web que lo niegue), y `vigia.php` solo debe responder a `?latido=<token>`. Sin ese token, el propio script devuelve 404. En Apache, un `.htaccess` en esa carpeta:

   ```apache
   Options -Indexes
   Require all denied
   <Files "vigia.php">
     Require all granted
   </Files>
   ```

   Comprueba desde fuera: la carpeta, `vigia.ini` y `vigia-estado.json` responden 403; `vigia.php` sin token, 404.

4. Programa el cron cada 5 minutos:

   ```cron
   */5 * * * * php /ruta/vigia.php
   ```

   Si el hosting usa un panel, la misma línea en su programador de tareas.

5. Crea la cuenta SFTP o FTP de los respaldos. Su carpeta debe ser la misma que `[respaldos] ruta` y la que use el remoto `hosting` del VPS; el vigilante mira ahí los dumps de cada cliente. La cuenta solo necesita escritura en esa carpeta. Lo mejor es una carpeta fuera de la parte pública. Si la cuenta abre dentro de la carpeta web del dominio, pon en la carpeta de respaldos un `.htaccess` con `Require all denied` y `Options -Indexes`, y comprueba que un archivo de ahí responda 403. Van cifrados, pero no deben poder descargarse.
6. Prueba sin mandar nada:

   ```bash
   php /ruta/vigia.php --prueba
   ```

   Imprime las alertas que mandaría. El resumen diario sale a la hora de `resumen_hora` en la zona de `zona`; si no llega, el canal de alertas tiene un problema.

## Alta de un cliente

Un solo comando desde la Mac hace el alta completa (diseño V9 §6, D-28). Si algo falla a medias, se vuelve a correr **el mismo comando**: cada paso revisa si ya está hecho y sigue donde quedó. No deshace nada.

**Qué preparar:**

- **Nombre de la carpeta** (`<cliente>`): minúsculas, números y guiones, de 2 a 24 caracteres. No puede empezar con `citaagil` ni con `staging`. Es también su nombre en `vigia.ini` y en el hosting.
- **Dominio canónico**, sin `https://` ni barra.
  - Un subdominio de `citaagil.com` (`salonpedro.citaagil.com`) ya resuelve al VPS por el comodín.
  - Un dominio propio (`salonpedro.com`) necesita un registro **A a 2.24.197.198** y **ningún AAAA** que no sea `2a02:4780:75:43b2::1`. Si también quieres `www.salonpedro.com`, necesita su propio A.
  - Los reservados (`citaagil.com`, `www.`, `app.`, `portal.`, `api.`, `staging.` y `demo.citaagil.com`) se rechazan.
- **Versión** publicada en `ghcr.io` (`X.Y.Z`, o `main-<sha7>` mientras no haya `1.0.0`).
- **Plan:** `starter` (1 salón, 3 usuarios), `plus` (3 y 8) o `max` (5 salones o más con `--salones <n>`; usuarios `20 + (n − 5) × 6`).
- **Correo y nombre del Propietario.**

**Primero, la simulación.** `--dry-run` no cambia nada: dice el puerto, la URL, el plan y la RAM, o por qué se detendría. Tampoco sube los scripts al VPS ni toca su cron: corre con los que ya están en el servidor.

**Qué scripts llegan al servidor.** Sin `--dry-run`, `alta-cliente.sh` (y `dominio-cliente.sh`) suben primero los scripts de tu carpeta con `subir-ops.sh`, que también reescribe el cron. Para que al VPS solo llegue código revisado, antes comprueban que la carpeta esté en `main`, sin cambios sin commitear (tampoco archivos nuevos) e igual a `origin/main` después de `git fetch`. Si no, salen 2 con el motivo y no tocan el servidor. `--sin-subir` se salta la subida a propósito y usa los scripts que el VPS ya tiene.

```bash
scripts/ops/alta-cliente.sh --host lebytek-vps --version 1.0.0 --plan starter \
  --propietario pedro@ejemplo.com --nombre 'Pedro Pérez' --dry-run salonpedro salonpedro.citaagil.com
```

**Después, el alta real**, con el mismo comando sin `--dry-run`. Con dominio propio y su `www` como alias:

```bash
scripts/ops/alta-cliente.sh --host lebytek-vps --version 1.0.0 --plan max --salones 6 \
  --propietario pedro@ejemplo.com --nombre 'Pedro Pérez' --alias www.salonpedro.com salonpedro salonpedro.com
```

Qué hace, en orden (`alta-cliente.sh` sube los scripts con `subir-ops.sh`, salvo con `--dry-run` o `--sin-subir`, y llama a `alta-remote.sh` en el VPS):

1. **Revisiones previas, sin cambiar nada.** Nombre, dominios, plan y correo. Que la URL no sea ya de otra instalación y que los dominios no sean sitios de CloudPanel de otro. **Puerto:** el primero desde 3100 en el que nadie escuche, que no sea el `WEB_PORT` de ninguna instalación (aunque esté apagada) y que no use un proxy de CloudPanel. **RAM:** se detiene si, al sumar 410 MB, quedan menos de 1024 MB de `MemAvailable` (`--forzar-ram` sigue con un aviso en la bitácora); avisa si el swap pasa del 50 %. Disco con al menos 15 % libre. **DNS:** el A de cada dominio en 1.1.1.1 y 8.8.8.8 es solo el VPS y el AAAA está vacío o es el VPS; así nunca se gasta un intento de Let's Encrypt en un dominio que no apunta. La imagen se descarga.
2. **Instalación** con `install.sh`, con el puerto elegido y `APP_URL` = `BETTER_AUTH_URL` = `https://<dominio>`. Escribe `dominios.txt` en la carpeta (`canonico <d>` y `alias <d>`).
3. **Propietario**, con una contraseña aleatoria que no se muestra ni se guarda. Si ya hay uno, no lo toca.
4. **Proxy y certificado** del dominio en CloudPanel (`site:add:reverse-proxy` a `http://127.0.0.1:<puerto>` y `lets-encrypt:install:certificate`). El usuario de sitio es `ca-<cliente>`, con una contraseña aleatoria que nadie usa.
5. **Tope de cuerpo:** pone en el vhost 2 MB, y 26 MB solo en `/api/payment-proofs`. Manda 26 MiB a `/api/payment-proofs` por nginx y se detiene si recibe 413; manda 3 MiB a `/api/auth/sign-in/email` y se detiene si **no** recibe 413 (ver [Proxy inverso](#proxy-inverso-y-tamaño-de-los-comprobantes)).
6. **Alias:** cada `--alias` es un sitio con su propio certificado cuyo `location /` responde `301 https://<canónico>$request_uri` (ver [Cambiar el dominio](#cambiar-el-dominio-de-un-cliente)).
7. **Vigía externo:** agrega `<cliente> = https://<dominio>` a `[instalaciones]` de `vigia.ini` en el hosting. Antes deja `vigia.ini.bak-<UTC>` junto al original (conserva 3).
8. **Salud** por el dominio. Avisa `ALTA <cliente>` por WhatsApp una sola vez (`.alta-avisada` en la carpeta).

Al final, desde la Mac, comprueba `https://<dominio>/api/health` de verdad (DNS público y certificado), muestra `versiones.sh` e imprime el **enlace de un solo uso** (30 min) para que el Propietario elija su contraseña. Mándaselo por un canal privado. Si vence, pide otro:

```bash
scripts/ops/alta-cliente.sh --host lebytek-vps --enlace salonpedro pedro@ejemplo.com
```

El enlace solo sale por la pantalla: no va a `altas.log` ni a las alertas.

**Salida y qué hacer:**

| Código | Significa                                                                                       | Qué hacer                                                                      |
| ------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 0      | Lista (o simulación correcta)                                                                   | Mandar el enlace al Propietario                                                |
| 2      | Uso: falta o sobra un argumento, o la carpeta local no está en `main` al día (no se subió nada) | Revisar el comando; o `git checkout main && git pull`, o `--sin-subir`         |
| 3      | Se detuvo antes de cambiar nada; el motivo está en `RESULTADO`                                  | Corregir el DNS, el plan, la RAM o el nombre y volver a correr                 |
| 4      | Falló a medias (o `/api/health` no responde desde la Mac)                                       | Llega `FALLA alta <cliente>`. Ver el motivo y volver a correr el mismo comando |

La bitácora de cada alta queda en `/var/log/citaagil/altas.log`. Si la carpeta ya existe con otra URL, el alta se detiene: para cambiarla se usa `dominio-cliente.sh`.

### A mano, si el script no sirve

1. `PLAN=… MAX_VENUES=… MAX_USERS=… WEB_PORT=<puerto libre ≥ 3100> /opt/citaagil/ops/scripts/ops/install.sh /srv/citaagil/<cliente> ghcr.io/parzival2103/citaagil:<X.Y.Z> https://<dominio>`.
2. Propietario con una contraseña aleatoria que nadie conoce, pasada por el entorno y no en la línea de comandos:

   ```bash
   cd /srv/citaagil/<cliente>
   CITAAGIL_PW="$(openssl rand -base64 32)" docker compose --profile prod run --rm --no-deps -T \
     -e CITAAGIL_PW -e OPERATOR=<tu-nombre> web \
     sh -c 'pnpm -s cli create-owner --email "$1" --name "$2" --password "$CITAAGIL_PW"' _ <correo> '<nombre>'
   ```

   Después, el enlace para que elija la suya: `docker compose --profile prod exec -T web sh -c 'pnpm -s cli reset-access --email <correo> --operator <tu-nombre>'` (ver [Recuperar el acceso](#recuperar-el-acceso)).

3. Proxy y certificado: `clpctl site:add:reverse-proxy --domainName=<dominio> --reverseProxyUrl='http://127.0.0.1:<puerto>' --siteUser=<usuario> --siteUserPassword='<aleatoria>'` y `clpctl lets-encrypt:install:certificate --domainName=<dominio>`.
4. Revisar que el proxy permita 26 MB en `/api/payment-proofs`.
5. Agregar la URL a `[instalaciones]` de `vigia.ini` (`rclone cat` → editar → `rclone copyto`).
6. Comprobar `https://<dominio>/api/health` y `scripts/ops/versiones.sh --host <alias>`.

## Cambiar el dominio de un cliente

```bash
scripts/ops/dominio-cliente.sh --host lebytek-vps salonpedro salonpedro.com          # nuevo canónico
scripts/ops/dominio-cliente.sh --host lebytek-vps --alias salonpedro www.salonpedro.com  # alias
```

Cada instalación tiene **un dominio canónico** (`APP_URL` = `BETTER_AUTH_URL`); los demás son **alias** que responden 301 al canónico con la misma ruta. La app nunca se sirve en dos dominios. El DNS del dominio nuevo se comprueba igual que en el alta, antes de pedir el certificado. Como el alta, sube antes los scripts solo desde `main` sin cambios e igual a `origin/main` (si no, sale 2); `--sin-subir` usa los del servidor.

**Cambiar el canónico** (sin `--alias`):

- Crea el proxy y el certificado del dominio nuevo y comprueba los 26 MB.
- Respalda el `.env` (`.env.dominio-<UTC>.bak`, conserva 3), pone las dos URL nuevas y recrea `web` y `worker`: **unos segundos sin servicio**.
- Si la app no responde en el dominio nuevo en unos 90 s, vuelve al `.env` y al `dominios.txt` anteriores, recrea otra vez, avisa `FALLA` y sale 5.
- Si responde, el dominio anterior y todos sus alias pasan a redirigir al nuevo, `vigia.ini` queda con la URL nueva y avisa `DOMINIO <cliente>`.
- Efectos para la gente: **todos vuelven a iniciar sesión una vez** (la sesión es del dominio). Quien instaló la app en el teléfono la reinstala desde el dominio nuevo. Los enlaces viejos siguen sirviendo por el 301.

**Agregar un alias** (`--alias`): crea el sitio y su certificado y lo vuelve redirección al canónico. No toca el `.env` ni recrea nada.

No se puede promover a canónico un dominio que hoy es alias, porque su vhost ya redirige: el script se detiene (sale 3). Para hacerlo, primero se le devuelve el proxy a mano (`location / { try_files $uri @reverse_proxy; }`) y se quita de `dominios.txt`.

**Cómo se vuelve alias un sitio.** CloudPanel no tiene comando para editar un vhost. El script edita el **archivo** `/etc/nginx/sites-enabled/<alias>.conf` **y** la plantilla `vhost_template` del sitio en el sqlite de CloudPanel (`/home/clp/htdocs/app/data/db.sq3`, como el usuario `clp`), con la misma transformación: el bloque `location /` pasa a `return 301 https://<canónico>$request_uri;`, y `/.well-known` se sigue sirviendo para que el certificado se renueve. Antes respalda los dos en `/var/lib/citaagil/vhosts/`, corre `nginx -t` (si falla, deja el archivo como estaba) y, después de recargar, comprueba el 301.

> **No edites a mano en la pantalla de CloudPanel el vhost de un alias sin conservar el `return 301`.** Si se pierde, el alias vuelve a servir la app en un segundo dominio. Para repararlo, vuelve a correr `dominio-cliente.sh --alias <cliente> <alias>`.

Salida: 0 listo · 2 uso · 3 sin cambios · 4 falló a medias (volver a correr) · 5 el cambio de URL falló y volvió al `.env` anterior. Bitácora en `/var/log/citaagil/altas.log`.

## Consola del operador

Una página en el VPS para ver todas las instalaciones y lanzar el alta, la actualización, el enlace del Propietario, el cambio de dominio, la baja, la **página pública** (simular/publicar), el **WhatsApp** de una instalación y su **grupo de avisos** sin escribir comandos (D-29; diseño `docs/superpowers/specs/2026-11-06-consola-operador-design.md` y parche 3 `2026-11-12-consola-landing-design.md`). Guarda también la ficha comercial de cada cliente. No reimplementa nada: lee lo que ya existe y corre los scripts de `scripts/ops/` con argumentos validados.

**Cómo abrirla.** Corre como servicio `citaagil-consola` (root), solo en `127.0.0.1:3099`; no tiene dirección pública, sitio en CloudPanel ni usuario propio. La protege la llave ssh:

```bash
ssh -L 3099:localhost:3099 lebytek-vps
```

y luego `http://localhost:3099` en el navegador. La página usa CSS propio (tokens de la app) y no tiene JavaScript; se recarga con «Actualizar ahora».

**Qué muestra.** Arriba, los avisos: prueba que vence en 7 días o menos o ya venció, cobro vencido, instalación caída o degradada, falla abierta, respaldo atrasado, pendientes de `cli check` y último ensayo fallido. Después, una fila por instalación (la lista de `instalaciones` de `lib/comun.sh`, con staging):

| Columnas                                                                                                | De dónde salen                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Cliente, URL, puerto, plan y topes                                                                      | El `.env`, solo `APP_URL`, `WEB_PORT`, `APP_VERSION`, `APP_MODE`, `PLAN`, `MAX_VENUES` y `MAX_USERS`. Ningún secreto.                                                                                                                                                          |
| Estado, versión, mantenimiento, migración, latido del worker                                            | `GET http://127.0.0.1:<WEB_PORT>/api/health`                                                                                                                                                                                                                                   |
| Usuarios y salones contra el tope, alta, último inicio de sesión, eventos, citas, mensajes y documentos | `pnpm cli stats --json` dentro del contenedor `web`: solo conteos y fechas. Una versión sin `stats` muestra «—».                                                                                                                                                               |
| Avisos fallidos, mensajes inciertos, documentos rotos                                                   | `pnpm cli check --json`                                                                                                                                                                                                                                                        |
| Proveedor, instancia, estado y grupo de avisos de WhatsApp (solo en la ficha)                           | `WHATSAPP_PROVIDER`, `LEBYTEK_INSTANCE_ID`, `GREENAPI_ID_INSTANCE`, `GREENAPI_API_URL` y `WHATSAPP_GROUP_ID` del `.env` (lista cerrada; nunca un `*_TOKEN`) y `cli_web whatsapp status --json` (el grupo sale del campo `group` del CLI y, si el CLI no respondió, del `.env`) |
| Fallas abiertas                                                                                         | `/var/lib/citaagil/estado/<instalación>.*` que dicen `falla` (`healthcheck.sh`)                                                                                                                                                                                                |
| Respaldo local y última subida                                                                          | Fecha de `backups/ULTIMO_LOCAL` y `backups/ULTIMA_SUBIDA`; atrasado con más de 26 h                                                                                                                                                                                            |
| Último ensayo                                                                                           | Última línea de la instalación en `/var/log/citaagil/ensayos.log`                                                                                                                                                                                                              |
| RAM                                                                                                     | `docker stats --no-stream` de los contenedores del proyecto                                                                                                                                                                                                                    |

Las métricas se toman en segundo plano cada 5 minutos (`CONSOLA_CADA_MS`), de dos instalaciones a la vez; la página dice la hora de la última toma y nunca espera. Si una fuente falla, su celda dice «sin dato» y el motivo.

**El CLI corre de uno en uno.** `check`, `stats`, `landing status`, `whatsapp status` y `templates status` se piden al contenedor `web` uno tras otro, con node directo (`cli_web` en `lib/comun.sh`, sin `pnpm`), y con un candado por instalación (`$CITAAGIL_ESTADO/.cli-<instalación>.lock`) que comparte el healthcheck en su revisión a fondo. Motivo: tres CLI a la vez (~220 MB cada uno) pasaban el tope de 768 MB de `web` y el OOM-killer lo reiniciaba (502). Sin turno en 25 s, la celda dice «sin dato (código 75)».

**Acciones.** Cada formulario lleva primero a una pantalla de revisión con el comando exacto; solo el botón «Ejecutar» de esa pantalla lo corre, y antes vuelve a validar todo.

| Acción                          | Corre                                                                                                                                                                                          | En la revisión                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alta de cliente                 | `alta-remote.sh --operador consola [--alias <d>]… <cliente> <dominio> <imagen:versión> <plan> <salones\|-> <correo> <nombre>` y, si sale 0, `enlace-propietario.sh <cliente> <correo> consola` | Corre antes el mismo comando con `--dry-run` y muestra su salida (puerto, URL o por qué se detendría). Si la simulación no sale 0, no ofrece «Ejecutar». La ficha nace con contacto del Propietario, plan del select, precio fijo (700/1400/2100), prueba hasta = hoy + 31 días y día de cobro = día de esa fecha (tope 28).                                                                                                                                                     |
| Actualizar versión              | `upgrade-remote.sh <dir> ghcr.io/parzival2103/citaagil:<versión> <versión>` (lo mismo que `upgrade.sh`, sin `--forzar`)                                                                        | Versión actual → nueva y el comando.                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Enlace del Propietario          | `enlace-propietario.sh <cliente> <correo> consola`                                                                                                                                             | El comando.                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Cambiar dominio o agregar alias | `dominio-remote.sh [--alias] --operador consola <cliente> <dominio>`                                                                                                                           | El comando. Staging no lo ofrece.                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Dar de baja                     | `baja-remote.sh --operador consola --confirmar <cliente> <cliente>`                                                                                                                            | Corre antes el mismo comando con `--dry-run` y muestra su salida. Pide escribir el nombre del cliente («Escribe «<cliente>» para confirmar»); si no coincide exacto, 400 y no corre nada. Staging no lo ofrece. Al terminar en 0, la ficha recibe `bajaEl` (fecha en America/Monterrey) y deja de dar avisos de prueba y cobro; un alta nueva del mismo cliente le quita `bajaEl`.                                                                                               |
| Simular página pública          | `landing-work-remote.sh <cliente> dry-run consola` (copia `/root/landing-work/<cliente>/` → corrida → `landing-remote.sh`)                                                                     | Directo: lanza el trabajo dry-run sin pantalla de revisión.                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Publicar página pública         | `landing-work-remote.sh <cliente> apply consola`                                                                                                                                               | Dry-run síncrono en revisión; códigos 0 y 3 permiten «Ejecutar». No hay Apagar en la UI (sigue por CLI). En la ficha: descargar plantilla, subir `contenido.json` y fotos a la carpeta de trabajo.                                                                                                                                                                                                                                                                               |
| Configurar WhatsApp             | `whatsapp-remote.sh <cliente>` con el proveedor, la instancia y el token por la entrada estándar                                                                                               | Cliente, proveedor, URL, instancia y el token enmascarado (`••••` y sus últimos 4). El formulario está en la ficha de cada instalación, staging incluido. Sin «Reintentar con los mismos datos»: el token no se guarda. Ver [WhatsApp de una instalación](#whatsapp-de-una-instalación).                                                                                                                                                                                         |
| Grupo de avisos                 | `whatsapp-remote.sh <cliente>` en modo «solo grupo», con `WHATSAPP_GROUP_ID=<id>` (guardar) o `WHATSAPP_GROUP_ID=-` («Quitar grupo») por la entrada estándar                                   | Cliente y el id del grupo (o «Se quita el grupo de avisos»); avisa que web y worker se recrean y que, si la app no sana, vuelve al `.env` anterior. El id no es un secreto: la revisión sí admite «Reintentar con los mismos datos». Un id sin el formato `<dígitos>@g.us` se rechaza en la revisión; con Lebytek el rechazo llega del script (salida 2) al ejecutar. Formulario en la ficha, staging incluido. Ver [WhatsApp de una instalación](#whatsapp-de-una-instalación). |
| Enviar prueba al grupo          | `grupo-prueba-remote.sh <cliente>`                                                                                                                                                             | Directo, sin pantalla de revisión (como «Traer la plantilla actual»): lanza el trabajo, que manda «Avisos de Cita Ágil conectados» al grupo. No recrea nada. Se puede repetir (si el trabajo sale distinto de 0, su página ofrece «Reintentar»).                                                                                                                                                                                                                                 |
| Traer la plantilla actual       | `plantillas-remote.sh <cliente> <tipo> export consola`                                                                                                                                         | Directo: lanza el trabajo y deja `plantilla.txt` y `datos.json` en la carpeta de trabajo.                                                                                                                                                                                                                                                                                                                                                                                        |
| Vista previa de la plantilla    | `plantillas-remote.sh <cliente> <tipo> preview consola`                                                                                                                                        | Directo: deja `prueba.pdf` en la carpeta de trabajo, con la foto de muestra.                                                                                                                                                                                                                                                                                                                                                                                                     |
| Publicar plantilla              | `plantillas-remote.sh <cliente> <tipo> apply consola`                                                                                                                                          | Dry-run síncrono en la revisión (`dry-run`): si pasa, ofrece «Ejecutar»; si no, muestra los errores con su línea y no ofrece nada.                                                                                                                                                                                                                                                                                                                                               |

Las reglas de nombre, dominio, versión (`X.Y.Z` o `main-<sha7>`), plan y correo son las de `lib/alta.sh`; el directorio de una instalación sale de la lista, nunca del formulario. Los scripts vuelven a validar todo.

- **Un trabajo a la vez.** Mientras corre uno, la página lo enlaza y cualquier otro recibe «Hay un trabajo en curso». El trabajo queda en `/var/lib/citaagil/consola/trabajo.json`.
- **Reiniciar la consola no corta un trabajo.** Alta, actualización y dominio corren en su propio grupo de procesos, con la salida directo a su bitácora, y el servicio usa `KillMode=process`. Al volver, la consola retoma el trabajo por su pid y, si era un alta, genera el enlace al terminar.
- **El enlace del Propietario se ve una sola vez.** Al terminar el trabajo, su página ofrece «Mostrar el enlace»: un POST con el token, porque abrir la página (GET) no lo pinta ni lo gasta. No va a la bitácora ni a disco: la bitácora dice `enlace generado (no se guarda)`. Si ya se mostró o la consola se reinició, se pide otro con «Enlace de acceso del Propietario».
- **Tope de 30 minutos.** Si un trabajo lo pasa, la consola avisa una vez por `alerta.sh` (`FALLA consola: …`) y lo marca «sin terminar a tiempo», sin matarlo.
- `OPERATOR=consola` en el entorno de cada trabajo, para la auditoría de la app.
- **Reintentar.** Al lanzar un trabajo, la consola guarda `<id>.datos.json` (600) junto a su bitácora, con la acción y sus campos; nunca el token ni el enlace. Si un trabajo de alta, actualización, dominio o baja termina con código distinto de 0, su página ofrece «Reintentar con los mismos datos»: vuelve a la pantalla de revisión con lo mismo. El alta y la baja vuelven a correr su simulación, y la baja vuelve a pedir el nombre del cliente.
- **Corregir los datos.** Si la simulación del alta no pasa, la revisión ofrece «Corregir los datos»: vuelve al formulario con los campos llenos.
- **Generar otro enlace.** Un alta que terminó en 0 pero sin enlace a la mano (ya se mostró o la consola se reinició) ofrece «Generar otro enlace del Propietario».
- El respaldo y el ensayo no están en la consola.

**Bitácoras.** Cada trabajo deja `/var/log/citaagil/consola/<AAAAMMDDTHHMMSSZ>-<acción>-<cliente>.log` (600): el comando, la salida, `SALIDA <n>` y, al final, el significado del código según el script (por ejemplo, `4` de `alta-remote.sh` es «falló a medias, volver a correr»; y `1` de `grupo-prueba-remote.sh` es «rechazado o sin grupo»). La página lista los 20 más recientes. `alta-remote.sh` y `dominio-remote.sh` siguen escribiendo además en `/var/log/citaagil/altas.log`. Una actualización lanzada desde la consola deja su bitácora aquí, no en `<instalación>/upgrades/`, así que `upgrade.sh --seguir` no la ve.

**La ficha de clientes.** `/etc/citaagil/consola/clientes.json` (root, 600; carpeta 700): contacto, trato (plan y precio acordados, como texto), fecha de fin de la prueba, día de cobro y notas. El campo `pagadoHasta` puede existir en JSON viejo pero ya no se muestra ni genera avisos. Se escribe a un temporal y se renombra. Es solo un registro: no cobra, no bloquea y no avisa al cliente, y la app no la lee. `backup.sh --todos` la sube cada noche a `cifrado:_consola/clientes.json` y marca el estado `_consola.ficha`; si la subida falla, avisa (`FALLA consola: no se pudo subir la ficha de clientes`) y recuerda como los demás respaldos.

**Si no arranca.** `subir-ops.sh` instala la unidad (`/etc/systemd/system/citaagil-consola.service`, con la ruta de `command -v node`), crea las carpetas y reinicia el servicio. Si el VPS no tiene `node` en el `PATH`, avisa y sale con 1 después de copiar los scripts y el cron. Para revisar:

```bash
systemctl status citaagil-consola
journalctl -u citaagil-consola -n 50
```

La consola tampoco arranca si `CONSOLA_DIRECCION` no es `127.0.0.1` ni `localhost`, o si `CONSOLA_PUERTO` o `CONSOLA_CADA_MS` no son válidos; el motivo queda en el journal.

**Seguridad.** Cualquier petición con un `Host` que no sea `localhost:3099` ni `127.0.0.1:3099` recibe 403 (contra el rebinding de DNS). Todo `POST` exige `Origin` propio y el token que la consola genera al arrancar y pone en sus formularios; si falta, 403 sin ejecutar nada. Las respuestas llevan `Cache-Control: no-store`, `X-Frame-Options: DENY` y una política de contenido que no permite estilos, scripts ni conexiones. Los argumentos van como arreglo, nunca dentro de una cadena de shell, y todo valor se escapa al pintarse.

## Vitrina

Una vitrina es la página pública de un salón que todavía no es cliente. No crea instalación,
propietario, plan, worker ni base de datos. Todas las sirve un solo contenedor web, en
`/srv/citaagil/vitrina`. El archivo `.vitrina` hace que el healthcheck, los respaldos y la lista de
instalaciones no la traten como cliente. El calendario está vacío, así que «Consulta tu fecha»
responde que el día está libre. No se muestra «Acceso del equipo».

Desde la consola, tarjeta «Vitrinas de prueba»:

1. Descarga la plantilla (`contenido.json` con textos genéricos, `"vitrina": true` y la cotización
   ya rellenada), cámbiala y súbela con las fotos. Quedan en `/root/vitrina-work/<etiqueta>/`. El
   formato es el de la página pública y el WhatsApp va en el contenido. El nombre del salón y la
   capacidad se escriben en el formulario.
2. El DNS del subdominio (por ejemplo `luna.citaagil.com`) tiene que apuntar a este VPS.
3. Revisa y ejecuta. La simulación valida el contenido y no abre el dominio. Al publicar, si el
   contenedor no existe lo crea con la versión de imagen indicada, carga el contenido y abre el
   sitio en CloudPanel con su certificado. Cada vitrina queda en su propia tarjeta.

Para cambiar una ya publicada, en su tarjeta se sube el `contenido.json` (las fotos que no cambian
se quedan) y se publica otra vez con el mismo subdominio. Eso reemplaza la página. **Dar de baja**
quita solo ese sitio y su contenido; el contenedor que sirve las demás sigue. Hay que escribir la
etiqueta para confirmar. Si el dominio apunta a otra instalación, no se borra.

Cada vitrina tiene un solo subdominio, el que consta en su `ficha.json` (se guarda al publicar):

- La baja solo quita ese subdominio. Sin ficha no hace nada: hay que publicar una vez primero.
- Publicar se detiene si el subdominio ya es de otra vitrina.
- Para cambiar de subdominio, primero se da de baja (eso borra también su carpeta de trabajo, así
  que el contenido y las fotos se suben otra vez). Si el subdominio anterior nunca llegó a abrirse,
  basta con publicar con el correcto.

```bash
vitrina-publicar.sh <etiqueta> <dominio> <empresa> <capacidad> <zona> <dry-run|apply> <operador> <imagen>
vitrina-baja.sh <etiqueta> <dominio> <dry-run|apply> <operador>
```

Salidas de publicar: 0 lista, 1 contenido inválido, 2 uso, 3 simulación con avisos o el dominio no
apunta, 4 falló a medias. Salidas de la baja: 0 lista, 2 uso, 3 se detuvo sin cambiar nada, 4 falló
a medias. La última línea es `RESULTADO: …`. Publicar no borra la carpeta de trabajo; la baja sí.

## WhatsApp de una instalación

Cada instalación manda sus avisos desde su propio número y usa un solo proveedor (`WHATSAPP_PROVIDER`: `fake`, `lebytek` o `greenapi`). El operador da de alta el proveedor, la instancia y el token desde la ficha de la instalación en la consola (acción «Configurar WhatsApp»); el Propietario vincula su teléfono con el QR en Configuración → WhatsApp (ver [mensajes de WhatsApp](../funciones/mensajes-whatsapp.md#reglas), MSG-RN-24 a MSG-RN-26). Diseño: `docs/superpowers/specs/2026-11-16-whatsapp-conexion-design.md`. Cita Ágil no crea ni borra instancias: eso se hace en el panel del proveedor. Además del proveedor, la instalación puede tener un **grupo de avisos** (`WHATSAPP_GROUP_ID`) al que van los avisos del sistema; ver [El grupo de avisos](#el-grupo-de-avisos).

**Variables del `.env`** (se validan al arrancar; ver [Variables de entorno](#variables-de-entorno)):

| Proveedor  | Variables                                                                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `fake`     | Ninguna. Simulado: los avisos no salen por WhatsApp.                                                                                                   |
| `lebytek`  | `LEBYTEK_API_URL` (por defecto `https://api.lebytek.com/api/v1` en la consola), `LEBYTEK_INSTANCE_ID`, `LEBYTEK_API_TOKEN`                             |
| `greenapi` | `GREENAPI_API_URL` (el host de la instancia, por ejemplo `https://7103.api.greenapi.com`), `GREENAPI_ID_INSTANCE` (solo dígitos), `GREENAPI_API_TOKEN` |

Las variables de Green API son opcionales en `.env.template` (comentadas) y no cuentan como variable obligatoria nueva: la versión sigue siendo MENOR. Nunca se escribe un token real en documentos, argumentos ni bitácoras.

**`whatsapp-remote.sh <cliente>`** (VPS; lo lanza la consola, no se usa a mano):

- **Entrada.** Una línea `CLAVE=valor` por variable en la entrada estándar: `WHATSAPP_PROVIDER` y las de su proveedor. Los secretos viajan solo por ahí, nunca en argumentos ni en el entorno del proceso. Rechaza una clave que no sea de ese proveedor, repetida o ajena, una línea que no sea `CLAVE=valor` y un valor vacío o con espacios, comillas, `$`, comilla invertida o barra invertida; también revisa el formato (URL `https`, instancia, token de 8 a 256 caracteres). Los mensajes nombran la clave, nunca el valor.
- **Cliente.** Pasa por `validar_cliente`, salvo el nombre exacto `staging`, que también se acepta para la puerta de la entrega (se resuelve con `dir_de`); `staging2` o `citaagil-x` siguen rechazados.
- **Pasos.** Toma el candado `.ops.lock` (el mismo que `upgrade`, `backup` y `dominio`), copia el `.env` a `.env.antes-whatsapp` (600), borra las variables del proveedor anterior y escribe las nuevas con `envset`, recrea `web` y `worker` con `docker compose … up -d --force-recreate` y espera `/api/health` sano (`"db":"ok"` y la versión del `.env`; 45 intentos cada 2 s, como `upgrade-remote.sh`). Si no sana, restaura `.env.antes-whatsapp`, recrea otra vez, avisa por `alerta.sh` y sale con 4. Si sana, corre `cli_web whatsapp status --json` y lo deja en la bitácora.
- **Bitácora.** El valor de cualquier `*_TOKEN` sale como `••••` y sus últimos 4; si el token apareciera en la salida del CLI, se enmascara antes de escribirla. La última línea es siempre `RESULTADO: …`, por ejemplo `RESULTADO: whatsapp greenapi · connected`.

| Salida | Significa                                                                                                                                  |
| -----: | ------------------------------------------------------------------------------------------------------------------------------------------ |
|      0 | Listo: `.env` escrito, `web` y `worker` sanos. El estado de la conexión queda en el `RESULTADO`.                                           |
|      2 | Uso o datos inválidos: no se tocó nada.                                                                                                    |
|      3 | Sin cambios: la instalación no existe, hay otra operación con `.ops.lock` o no se pudo respaldar o escribir el `.env` (queda el anterior). |
|      4 | No sanó con el proveedor nuevo; volvió al `.env` anterior (revisar la bitácora y el aviso).                                                |

La consola traduce estos códigos en la bitácora del trabajo (`SALIDA <n>` y su significado).

Las salidas valen igual en el modo «solo grupo» (ver [El grupo de avisos](#el-grupo-de-avisos)): 2 incluye un id con formato inválido y «los grupos solo funcionan con Green API», y 4 es «no sanó; volvió al `.env` anterior».

**Cómo viaja el token en la consola.** El campo del formulario es `apiToken` (de tipo contraseña, siempre vacío al abrir la ficha). «Revisar» valida y guarda los datos, token incluido, solo en memoria como un borrador de un solo uso (id aleatorio, 15 minutos, máximo 20); la pantalla de revisión muestra el token enmascarado y su formulario de «Ejecutar» lleva solo la acción y el id del borrador. «Ejecutar» toma los datos únicamente del borrador, vuelve a validar, lanza el trabajo (que pasa el token al script por la entrada estándar) y borra el borrador. Si el borrador no existe, ya se usó o la consola se reinició, responde 410 «Vuelve a escribir el token». El `datos.json` del trabajo lleva solo proveedor e instancia, y `trabajo.json` nunca guarda la entrada.

**`pnpm cli whatsapp status [--json]`.** Imprime proveedor, instancia, estado, si es un error el detalle y el grupo de avisos (`{ v: 1, provider, instance, state, detail, group }` con `--json`; `group` es `null` sin grupo y el texto dice `Grupo: sin grupo`) usando `connection()` del proveedor activo. No imprime ni el QR ni el token. Sale 0 con cualquier estado y 1 si la configuración es inválida. La consola lo usa para la ficha y `whatsapp-remote.sh` para su verificación final.

**`pnpm cli whatsapp group-test`.** Manda «Avisos de Cita Ágil conectados» al grupo de `WHATSAPP_GROUP_ID` con el proveedor activo, directo (no usa la tabla de avisos ni el worker). Imprime `accepted` y sale 0 si el proveedor lo acepta; si no, escribe la causa en la salida de error y sale 1: `Sin grupo configurado`, `rejected <código>: <detalle>`, `throttled`, `transient: <detalle>` o `uncertain: <detalle>`. Lo usa `grupo-prueba-remote.sh`. Ver [comandos del CLI](trabajos.md#comandos-del-cli).

### El grupo de avisos

Los avisos del sistema (un borrador nuevo, un abono, un gasto, un cambio en un evento; ver [mensajes de WhatsApp](../funciones/mensajes-whatsapp.md#reglas), MSG-RN-27 a MSG-RN-33) se mandan a un grupo de WhatsApp. El grupo es una variable opcional del `.env`, `WHATSAPP_GROUP_ID` (ver [Variables de entorno](#variables-de-entorno)); sin ella no se crean avisos del sistema. Diseño: [avisos del sistema, §7](../superpowers/specs/2026-11-19-avisos-del-sistema-design.md#7-el-grupo-configuración-y-consola). Solo funciona con Green API (o con el proveedor simulado en desarrollo): **Lebytek no admite grupos**.

**Cómo obtener el id.** Se copia del panel de Green API de la instancia. Un id de grupo termina en `@g.us`, por ejemplo `120363430624584328@g.us`: dígitos, un guion opcional con más dígitos y `@g.us`. El número de la instancia tiene que ser miembro del grupo. Cita Ágil no crea el grupo ni agrega a nadie: lo arma el Propietario en WhatsApp. El id no es un secreto, así que se ve en la ficha, en la revisión y en la bitácora del trabajo.

**La acción «Grupo de avisos»** (ficha de cada instalación, staging incluido, dentro de la sección «WhatsApp»; no pide proveedor, instancia ni token):

- **Guardar grupo.** Una caja con el id y «Guardar grupo». La consola valida el formato (`<dígitos>@g.us`), muestra la revisión («Grupo de avisos: <id> de <cliente>») y, al tocar «Ejecutar», corre `whatsapp-remote.sh` en modo «solo grupo». Reintentar con los mismos datos está permitido: el id no es un secreto.
- **Quitar grupo.** «Quitar grupo» lleva a la misma revisión («Se quita el grupo de avisos…») y manda `WHATSAPP_GROUP_ID=-`: el script borra la variable. Los avisos pendientes quedan en «Falló» con la causa «Sin grupo configurado».
- **Qué hace el script.** Es el mismo flujo de la configuración de WhatsApp, pero la entrada trae solo `WHATSAPP_GROUP_ID=<id>` o `=-` (ninguna otra clave): toma el candado `.ops.lock`, copia el `.env` a `.env.antes-whatsapp`, escribe o borra la variable (las del proveedor no se tocan, y configurar el proveedor de nuevo tampoco borra el grupo), **recrea `web` y `worker`** (un momento sin servicio) y espera `/api/health` sano. **Si no sana, restaura el `.env` anterior**, recrea otra vez, avisa por `alerta.sh` y sale con 4. Si sana, deja el estado de la conexión en la bitácora y en el `RESULTADO` (por ejemplo `RESULTADO: grupo 120363430624584328@g.us · whatsapp connected`, o `RESULTADO: grupo quitado · whatsapp connected`).
- **Rechazo con Lebytek.** Guardar un grupo con `WHATSAPP_PROVIDER=lebytek` sale con 2 («los grupos solo funcionan con Green API») y no toca el `.env`. La consola no lo rechaza en la revisión (no conoce el proveedor al validar): lo dice el script al ejecutar. Quitar un grupo sí se permite con cualquier proveedor.

**«Enviar prueba».** Botón de la sección «WhatsApp» de la ficha (acción `grupo-prueba`), sin pantalla de revisión: lanza `grupo-prueba-remote.sh <cliente>`, que corre `cli whatsapp group-test` en el `web` en marcha y manda «Avisos de Cita Ágil conectados» al grupo. **No recrea nada y no toca el `.env`**. Solo sale cuando el operador lo pide: guardar el grupo no manda prueba. El envío no pasa por la tabla de avisos ni por el worker, así que la prueba no aparece en «Avisos del grupo». Salidas de `grupo-prueba-remote.sh`:

| Salida | Significa                                                                                                                                                                   |
| -----: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|      0 | El proveedor aceptó el mensaje (`RESULTADO: aceptado: …`). Aceptado no es entregado: se confirma viendo el grupo.                                                           |
|      1 | Rechazado (`RESULTADO: rechazado (<detalle del proveedor>)`) o sin grupo configurado (`RESULTADO: sin grupo configurado`).                                                  |
|      2 | Uso: no se pasó exactamente un cliente, o el nombre no es válido.                                                                                                           |
|      3 | Sin cambios: la instalación no existe, hay otra operación con `.ops.lock` u otro comando del CLI ocupaba la instalación (el CLI corre de uno en uno; se vuelve a intentar). |

**La ficha.** La sección «WhatsApp» agrega la línea «Grupo de avisos: <id>» (o «sin grupo»). Sale del campo `group` de `cli whatsapp status --json` y, si el CLI no respondió, de `WHATSAPP_GROUP_ID` del `.env`.

## Importar datos de un sistema anterior

Carga en la instalación de un cliente nuevo sus clientes, eventos, abonos y gastos de otro sistema (D-30; reglas en [Importación desde un sistema anterior](../funciones/importacion.md), formato y receta en [Importación (técnica)](importacion.md)). Solo sirve **antes de que la instalación opere**: aborta si el asistente de arranque no está terminado o si ya hay un evento, abono o gasto que no vino del importador.

> **La consola del operador no lanza el importador** (D-29 no lo cubre): se corre siempre desde la terminal, con los scripts de esta sección.

> **Borra de tu Mac los archivos del cliente (el original, los CSV y el mapa) cuando el cliente confirme que todo está bien, y a más tardar 30 días después de la carga real.** Son datos personales de sus clientes. No los guardes en el repositorio ni en la nube.

**Antes de empezar.** En la instalación del cliente, el Propietario ya terminó el asistente de arranque y ya existen sus salones y los usuarios que serán vendedores (el importador nunca crea cuentas). En el VPS están al día los scripts (`subir-ops.sh --host <alias>`), porque `importar-remote.sh` llega por ahí. Los archivos viven en una carpeta de tu Mac fuera del repositorio.

1. **Convertir, en la Mac.**
   - Desde una hoja de cálculo: guarda cada hoja como CSV UTF-8 con las columnas del formato canónico (`clientes.csv`, `eventos.csv`, `lineas.csv`, `abonos.csv`, `gastos.csv`; solo `eventos.csv` es obligatorio) y escribe el `mapa.json`. Con la sección `columnas` del mapa basta renombrar encabezados.
   - Desde un volcado SQL (se necesita Docker en la Mac):

     ```bash
     scripts/import/sql-a-csv.sh <volcado.sql> scripts/import/recetas/<sistema> <carpeta-de-salida>
     ```

     Levanta una MariaDB desechable, carga el volcado, corre las consultas de la receta y deja los CSV y el `mapa.json` en la carpeta de salida (0700). Cópiala fuera del repo si no estaba ya, y ajusta el `mapa.json` de la carpeta de salida (correos de usuarios y nombres de salones **de esa instalación**) sin tocar el de la receta.
2. **Validar sin base, en la Mac.** No necesita red ni base de datos:

   ```bash
   pnpm cli import check --dir <carpeta> --mapa <carpeta>/mapa.json
   ```

   Revisa encabezados, formatos, fechas, importes, valores del mapa y referencias entre archivos. Con `--json` imprime el reporte completo. **Ojo:** `check` dice `entran = 0` y rechazos de $0 en pesos porque no decide nada; solo `--dry-run` lo hace. Itera aquí la receta hasta que desaparezcan los rechazos que no esperas.

3. **Simular, en el VPS.** Desde la Mac:

   ```bash
   scripts/import/importar.sh <instalación> <carpeta> --dry-run --operator <tu nombre>
   ```

   Sube la carpeta a `/root/importaciones/<instalación>/<corrida>/` (0700, root), corre la simulación dentro del contenedor `web` con la carpeta montada de solo lectura, imprime el resumen y deja el reporte completo. Revisa los rechazos y avisos, los totales contra el sistema anterior, los cancelados con dinero y los apartados sin abono con su fecha de vencimiento. Si no cuadra, corrige la receta o el archivo y repite.

4. **Cargar.** El mismo comando con `--apply`:

   ```bash
   scripts/import/importar.sh <instalación> <carpeta> --apply --operator <tu nombre>
   ```

   Antes de cargar, `importar-remote.sh` corre el respaldo de la instalación (`backup.sh`) y **se detiene si el respaldo falla**. La carga es una sola transacción: si algo falla, no queda nada.

5. **Repetir si hace falta.** Tras corregir el archivo, se simula y se carga de nuevo. Lo ya importado se salta; entra lo que antes se rechazó. Lo que cambió en el archivo y ya estaba importado se avisa y no se actualiza.
6. **Revisar con el cliente** en la aplicación: Calendario, Cobros (cola «Por revisar») y Reportes ([QA-IMP-01](../qa/casos/importacion.md#qa-imp-01--importar-el-juego-ficticio-en-una-instalación-nueva) es el recorrido).
7. **Borrar en la Mac** los archivos del cliente (aviso de arriba).

**Códigos de salida de `importar.sh`:** 0 sin rechazos ni avisos; 3 la corrida terminó pero hay rechazos o avisos; 1 error, guardia (por ejemplo «La instalación ya opera»), respaldo previo fallido o sin reporte; 2 argumentos mal puestos.

**Dónde queda el reporte.** En el VPS: `/root/importaciones/<instalación>/reportes/<corrida>.json` (0600), una línea de JSON. No lleva nombres, teléfonos, correos, conceptos, notas ni referencias: para saber quién es una fila rechazada, abre tu CSV en el número de registro que dice el reporte (`fila`; la fila de encabezados es la 1). El log de la app va a la salida de errores. Los archivos del cliente **no** quedan en el VPS: `importar-remote.sh` borra la carpeta de la corrida al terminar, salga bien o mal, y `importar.sh` la borra si la subida o la conexión fallan antes.

**Volver atrás.** No hay comando de deshacer. Antes de cada `--apply`, `importar-remote.sh` corre `backup.sh`, que deja el respaldo local en `backups/diarios/` de esa instalación (`db-<UTC>.dump` y `files-<UTC>.tgz`) y lo sube cifrado al hosting. Si el cliente no está conforme, el camino documentado y probado es el procedimiento de [Desastre](#desastre): una instalación limpia, `restore.sh` con ese respaldo y `post-restore` (pasos 3 a 5), y después se vuelve a importar. Restaurar encima de la misma instalación queda fuera del contrato documentado de `restore.sh` (su encabezado).

**Notas.** `CONTENEDOR_UID` y `CONTENEDOR_GID` (1000 por omisión) son el dueño de la carpeta montada: cámbialos solo si la imagen corre con otro usuario. Una corrida toma el mismo candado (`.ops.lock`) que `upgrade`, `backup` y `restore`, así que, con `importar.sh` / `importar-remote.sh`, una segunda corrida espera ese candado hasta 30 minutos si otra operación (o importación) lo tiene. En cambio, un `pnpm cli import run` directo mientras otra corrida tiene el candado del importador aborta de inmediato con código 1 («Otra corrida de importación está en curso»).

## Página pública de un cliente

Publica, actualiza o apaga la página que una instalación muestra en `/` a quien no tiene sesión (D-31; reglas en [Página pública](../funciones/pagina-publica.md), formato y rutas en [Página pública (técnica)](pagina-publica.md)). A diferencia del importador, se puede hacer en cualquier momento, también con la instalación operando. Cargar de nuevo reemplaza todo el contenido anterior. Una muestra para un salón que todavía no es cliente no usa esta instalación: se registra como [vitrina](#vitrina).

> **Desde la consola (recomendado cuando ya tienes el túnel):** en la ficha de la instalación, sección «Página pública»: descarga la plantilla, sube `contenido.json` y fotos a `/root/landing-work/<cliente>/`, **Simular** (trabajo dry-run) y **Publicar** (revisión con dry-run; código 3 con avisos sí permite Ejecutar). Apagar **no** está en la consola. Diseño: `docs/superpowers/specs/2026-11-12-consola-landing-design.md`.

> **Desde la Mac (`landing.sh`)** sigue válido: las fotos y los textos pueden vivir en una carpeta de tu Mac **fuera del repositorio**; no los subas al repo.

**Antes de empezar.** La instalación del cliente ya tiene sus salones creados (la página se arma sobre ellos; los nombres del contenido deben coincidir exactamente con los de la aplicación y no estar archivados), y su empresa tiene teléfono o tú escribes el WhatsApp en el contenido. En el VPS están al día los scripts (`subir-ops.sh --host <alias>`), porque `landing-remote.sh` / `landing-work-remote.sh` llegan por ahí, y la instalación ya corre la versión que incluye la página.

1. **Armar el contenido.** En la consola: carpeta de trabajo en el VPS (`/root/landing-work/<cliente>/`). O en la Mac: una carpeta con:
   - `contenido.json`, con el formato de [Página pública (técnica)](pagina-publica.md#formato-de-contenidojson-versión-1) (hay un ejemplo en `tests/fixtures/landing/contenido.json`);
   - las fotos que el contenido menciona, en JPEG, PNG o WebP de hasta 10 MB cada una (HEIC de iPhone no entra: expórtalas a JPEG). Las rutas del contenido son relativas a esta carpeta (`fotos/jardin.jpg`).

   Cada foto lleva un `alt` de 3 a 120 caracteres que describe lo que se ve.

   **Mensaje de WhatsApp.** Si el contenido trae `mensajeWhatsapp`, esa plantilla es la que se usa en todos los botones. Para que «Apartar por WhatsApp» lleve la fecha y el salón, tiene que incluir `[ para el {fecha}]` y `{salon}`, por ejemplo `Hola, me gustaría información[ para el {fecha}][ en {salon}].` Si la omites, se usa el mensaje por defecto, que ya los lleva. Una plantilla sin marcadores manda el mismo texto en todos los botones y el salón perderá la fecha que el visitante consultó.

2. **Simular.** No escribe nada. Desde la Mac:

   ```bash
   scripts/ops/landing.sh <instalación> <carpeta> --dry-run --operator <tu nombre> [--host <alias>]
   ```

   Sube la carpeta a `/root/landing/<instalación>/<corrida>/` (0700, root), corre `landing-remote.sh` en el VPS, que le da la carpeta al usuario del contenedor (sigue en 0700), toma el candado de la instalación (`.ops.lock`, el mismo de `upgrade`, `backup` y `restore`; espera hasta 30 minutos) y ejecuta `pnpm cli landing load --dir /landing --dry-run` dentro de un contenedor `web` desechable con la carpeta montada de solo lectura. Al terminar, salga bien o mal, la carpeta del VPS se borra. Imprime el reporte en JSON: salones con su capacidad y su regla de anticipo real, número de fotos, paquetes y amenidades, tus renglones de `reservas` y los avisos ([qué significa cada campo](pagina-publica.md#el-reporte-de-la-carga)). **Compara `reservas` con el `anticipo` de cada salón**: el texto lo escribes tú y puede contradecir a la aplicación. Si hay errores (campo o foto exactos) o avisos que no esperas, corrige y repite.

3. **Publicar.** El mismo comando con `--apply`:

   ```bash
   scripts/ops/landing.sh <instalación> <carpeta> --apply --operator <tu nombre>
   ```

   Escribe las fotos nuevas en el volumen de archivos, guarda el contenido y lo publica en una sola transacción con su registro de auditoría (`landing.publish`), y después borra las fotos que el contenido nuevo ya no usa. La página cambia en la siguiente visita; no hace falta reiniciar nada.

4. **Apagar.** `/` vuelve a llevar al login y las fotos y el contenido se conservan; se vuelve a publicar con `--apply`. La carpeta es un argumento obligatorio de `landing.sh`, pero aquí no se usa: pasa `-`.

   ```bash
   scripts/ops/landing.sh <instalación> - --unpublish --operator <tu nombre>
   ```

5. **Ver el estado.** En el VPS, desde la carpeta de la instalación:

   ```bash
   docker compose --profile prod exec -T web sh -c 'pnpm -s cli landing status'
   ```

   Imprime `{ "publicado": …, "actualizado": …, "fotos": …, "salones": … }` (`actualizado` es la fecha y hora (UTC) de la última escritura; `fotos` es carrusel más galería, sin las de los salones y contando las repetidas).

6. **Revisar** la página en el dominio del cliente a 390 y a 1280 px ([QA-PUB-01](../qa/casos/pagina-publica.md#qa-pub-01--cargar-la-página-de-ejemplo-y-consultar-fechas) es el recorrido) y mandar al cliente el enlace.

**Códigos de salida de `landing.sh`:** 0 sin avisos; 3 la carga terminó pero hay avisos (capacidad 0, `disponibilidad.dias` vacío, un paquete sin `desde` o un `mensajeWhatsapp` sin `{fecha}`); 1 error de contenido, de fotos o de salón, o candado ocupado más de 30 minutos; 2 argumentos mal puestos (instalación inválida, modo desconocido o falta `--operator`, `contenido.json` o `--unpublish`).

**Quién escribe qué.** El contenido y las fotos son del operador; la carga usa el actor `cli:landing (<operador>)` y la acción `system.landing`, que ningún rol de la aplicación tiene. Una vez cargada, nadie en la aplicación puede editar la página: cualquier cambio es una carga nueva de la carpeta completa. Conserva la carpeta de cada cliente en tu Mac para poder repetirla.

**Volver atrás.** Apagar la página es inmediato (paso 4). Para volver a un contenido anterior, vuelve a cargar la carpeta anterior. No hay respaldo previo a una carga: el contenido es reemplazable y vive en la base, que entra en los [respaldos](#respaldos) igual que el volumen de archivos con las fotos.

**Notas.** `CONTENEDOR_UID` y `CONTENEDOR_GID` (1000 por omisión) son el dueño de la carpeta montada, igual que en la importación. Las fotos se sirven con caché de un año porque su nombre lleva el hash: una foto nueva siempre tiene un nombre nuevo. La consulta de fechas es pública y no se puede apagar sin apagar la página; los límites por IP son 20 por minuto y 200 por día ([técnica](pagina-publica.md#get-apidisponibilidad)).

## Plantillas de documentos de un cliente

Cambia el texto del contrato, el recibo o el estado de cuenta de una instalación (D-32; reglas en [Documentos](../funciones/documentos.md#reglas), DCM-RN-20 y DCM-RN-24 a DCM-RN-28; diseño `docs/superpowers/specs/2026-11-16-plantillas-documentos-design.md`). Una plantilla son dos archivos, `plantilla.txt` y `datos.json`; publicarla crea una versión nueva con diseño v2 y deja intactos los documentos ya emitidos.

**Desde la consola** (sección «Documentos» de la ficha de cada instalación, una fila por tipo con su versión activa):

1. **Traer la actual** exporta la versión activa a la carpeta de trabajo. Una plantilla v1 sale con su texto y un `datos.json` mínimo (`titulo`).
2. **Descargar** `plantilla.txt` y `datos.json` para editarlos en tu equipo, o **Descargar ejemplo** (el contrato con las 17 cláusulas, el recibo y el estado de cuenta de `scripts/ops/consola/plantillas-ejemplo/<tipo>/`, que llegan con `subir-ops.sh`).
3. **Subir** los dos archivos (`plantilla.txt` ≤ 64 KB en UTF-8, `datos.json` ≤ 256 KB y JSON válido). Los dos se validan antes de escribir cualquiera.
4. **Vista previa** genera `prueba.pdf` con datos ficticios y la empresa real de la instalación, y ofrece **Descargar PDF de prueba**.
5. **Publicar** corre primero la revisión (`--dry-run`) y muestra los errores con su línea; si pasa, **Ejecutar** publica la versión nueva.

La carpeta de trabajo es `/root/plantillas-work/<cliente>/<tipo>/` (0700; `<tipo>` es `contrato`, `recibo` o `estado-de-cuenta`; la raíz se cambia con `PLANTILLAS_WORK_ROOT`). Los archivos solo se escriben dentro de la carpeta del cliente validado, sin enlaces simbólicos.

**`plantillas-remote.sh <cliente> <tipo> <export|preview|dry-run|apply> <operador>`.** Copia la carpeta de trabajo a una corrida temporal en `/root/plantillas/<cliente>/<fecha>-<pid>/` (`entrada/` y `salida/`), la monta en un contenedor de un solo uso (`docker compose run --rm --no-deps -T … web node --import tsx src/cli/index.ts templates …`, con `entrada` de solo lectura) y copia de vuelta solo lo que el modo produce, si el CLI sale 0. Borra la corrida al terminar.

| Modo      | Qué hace                                                                                            |
| --------- | --------------------------------------------------------------------------------------------------- |
| `export`  | `templates export`: escribe `plantilla.txt` y `datos.json` de la versión activa.                    |
| `preview` | `templates preview`: valida y deja `prueba.pdf`; no toca la base.                                   |
| `dry-run` | `templates load --dry-run`: valida, sin publicar.                                                   |
| `apply`   | `templates load --apply`: publica la versión nueva; se registra en la auditoría (`cli:<operador>`). |

- **Candados.** Todos los modos toman el candado `cli_web` de la instalación (`$CITAAGIL_ESTADO/.cli-<instalación>.lock`, el mismo del healthcheck y de la consola) y esperan hasta `PLANTILLAS_ESPERA` segundos (60 por omisión, menos que el límite de 120 s de la simulación). `apply` toma antes `$DIR/.ops.lock` (en la carpeta de la instalación, el mismo de `upgrade-remote.sh`, `backup.sh` y la restauración) y espera hasta `PLANTILLAS_ESPERA_OPS` segundos (1800 por omisión; sin turno sale con `1`), porque el regreso de `upgrade-remote.sh` restaura la base y borraría en silencio una publicación hecha durante la ventana.
- **Códigos de salida.** `0` listo · `1` plantilla inválida, plan sin documentos (Starter) o faltan archivos · `2` uso (argumentos, nombre de cliente o tipo inválidos) · `75` sin turno en el candado (intenta más tarde). El código del CLI se propaga tal cual.

**El CLI `templates`** (`pnpm cli templates <comando>`; detalle en [Trabajos y comandos](trabajos.md)): `status [--json]`, `export`, `check`, `preview` y `load (--dry-run|--apply) --operator <nombre>`. Actor `cli:templates`, acción `system.templates`, solo sistema.

**Límites conocidos.**

- Una vista previa larga retiene el candado del CLI, así que la revisión a fondo del healthcheck (`check`) puede no tener turno ese ciclo.
- Starter solo se rechaza al publicar (`apply`); la revisión (`dry-run`) y la vista previa de un cliente en Starter pasan.
- El nombre de un cliente con guion produce mal el identificador del trabajo en `scripts/ops/consola/trabajos.mjs` (error que ya existía; queda como pendiente aparte, no se corrigió en esta entrega).

## Baja de un cliente

Es irreversible. Se hace desde la consola («Dar de baja» en la instalación; escribir el nombre del cliente para confirmar) o con el script en el VPS:

```bash
/opt/citaagil/ops/scripts/ops/baja-remote.sh [--dry-run] --confirmar <cliente> <cliente>
```

`--dry-run` solo muestra lo que haría. Rechaza staging y cualquier nombre `citaagil*`, aunque la consola ya lo haya hecho. Salidas: 0 lista · 2 uso o confirmación distinta · 3 se detuvo sin cambiar nada (no existe, otra operación o una alta o cambio de dominio en curso, o algo no es de ese cliente) · 4 falló a medias, volver a correr.

**Qué hace, en orden.** Antes de cualquier efecto, también en `--dry-run`, comprueba que lo que borra es del cliente: cada dominio es válido, ningún sitio de CloudPanel apunta a otro puerto que el `WEB_PORT` del `.env` y `COMPOSE_PROJECT_NAME` (si está) es el nombre de la carpeta; si no, sale con 3. Toma `.alta.lock` junto al candado de la carpeta. Una baja a medias sin `.env` solo termina el borrado.

1. Respaldo final con `backup.sh`, antes del candado y solo si aún no hay marca `.baja`. Si la instalación ya tenía respaldos, el respaldo final debe llegar al hosting (marca `ULTIMA_SUBIDA` nueva); si no llega, la baja se detiene sin borrar nada y sale con 4. Si nunca tuvo respaldos, lo intenta y, si no puede, sigue con un aviso en la bitácora.
2. Toma el candado `.ops.lock` y pone la marca `.baja`: desde ahí `instalaciones` la salta (vigía, respaldos, ensayo y consola ya no la ven).
3. Quita su línea del vigía (deja `vigia.ini.bak-<UTC>`).
4. Borra el sitio de CloudPanel de cada dominio de `dominios.txt` (o el host de `APP_URL` si no hay `dominios.txt`).
5. `docker compose down -v --remove-orphans`.
6. Borra la carpeta y el estado (`/var/lib/citaagil/estado/<cliente>.*`).
7. Avisa `BAJA <cliente>` por `alerta.sh`. La bitácora está en `/var/log/citaagil/altas.log`.

Una baja a medias se vuelve a correr y sigue donde quedó, también si quedó la carpeta con `.baja` sin `.env`.

**Qué no borra.** Los respaldos del hosting (`cifrado:<cliente>/`): decidir aparte si se conservan. Tampoco quita la ficha de la consola; la consola la marca con `bajaEl`.

**A mano, si el script no pudiera correr.** En el VPS:

1. En `/srv/citaagil/<cliente>`: `docker compose --profile prod down -v`.
2. `clpctl site:delete --domainName=<d>` por cada dominio de `dominios.txt` (el canónico y los alias).
3. Quitar su línea de `[instalaciones]` de `vigia.ini`: `rclone cat hosting:vigia/vigia.ini > /tmp/v.ini`, editar, `rclone copyto /tmp/v.ini hosting:vigia/vigia.ini` y borrar `/tmp/v.ini` (tiene secretos).
4. Borrar la carpeta `/srv/citaagil/<cliente>` y `/var/lib/citaagil/estado/<cliente>.*`.
5. Decidir si se conservan sus respaldos del hosting (`cifrado:<cliente>/`).
6. Marcar la baja en la ficha de clientes de la consola, si la tiene (`/etc/citaagil/consola/clientes.json`).

## Respaldos

`backup.sh` corre solo, desde el cron del VPS, una vez al día:

1. Toma el candado `.ops.lock` de la instalación (el mismo que usa una actualización).
2. Hace `pg_dump -Fc` y lo verifica con `pg_restore --list`; después empaqueta `/app/files`. Ese orden garantiza que todo documento del dump tenga archivo.
3. Deja en `backups/diarios/` el dump y los archivos, conserva los 3 diarios más nuevos y escribe `backups/ULTIMO_LOCAL`.
4. Sube el dump a `cifrado:<cliente>/diarios/`, los domingos también a `semanales/`, y hace un espejo que solo crece de los archivos a `cifrado:<cliente>/archivos/`. Verifica lo subido; si pasa, escribe `backups/ULTIMA_SUBIDA`.
5. Aplica la retención del hosting: 14 diarios y 8 semanales. Borra desde el VPS, por nombre; un problema de retención no tumba la subida.
6. Al final de `--todos`, sube la ficha de clientes de la consola, si existe, a `cifrado:_consola/clientes.json` (estado `_consola.ficha`).
7. Si algo falla, avisa por WhatsApp. La ventana de una actualización usa `--ventana` y guarda `db.dump` en `backups/pre-*`; de esos se conservan los dos últimos.

Los respaldos locales viven en el VPS y solo los lee root: los scripts del servidor cargan `lib/comun.sh`, que pone `umask 077`, e `install.sh` deja la carpeta de la instalación y `backups/` en 700 y el `.env` en 600. Los del hosting van **cifrados**: sin la contraseña de `cifrado` no se pueden leer, ni siquiera con los archivos en la mano. El `.env` de la instalación no se respalda: en un desastre se genera uno nuevo (se pierden las sesiones) y hay que volver a poner `PLAN`, `MAX_VENUES` y `MAX_USERS`.

El último dump del hosting se puede bajar y revisar; el ensayo mensual lo hace solo.

## Desastre

Si el VPS o la instalación se perdieron y no se pueden levantar:

1. Prepara un VPS nuevo (o una carpeta nueva) siguiendo [Preparar el VPS (una vez)](#preparar-el-vps-una-vez) y el hosting si también se perdió. Recupera `PLAN`, `MAX_VENUES` y `MAX_USERS` de tus registros.
2. Elige el dump más reciente del hosting y bájalo con su espejo de archivos a una carpeta temporal del VPS:

   ```bash
   mkdir -p /srv/citaagil/_restauracion/archivos
   rclone copy "cifrado:<cliente>/diarios/db-<UTC>.dump" /srv/citaagil/_restauracion/
   rclone copy "cifrado:<cliente>/archivos" /srv/citaagil/_restauracion/archivos
   ```

3. Instala vacío con la misma imagen que tenía el cliente (si no la sabes, la última publicada; `migrate deploy` adelanta la base restaurada):

   ```bash
   PLAN=… MAX_VENUES=… MAX_USERS=… \
     /opt/citaagil/ops/scripts/ops/install.sh \
     /srv/citaagil/<cliente> ghcr.io/parzival2103/citaagil:<X.Y.Z> https://<dominio>
   ```

4. Restaura y verifica. `restore.sh` acepta la carpeta con `db-<UTC>.dump` y `archivos/`:

   ```bash
   /opt/citaagil/ops/scripts/ops/restore.sh \
     /srv/citaagil/<cliente> /srv/citaagil/_restauracion
   ```

   Aplica las migraciones de la imagen instalada y corre `verify-restore`: la última migración (y la esperada si se le pide), el `contentHash` de cada documento listo, Propietario con contraseña y lectura de un evento. Si usas `--expect-migration`, pásale la última migración de la imagen que instalaste.

   También acepta un respaldo local del VPS (`backups/diarios/`, con `db-<UTC>.dump` y `files-<UTC>.tgz`). Córrelo como root: los respaldos son solo de root (`umask 077`), y `restore.sh` pasa el dump y los archivos a los contenedores por stdin, sin montar la carpeta.

5. Corta los avisos del intervalo perdido y revisa la lista:

   ```bash
   cd /srv/citaagil/<cliente>
   docker compose --profile prod run --rm --no-deps web \
     pnpm cli post-restore --backup-at <UTC del dump en ISO>
   ```

   Cancela los avisos pendientes cuya hora ya pasó (motivo `RESTORED`), borra los trabajos de aviso ya vencidos y lista los avisos que debían salir entre el respaldo y la restauración. El operador decide si los reenvía; los posteriores no se tocan.

6. Rehaz el proxy y el certificado del dominio, agrega la URL a `vigia.ini` y comprueba `versiones.sh`. Avisa al cliente de la fecha del respaldo y de lo que se perdió: el objetivo es perder como máximo 24 h.

## Ensayo de restauración

Cada mes, el día 1 a las 04:30 (hora del servidor), el cron corre `ensayo-remote.sh --todos`: por cada cliente y por staging baja el último dump del hosting y su espejo de archivos, crea una instalación temporal `/srv/citaagil/_ensayo-<carpeta>` con la misma imagen y `APP_MODE=rehearsal`, restaura con `--expect-migration`, corre `verify-restore`, anota la duración y el resultado en `/var/log/citaagil/ensayos.log`, avisa por WhatsApp y borra la instalación temporal. La meta es 2 h; si tarda más o la verificación falla, avisa `FALLA`.

Desde la Mac, para un cliente o una fecha:

```bash
scripts/ops/ensayo-restauracion.sh --host <alias> <cliente>
scripts/ops/ensayo-restauracion.sh --host <alias> <cliente> AAAAMMDD
```

El script sube los scripts al VPS y devuelve el código del ensayo. Los `_ensayo-*` no cuentan como instalaciones para el healthcheck, el respaldo ni `versiones.sh`.

## Cron del VPS y del hosting

`subir-ops.sh` instala este bloque en la crontab de root del VPS, entre sus marcas. Reemplaza solo el bloque; no toca otras líneas.

```cron
*/5 * * * * /opt/citaagil/ops/scripts/ops/healthcheck.sh >> /var/log/citaagil/healthcheck.log 2>&1
15 3 * * * /opt/citaagil/ops/scripts/ops/backup.sh --todos >> /var/log/citaagil/backup.log 2>&1
30 4 1 * * /opt/citaagil/ops/scripts/ops/ensayo-remote.sh --todos >> /var/log/citaagil/ensayo.log 2>&1
```

- `healthcheck.sh` cada 5 minutos; la revisión completa corre cada 15 (o con `--profundo`). Toma un `flock` en `/var/lib/citaagil/estado/.healthcheck.lock`: si la corrida anterior sigue, esta sale sin alertar. Cada `docker compose exec` va con `timeout 120`.
- `backup.sh --todos` cada día a las 03:15: recorre `/srv/citaagil/*` y staging una tras otra, cada una con su candado.
- `ensayo-remote.sh --todos` el día 1 de cada mes a las 04:30, también para clientes y staging.
- Los tres recorren la misma lista, `instalaciones` de `scripts/ops/lib/comun.sh`: cada `/srv/citaagil/<cliente>` con `.env` y staging en `/docker/staging-citaagil` (`CITAAGIL_ROOT` y `CITAAGIL_EXTRA` cambian esas rutas). Omiten `_ensayo-*`.
- Las horas son las del servidor. El resumen diario del hosting usa la zona de `vigia.ini`.

En el hosting:

```cron
*/5 * * * * /ruta/al/php /ruta/vigia.php >> /ruta/fuera-de-la-web/vigia.log 2>&1
```

Usa la ruta completa del PHP que corre el sitio (en cPanel con CloudLinux, por ejemplo `/opt/alt/php81/usr/bin/php`): `php` a secas en el cron puede ser otra versión. La bitácora guarda los envíos fallidos a Green API; déjala fuera de la carpeta pública.

El resumen diario a la hora configurada (8:00 en el ejemplo) no es otra línea de cron: `vigia.php` lo manda en la primera corrida de esa hora.

## Salud del sistema

`GET /api/health` (`src/app/api/health/route.ts`) responde JSON con `status`, `version`, `maintenance`, `db`, la última migración aplicada, la antigüedad en segundos del latido `worker.heartbeat` y la del latido `holds.expire`.

| Estado     | Código HTTP | Cuándo                                                                              |
| ---------- | ----------- | ----------------------------------------------------------------------------------- |
| `ok`       | 200         | La base responde y el latido del worker tiene 300 segundos o menos y reportó éxito. |
| `degraded` | 503         | La base responde, pero no hay latido, tiene más de 300 segundos o reportó fallo.    |
| `down`     | 503         | La base no responde.                                                                |

`maintenance` es `true` mientras existe `${FILES_DIR}/MAINTENANCE`. En ese estado, `GET`, `HEAD` y `/api/health` pasan; toda petición que no sea `GET` ni `HEAD` recibe 503 con cuerpo `{"code":"MAINTENANCE"}` y `Retry-After: 120`. Eso incluye las Server Actions, la subida de comprobantes y el inicio de sesión. El `worker` no lee el archivo porque está detenido durante la ventana.

El healthcheck del contenedor `worker` (`src/jobs/healthcheck.mjs`) aplica el mismo criterio sobre el mismo latido. Los registros se escriben como JSON a la salida estándar con `pino` (`src/lib/logger.ts`), con las variables y cabeceras sensibles redactadas.

## Alertas y vigilancia

Las alertas del operador no salen de la aplicación: salen del host y de un vigilante externo. `ALERT_WEBHOOK_URL` se quitó de la configuración; ya no se valida ni existe en `.env.example` ni en `scripts/ops/.env.template`.

- **`alerta.sh`** es la única vía. Lee `/etc/citaagil/alertas.env` (root, 600), manda un `POST` a Green API con `{chatId, message}`, reintenta a los 5, 30 y 120 s y, si no sale, deja la línea en `/var/log/citaagil/alertas.log`. Los avisos de una verificación (healthcheck, vigía y fallas de `backup.sh`) llevan la instalación y su dominio en la cabecera; `alerta.sh` la arma con `ALERTA_QUIEN`:

  ```text
  [Cita Ágil · prueba · vns.citaagil.com] FALLA: la última subida al hosting tiene más de 26 h
  ```

  Los avisos de eventos (`ACTUALIZADO`, `ALTA`, `DOMINIO`, `ENSAYO` y `URGENTE`) siguen con `[Cita Ágil]` y nombran la instalación en el texto. Staging se llama `staging`; un cliente, el nombre de su carpeta. Es solo para el operador; los avisos de la app a vendedores y clientes usan su propio adaptador.

- **`healthcheck.sh`** (VPS) revisa cada instalación, más staging:
  - cada 5 min: `/api/health` con `db` ok y latido del worker de menos de 5 min; más de 15 % de disco libre; mantenimiento por menos de 30 min (más significa que una actualización se colgó);
  - cada 15 min: `cli check --json` (avisos en `reminders.dlq`, mensajes `UNCERTAIN` de más de 24 h, documentos `FAILED` o `MISSING`) y que el último respaldo local y la última subida tengan menos de 26 h. Una instalación nueva tiene 26 h de gracia: mientras no exista el marcador y `backups/INSTALADA` (lo escribe `install.sh`) tenga menos de 26 h, esas dos no fallan; sin `INSTALADA` (instalaciones anteriores) no hay gracia. Staging también: se respalda cada noche como un cliente.
  - sin ruido: guarda el estado de cada verificación en `/var/lib/citaagil/estado/<instalación>.<verificación>`; avisa al pasar a falla y recuerda cada 2 h mientras siga. Al recuperarse no avisa: anota `<clave> <desde> <hasta>` en `recuperadas.log`, en la misma carpeta. Que dejen de llegar los recordatorios es la señal de que se recuperó.
  - al terminar, hace `GET {VIGIA_URL}?latido=<VIGIA_TOKEN>&fallas=<k1,k2>&recuperadas=<k:desde:hasta,…>`: las fallas abiertas y las recuperaciones de las últimas 24 h, solo claves (`prueba.subida`) y horas epoch, sin datos de clientes. Poda `recuperadas.log` a 48 h.
- **`vigia.php`** (hosting) consulta cada instalación desde fuera:
  - avisa tras **dos fallas seguidas**; si hay más de una instalación y fallan todas a la vez, manda un solo mensaje («el VPS no responde»);
  - avisa si el certificado TLS vence en menos de 14 días;
  - comprueba en su propio disco que cada cliente tenga un dump de menos de 26 h; también exige dos corridas seguidas sin respaldo antes de avisar, para no alertar por un dump en curso o una carpeta recién montada. Una instalación que ve por primera vez tiene 26 h de gracia mientras no tenga ningún dump; una que sale de `vigia.ini` pierde su estado;
  - si pasan 15 min sin latido del VPS, avisa que el vigilante dejó de correr;
  - no avisa al recuperarse: anota la recuperación y la deja para el resumen;
  - manda un resumen diario a la hora configurada, el único aviso de OK. Junta las fallas abiertas del vigía, las del VPS (del último latido, si tiene menos de 15 min; si no, dice «sin datos del VPS desde HH:MM») y las recuperaciones de las últimas 24 h de los dos. Si el resumen no llega, el canal de alertas tiene un problema:

    ```text
    [Cita Ágil] Resumen: 3 instalaciones bien y respaldos al día.
    [Cita Ágil] Resumen: fallas abiertas — prueba: subida al hosting atrasada (desde 19:15). Se recuperó en 24 h — prueba: sin respaldo reciente en el hosting (de 18:40 a 19:20).
    ```

El estado del vigilante vive en `vigia-estado.json`, el latido en `vigia-latido.txt` y lo último que mandó el VPS (fallas y recuperaciones) en `vigia-vps.json`, junto a `vigia.php`; no escribe fuera de su carpeta. `php vigia.php --prueba` imprime lo que mandaría.

## Variables de entorno

Se validan con Zod al arrancar (`src/lib/config.ts`); si falta una obligatoria o es inválida, el proceso no arranca y dice cuál. El archivo `.env.example` del repositorio es la plantilla para desarrollo.

| Variable                                                         | Obligatoria                      | Para qué sirve                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                   | Sí                               | Cadena de conexión a PostgreSQL.                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `BETTER_AUTH_SECRET`                                             | Sí (32 caracteres o más)         | Secreto con que Better Auth firma las sesiones.                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `BETTER_AUTH_URL`                                                | Sí                               | URL base de la autenticación.                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `APP_URL`                                                        | Sí                               | URL pública de la aplicación; es el único origen de confianza para la autenticación y la base de los enlaces de recuperación.                                                                                                                                                                                                                                                                                                                                                               |
| `APP_MODE`                                                       | Sí                               | `production`, `rehearsal` (ensayo: fuerza el proveedor de WhatsApp simulado y apaga el correo) o `dev`. Las propuestas visuales `/prototipo` solo se muestran en `dev` y `rehearsal`.                                                                                                                                                                                                                                                                                                       |
| `PLAN`                                                           | Sí                               | `starter`, `plus` o `max`. Junto con los topes define el plan de la instalación.                                                                                                                                                                                                                                                                                                                                                                                                            |
| `MAX_VENUES`                                                     | Sí                               | Tope de salones. En el ejemplo de Max son 5.                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `MAX_USERS`                                                      | Sí                               | Tope de usuarios. En el ejemplo de Max son 20.                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `FILES_DIR`                                                      | Sí                               | Carpeta de los archivos (PDF emitidos, logo y comprobantes de abonos). En contenedor es el volumen `files`.                                                                                                                                                                                                                                                                                                                                                                                 |
| `WHATSAPP_PROVIDER`                                              | Sí                               | `fake`, `lebytek` o `greenapi`. En `rehearsal` se fuerza `fake`.                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `LEBYTEK_API_URL`, `LEBYTEK_API_TOKEN`, `LEBYTEK_INSTANCE_ID`    | Solo con el proveedor `lebytek`  | Datos de la cuenta del proveedor. Si se elige `lebytek` y falta alguno, el arranque falla.                                                                                                                                                                                                                                                                                                                                                                                                  |
| `GREENAPI_API_URL`, `GREENAPI_ID_INSTANCE`, `GREENAPI_API_TOKEN` | Solo con el proveedor `greenapi` | Datos de la instancia de Green API (cada instancia tiene su propio host). Si se elige `greenapi` y falta alguno, el arranque falla con el mismo mensaje que Lebytek.                                                                                                                                                                                                                                                                                                                        |
| `WHATSAPP_GROUP_ID`                                              | No                               | Id del grupo de WhatsApp al que van los avisos del sistema: dígitos, un guion opcional con más dígitos y `@g.us`. Sin ella no se crean avisos del sistema. Solo funciona con `WHATSAPP_PROVIDER` en `greenapi` o `fake`: con `lebytek` el arranque falla («solo funciona con WHATSAPP_PROVIDER=greenapi o fake»), y un valor con otro formato también lo hace fallar. El id del grupo no es un secreto. El operador lo guarda desde la consola ([El grupo de avisos](#el-grupo-de-avisos)). |
| `SMTP_URL`                                                       | No                               | Servidor de correo. Hoy no se envía correo: si está definida, el sistema solo avisa en el registro que el envío no está implementado.                                                                                                                                                                                                                                                                                                                                                       |
| `LOG_LEVEL`                                                      | No (`info`)                      | Nivel de registro: `fatal`, `error`, `warn`, `info`, `debug` o `trace`.                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `APP_VERSION`                                                    | No (`dev`)                       | Versión que reporta `/api/health` y que lleva cada línea de registro. La fija la imagen.                                                                                                                                                                                                                                                                                                                                                                                                    |
| `NODE_ENV`                                                       | No                               | La define Next y el contenedor. En producción activa cookies seguras y el límite de peticiones de la autenticación.                                                                                                                                                                                                                                                                                                                                                                         |

Las alertas **no** son variables de la aplicación y no hay que confundirlas con `GREENAPI_*` (las de arriba, que usa la aplicación para mandar los avisos de citas con el número de la instalación): `GREEN_API_*`, `ALERTA_CHAT_ID`, `VIGIA_URL` y `VIGIA_TOKEN` viven en `/etc/citaagil/alertas.env`, y las usan `alerta.sh` y `healthcheck.sh`; `vigia.php` lee su propio `vigia.ini` en el hosting. La aplicación no manda alertas y no tiene webhook.

Variables de la instalación con Compose (las lee `docker-compose.yml`, no la aplicación): `CITAAGIL_IMAGE` (imagen y versión), `WEB_PORT` (puerto local de `web`), `POSTGRES_USER`, `POSTGRES_PASSWORD` y `POSTGRES_DB` (la base del perfil `prod`) y `COMPOSE_PROJECT_NAME` (la agrega `install.sh`). Variables de desarrollo y pruebas: `TEST_DATABASE_URL` (base de las pruebas con PostgreSQL) y `OPERATOR` (nombre del operador para el CLI).

Con `APP_MODE` en `rehearsal`, la configuración fuerza `WHATSAPP_PROVIDER` a `fake` y descarta `SMTP_URL`, aunque el `.env` los defina. El plan se valida igual: sin las tres variables, o si no cuadran, el proceso no arranca.

`src/lib/plan.ts` es quien responde, ya con el entorno validado, qué áreas están encendidas y si cabe otro salón o usuario.

| Plan                     | `MAX_VENUES` | `MAX_USERS` |
| ------------------------ | -----------: | ----------: |
| `starter`                |            1 |           3 |
| `plus`                   |            3 |           8 |
| `max`                    |            5 |          20 |
| `max` con n pasos, n ≥ 1 |        5 + n |     20 + 6n |

El ejemplo local y `.env.example` traen Max 5/20. Siete salones son `PLAN=max`, `MAX_VENUES=7`, `MAX_USERS=32`. Plus con 10 usuarios no arranca. `MAX_VENUES` por debajo de 5 con `PLAN=max` tampoco.

## Migraciones y datos

- La entrega V9 trae una sola migración: `20261103193000_restore_cancel_reason`, que amplía el CHECK de `cancel_reason` con `RESTORED` para que `post-restore` pueda cancelar los avisos así.
- Se aplican con `pnpm db:deploy` (`prisma migrate deploy`). `install.sh`, `restore.sh` y `upgrade-remote.sh` lo hacen por ti. En desarrollo: `pnpm db:migrate` crea una migración y `pnpm db:reset` reinicia la base.
- Una migración por tarea, solo hacia adelante, y compatible con la versión anterior durante la ventana. Ver [regla de migraciones](#regla-de-migraciones) y [datos](datos.md).
- No se editan migraciones ya aplicadas.
- El volcado de la base incluye el esquema `pgboss`, las tablas de autenticación y las secuencias de folios.

## Semilla y vaciado locales

Herramienta de **desarrollo**, no de producto: deja la instalación local casi nueva o la llena con datos sintéticos relativos al día de la corrida. No es el onboarding (V8) ni la instalación demo (que quedó fuera de V9). El código vive en `src/seed/` (entra en la imagen para que la CI lo use); las entradas son `scripts/dev/seed-local.ts` y `scripts/dev/wipe-local.ts`, y el diseño está en el [spec de semilla y vaciado](../superpowers/specs/2026-10-29-seed-dev-wipe-design.md).

```bash
SEED_PASSWORD='una frase de al menos 10' pnpm wipe:local
SEED_PASSWORD='una frase de al menos 10' pnpm seed:local -- --profile smoke
SEED_PASSWORD='una frase de al menos 10' pnpm seed:local -- --profile metrics --months 7 --seed 1
SEED_PASSWORD='una frase de al menos 10' pnpm seed:local -- --profile full
```

`wipe:local` es el mismo código que `--profile empty`. El perfil sin `--profile` no se elige por defecto: `seed:local` aborta para no llenar `metrics` por accidente.

| Perfil    | Qué deja                                                                                                                                      |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `empty`   | Instalación recién creada: empresa y un Propietario, que vuelve a entrar al asistente (`/empezar`). Cero clientes, eventos, salones y equipo. |
| `smoke`   | Base (dos salones, catálogo, Propietario, Administrador, dos Vendedores y el asistente hecho) más dos eventos futuros y una cita próxima.     |
| `metrics` | `smoke` más ~7 meses de historial (eventos, abonos aceptados, gastos, comisiones) y la capa viva: apartados y una transferencia por revisar.  |
| `full`    | `metrics` más un cotizado abandonado, una transferencia aceptada y una cita con su aviso enviado por el proveedor simulado.                   |

| Flag                       | Efecto                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------ |
| `--profile <perfil>`       | Obligatorio en `seed:local`: `empty`, `smoke`, `metrics` o `full`.                               |
| `--months <N>`             | Meses de historial hacia atrás (por defecto 7). Solo afecta a `metrics` y `full`.                |
| `--seed <entero>`          | Semilla del generador: misma semilla, misma forma de los datos (los identificadores sí cambian). |
| `--no-wipe`                | Omite el vaciado previo. Excepcional, para recuperar una corrida; no borra ni reinicia nada.     |
| `--i-know-this-is-staging` | Obligatorio para correr en staging (`APP_MODE=rehearsal`).                                       |

Variables: `SEED_PASSWORD` (10 caracteres o más) fija la contraseña del Propietario y del equipo sembrado; `SEED_OWNER_EMAIL` elige al Propietario a conservar cuando hay más de uno. Ninguna se guarda en el repositorio.

**Guardias.** La corrida solo procede con `APP_MODE=dev` y una base llamada `citaagil_dev`. En staging (`APP_MODE=rehearsal`) exige `--i-know-this-is-staging`; sin él aborta antes de tocar la base. Cualquier otro modo o base desconocida aborta siempre: nunca se ejecuta contra producción.

**Qué conserva el vaciado.** Solo la fila de empresa (nombre, datos fiscales, logo, color, tema y zona horaria) y un Propietario; la instalación queda como recién creada. Trunca todas las tablas de la base salvo una lista corta de excepciones en `src/seed/wipe.ts` (migraciones, plantillas, empresa, configuración, usuarios y latido del worker), así que una tabla nueva se vacía sola; eso incluye auditoría y sesiones, por lo que hay que volver a iniciar sesión. Borra las marcas del asistente y el bloqueo de la zona horaria, recrea las políticas con los valores de fábrica del schema y regresa las plantillas de WhatsApp a sus textos de origen. Los perfiles con datos vuelven a marcar el asistente como hecho, con las políticas de fábrica, y el historial bloquea la zona como lo haría el primer apartado.

**Fechas y densidad.** Todo el historial es relativo a la fecha de la corrida en la zona de la empresa; el mes en curso solo usa los días ya vividos. La curva de temporada y los perfiles están en el código de `src/seed/`; un `--seed` fijo reproduce la misma forma (conteos y patrones), no los mismos identificadores. Al terminar, la corrida comprueba conteos mínimos y falla si el perfil quedó incompleto.

## Recuperar el acceso

Sin correo configurado, el acceso se recupera desde el CLI: `reset-access` imprime un enlace de un solo uso de 30 minutos. Ver [trabajos](trabajos.md#comandos-del-cli).

**Correo bloqueado por intentos.** Además del límite por IP, `web` corta un correo tras 10 fallos en 15 minutos, aunque después llegue la contraseña buena ([ACC-RN-10](../funciones/acceso-y-equipo.md#reglas)). El conteo vive en memoria y reiniciar `web` lo borra. **Riesgo aceptado:** quien conozca un correo puede bloquearlo 15 minutos. El Propietario recupera el acceso con `enlace-propietario.sh` o con `pnpm cli reset-access`: guardar la contraseña nueva con ese enlace borra el bloqueo del correo.
