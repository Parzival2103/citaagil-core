# V9 — Versiones, actualizaciones controladas, alertas y respaldos — diseño

> **For agentic workers:** este documento fija cómo se publica una versión de Cita Ágil y cómo se actualiza cada instalación sin riesgo. También fija cómo se vigilan las instalaciones y cómo sus respaldos salen del VPS. Lo acordó el usuario sección por sección el 2026-11-03. Spec de producto: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` §10 (despliegue, respaldos y recuperación), CA-10, CA-24, R-10. Donde este diseño cambia el §10, el cambio queda en «Parche al spec», aprobado el 2026-11-04 y aplicado en la r12 del spec. El «parche 2026-11-08» de la §3 y del criterio 5 (avisos sin ruido: sin OK sueltos, un resumen diario, la instalación en la cabecera y gracia de 26 h para altas nuevas) lo aprobó el usuario el 2026-11-08; plan `docs/superpowers/plans/2026-11-08-avisos-sin-ruido-implementation.md`. No cambia el spec de producto: su §10 no fija los avisos de recuperación.

**Goal:** Después de que un cliente tenga su versión, seguir publicando versiones nuevas y actualizar a cada cliente cuando el operador lo decida. Si una actualización falla antes de reabrir, la instalación vuelve sola a la versión anterior. El operador se entera por WhatsApp de cualquier falla, aunque se caiga el VPS entero. Los respaldos de cada cliente viven también fuera del VPS, cifrados, y se ensaya restaurarlos cada mes.

**Architecture:**
- **Scripts de bash** en `scripts/ops/`: mueven contenedores, respaldos y archivos. El operador los lanza desde su Mac, y entran por ssh al VPS.
- **Comandos de `pnpm cli` dentro de la imagen:** todo lo que necesita entender la base (`smoke`, `check`, `verify-restore`, `post-restore`). Así cada versión trae los suyos.
- **La imagen se construye en GitHub Actions** y se publica en `ghcr.io`. El VPS solo la descarga.
- **La app gana un solo comportamiento nuevo:** el modo mantenimiento en `src/proxy.ts`.
- **Las alertas salen por Green API**, que no depende del VPS. Un vigilante en el hosting del operador (`vigia.php`) cubre la caída del VPS.

**Tech Stack:** El de V0–V8, más:
- Bash con `flock`, `curl` y `rclone`. `rclone` va en el host, no en la imagen.
- GitHub Actions con `docker/build-push-action` y `ghcr.io`.
- PHP 7.4+ sin dependencias, en el hosting.
- Sin dependencias npm nuevas.

## Decisiones (usuario, 2026-11-03)

1. **La demo sale de V9.** `demo.citaagil.com`, `seed-demo` y `reset-demo` no entran. El usuario prefiere más adelante demos por cliente (`<salon>.citaagil.com`), cada una como otra instalación con `APP_MODE=rehearsal` y la semilla. D-22 sigue vigente; su ajuste («una demo» → «demos por cliente») se hará con esa entrega.
2. **Cada cliente se actualiza por separado,** cuando el operador decide, y queda fijo en su versión. Puede haber clientes en versiones distintas.
3. **La imagen se construye en GitHub** y se publica en `ghcr.io/parzival2103/citaagil`. El VPS solo descarga. Staging sigue el mismo camino.
4. **Semver con regla propia** `MAYOR.MENOR.PARCHE`:
   - **PARCHE:** arreglos sin migración.
   - **MENOR:** funciones nuevas o cualquier migración.
   - **MAYOR:** la actualización pide un paso manual del operador; por ejemplo, una variable obligatoria nueva en el `.env`.
   - La primera versión para un cliente es `1.0.0`.
5. **La actualización se lanza desde la Mac** del operador y corre en el servidor separada de la sesión ssh, con bitácora.
6. **Alertas por WhatsApp con Green API directo.**
   - Lebytek es un wrapper de Green API y corre en el mismo VPS, así que no sirve para avisar de la caída del VPS. Lebytek emite la instancia.
   - Green API es **solo para las alertas del operador**. Los avisos de la app a vendedores y clientes siguen con su adaptador. Probarlos con una instancia real es un plan aparte.
7. **Los respaldos fuera del VPS entran en V9.** Van al hosting regular del operador (sin root, solo cronjobs) por SFTP o FTP, empujados desde el VPS.
8. **La prueba de humo no usa una cuenta de operador con acceso web.** El spec la pide («login de prueba del operador»), pero también prohíbe las cuentas de servicio con login web. Se sustituye por `cli smoke` y la página de entrada.

## 1. Versiones y publicación

**`CHANGELOG.md`** (nuevo, en la raíz): una sección `## X.Y.Z — AAAA-MM-DD` por versión. Lleva tres apartados: «Para el operador» (pasos manuales, si es MAYOR), «Cambios» y «Migraciones».

**`scripts/ops/release.sh X.Y.Z`** (Mac):
1. Exige estar en `main`, con el árbol limpio y al día con `origin/main`.
2. Exige que `CHANGELOG.md` tenga `## X.Y.Z` y que `X.Y.Z` sea mayor que la última etiqueta `v*`.
3. **Regla del semver** (`scripts/ops/semver-rule.mjs`, función pura con prueba):
   - si `git diff <etiqueta anterior>..HEAD -- prisma/migrations` agrega una carpeta y solo subió PARCHE, se detiene;
   - si `scripts/ops/.env.template` ganó una variable sin valor por defecto y no subió MAYOR, también se detiene.
4. Crea la etiqueta anotada `vX.Y.Z` y la sube. No construye nada.

**GitHub Actions** (`.github/workflows/imagen.yml`, nuevo):
- **Con una etiqueta `v*`:** construye con `APP_VERSION=X.Y.Z` y publica `ghcr.io/parzival2103/citaagil:X.Y.Z`. Si esa etiqueta ya existe en el registro, falla: una versión no se reescribe.
- **Con un push a `main`,** después de que pase `ci.yml`: publica `ghcr.io/parzival2103/citaagil:main-<sha7>`. Es la imagen de staging.
- **Permisos:** `packages: write` solo en este workflow. El paquete es privado.

**El VPS** tiene `docker login ghcr.io` con un token de solo lectura (`read:packages`). Se hace una vez y se documenta en el procedimiento.

**Instalaciones:**
- Cada cliente vive en `/srv/citaagil/<cliente>/`, con su `docker-compose.yml`, su `.env` (`CITAAGIL_IMAGE=ghcr.io/…:X.Y.Z`, `APP_VERSION=X.Y.Z`) y las carpetas `backups/`, `upgrades/` y `.ops.lock`.
- Staging se queda en `/docker/staging-citaagil`.
- `install.sh` acepta la imagen del registro. Hoy ya recibe `<imagen:version>`.

**`scripts/ops/versiones.sh --host <alias>`** (Mac): por cada instalación encontrada (cada carpeta de `/srv/citaagil/*` con `.env`, más staging), muestra:
- versión y última migración, según `/api/health`;
- si está en mantenimiento;
- fecha del último respaldo local y de la última subida al hosting;
- estado: sano o falla.

Lo lee de las instalaciones mismas. No hay una lista aparte que mantener.

**`deploy-staging.sh`:** deja de construir en el VPS. Descarga `main-<sha7>` y llama la misma actualización con ventana que un cliente (§2), con `--forzar`, porque una versión `main-*` no se compara como semver. Pierde los pasos de `git archive`, `docker build` y el rotado de `src/`. Así cada deploy a staging ejercita la ventana, la prueba de humo y la vuelta atrás.

## 2. Actualización con ventana de mantenimiento (CA-24)

**Scripts del servidor.** Los scripts que corren en el VPS viven en `/opt/citaagil/ops/scripts/ops/`, con la misma estructura de carpetas que el repo, para que `install.sh` y `restore.sh` encuentren `docker-compose.yml`. Son `upgrade-remote.sh`, `backup.sh`, `restore.sh`, `healthcheck.sh`, `alerta.sh`, `ensayo-remote.sh` y `lib/`. Están escritos en bash con GNU coreutils: el VPS no necesita Node.
- `scripts/ops/subir-ops.sh --host <alias>` (Mac) los copia desde el repo e instala la crontab de root: healthcheck cada 5 min, respaldo diario escalonado y ensayo mensual.
- Las líneas de cron del VPS y del hosting también quedan escritas en `docs/tecnica/operacion.md`.

**`scripts/ops/upgrade.sh --host <alias> <cliente> <versión>`** (Mac):
1. Llama `subir-ops.sh`, para que el servidor corra la misma versión de los scripts que tu repo.
2. Arranca `/opt/citaagil/ops/upgrade-remote.sh` con `setsid nohup`, con bitácora en `/srv/citaagil/<cliente>/upgrades/<UTC>-<versión>.log`.
3. Muestra la bitácora en vivo hasta la línea final `RESULTADO: …`.
4. `--seguir <cliente>` se reengancha a la última bitácora.
5. El código de salida refleja `RESULTADO`.

**`upgrade-remote.sh`**: todo bajo `flock` de `.ops.lock`, el mismo candado que usa `backup.sh`.

**Previo (no cambia nada):**
- `/api/health` responde `ok`.
- La versión pedida es mayor que la actual, salvo `--forzar`.
- Hay disco libre de al menos el doble del tamaño de la base.
- `docker pull` de la imagen nueva: se descarga **antes** de la ventana.
- Si algo falla, termina con `RESULTADO: sin cambios` y no avisa: lo ves en pantalla.

**Ventana:**
1. **Mantenimiento.** Se crea `/app/files/MAINTENANCE` en el volumen de archivos, compartido por `web` y `worker`.
2. **Worker en pausa:** `docker compose stop -t 60 worker`. El worker ya maneja `SIGTERM` con `boss.stop({ graceful: true })`.
3. **Respaldo de la ventana:** `backup.sh` a `backups/pre-<versión>-<UTC>/`.
   - Se verifica con `pg_restore --list`.
   - Se guardan los de las dos últimas actualizaciones.
4. **Migraciones:** `docker compose run --rm --no-deps web pnpm prisma migrate deploy`, con la imagen nueva. Mientras tanto, el `web` viejo sigue sirviendo consultas.
5. **Cambio de imagen.**
   - Se copia `.env` a `.env.<versión anterior>.bak`.
   - Se fijan `CITAAGIL_IMAGE` y `APP_VERSION`.
   - Se levantan `web` y `worker` con `docker compose up -d web worker`.
6. **Prueba de humo**, con hasta 90 s para que todo responda:
   - `/api/health`: `version` es la nueva; `migration` es la última que trae la imagen; `db` ok; latido del worker de menos de 60 s.
   - `GET /login` responde 200.
   - `docker compose exec -T web pnpm cli smoke` termina en 0: lee empresa y configuración, comprueba que las tablas de autenticación respondan y lee un evento, si hay alguno.
7. **Reabrir.** Se borra `MAINTENANCE`, se escribe `RESULTADO: actualizado a X.Y.Z en N min` y se avisa por WhatsApp.

**Fallas:**
- **En los pasos 4 a 6 (antes de reabrir), vuelta atrás automática:**
  1. se detienen `web` y `worker`;
  2. se restaura la base desde el respaldo del paso 3, con el mismo método que `restore.sh`: base temporal y renombrado;
  3. se regresa el `.env` anterior;
  4. se levantan `web` y `worker`, con la prueba de humo de la versión anterior;
  5. se borra `MAINTENANCE`.

  Los archivos no se tocan, porque nadie escribió durante la ventana. Termina con `RESULTADO: falló, de vuelta en <anterior>` y avisa.
- **La vuelta atrás también falla:** `MAINTENANCE` **se queda**, para que nadie escriba sobre algo a medias. Termina con `RESULTADO: falló y no se pudo volver` y manda un aviso urgente con la ruta de la bitácora.
- **Después de reabrir:** no hay vuelta atrás automática, porque ya hubo escrituras. El procedimiento de conciliación queda en `docs/tecnica/operacion.md`: cómo regresar la imagen sin bajar la base, y cuándo restaurar perdiendo escrituras.

**La app durante la ventana** (`src/proxy.ts`):
- **Qué se bloquea.** Si existe `${FILES_DIR}/MAINTENANCE`, toda petición que no sea `GET` ni `HEAD` recibe `503`, con cuerpo `{"code":"MAINTENANCE"}` y `Retry-After: 120`. Eso incluye las Server Actions, la subida de comprobantes y el inicio de sesión.
- **Qué pasa.** `GET`, `HEAD` y `/api/health` pasan.
- **Lectura del archivo.** Su existencia se consulta como máximo una vez cada 2 s por proceso.
- **`/api/health`** agrega `maintenance: true|false`.
- **El aviso.** El layout de la app y el de `/empezar` muestran arriba: «Estamos actualizando Cita Ágil. Puedes consultar, pero no guardar cambios. Vuelve en unos minutos.» Usa tokens semánticos, con texto además de color.
- **Los formularios.** Cuando un envío falla, `useSubmit` y los demás `catch` que hoy dicen «Revisa tu conexión» preguntan a `/api/health`. Si está en mantenimiento, muestran «Estamos actualizando Cita Ágil. Inténtalo en unos minutos.». La subida de comprobantes reconoce el 503 directamente. Los formularios con `useActionState` (`withToast` y `withSubmitFailure`) devuelven el mismo mensaje como error del formulario y conservan lo escrito; `error.tsx` lo muestra solo si algo más falla al pintar.
- **El worker** no lee `MAINTENANCE`: está detenido durante la ventana.

**Regla de migraciones** (ya está en §10 del spec; aquí se vuelve verificable): una migración solo **agrega** (expand). La versión anterior tiene que seguir funcionando sobre el esquema nuevo, porque sigue sirviendo consultas en el paso 4. Borrar o renombrar (contract) va en una versión MENOR posterior. `docs/tecnica/operacion.md` lo explica con un ejemplo, y la plantilla de PR lo pregunta.

## 3. Alertas y vigilancia

**`scripts/ops/alerta.sh "<texto>"`**: es la única vía de alerta.
- Lee `/etc/citaagil/alertas.env` (root, 600): `GREEN_API_URL`, `GREEN_API_INSTANCE`, `GREEN_API_TOKEN` y `ALERTA_CHAT_ID` (un número `521…@c.us` o un grupo `…@g.us`).
- Hace `POST {GREEN_API_URL}/waInstance{INSTANCE}/sendMessage/{TOKEN}` con `{chatId, message}`.
- Reintenta 3 veces (5 s, 30 s y 120 s).
- Si no sale, lo deja en `/var/log/citaagil/alertas.log`.
- Con `ALERTA_ARCHIVO=<ruta>`, escribe en ese archivo en lugar de llamar a Green API. Lo usan las pruebas.
- El texto empieza con `[Cita Ágil]`, la instalación y una etiqueta (`FALLA`, `ACTUALIZADO`, `URGENTE`, `ALTA`, `DOMINIO`, `ENSAYO`). Los avisos de staging llevan `staging`.
- **Parche 2026-11-08 (avisos sin ruido):** los avisos de una verificación (healthcheck, vigía y fallas de `backup.sh`) ponen la instalación en la cabecera, con su dominio: `[Cita Ágil · prueba · vns.citaagil.com] FALLA: la última subida al hosting tiene más de 26 h`. Con `ALERTA_QUIEN=<texto>`, `alerta.sh` arma esa cabecera; sin él, sigue con `[Cita Ágil]`.

**`scripts/ops/healthcheck.sh`** (VPS, cron cada 5 min): revisa cada instalación de `/srv/citaagil/*`, más staging.

- **Cada 5 min:**
  - `/api/health` con `db` ok y latido del worker de menos de 5 min;
  - más de 15 % de disco libre;
  - mantenimiento por menos de 30 min. Más de eso significa que una actualización se colgó.
- **Cada 15 min:** `docker compose exec -T web pnpm cli check --json`, que revisa:
  - `reminders.dlq` sin trabajos;
  - ningún mensaje `UNCERTAIN` con más de 24 h;
  - ningún `IssuedDocument` en `FAILED` o `MISSING`;
  - último respaldo local de menos de 26 h y última subida al hosting de menos de 26 h. Los marcadores los escribe `backup.sh`.
- **Sin ruido** (parche 2026-11-08): el estado de cada verificación se guarda en `/var/lib/citaagil/estado/<instalación>.<verificación>`. Se avisa al pasar a falla y se recuerda cada 2 h mientras siga. **Al recuperarse no se manda nada:** la recuperación se anota en `recuperadas.log` (clave, desde y hasta) y llega en el resumen diario del vigía. Que dejen de llegar los recordatorios es la señal de que se recuperó.
- **Instalación nueva** (parche 2026-11-08): `install.sh` escribe `backups/INSTALADA`. Mientras no haya marcador de respaldo y la instalación tenga menos de 26 h, las verificaciones de respaldo local y de subida no fallan. Sin `INSTALADA` (instalaciones anteriores), no hay gracia.
- **Latido:** al terminar, hace `GET {VIGIA_URL}?latido=<token>` al vigía del hosting. Desde el parche 2026-11-08 el latido lleva también las fallas abiertas del VPS y las recuperaciones de las últimas 24 h (`&fallas=…&recuperadas=…`, solo claves y horas, sin datos de clientes), para que el resumen diario sea uno solo.

**`scripts/ops/hosting/vigia.php`** (hosting, cron cada 5 min con `php vigia.php`): es un solo archivo PHP, sin dependencias, configurado con `vigia.ini`. El `.ini` lleva las URLs de las instalaciones, los datos de Green API, el token del latido y la ruta de los respaldos.

- **Desde fuera,** consulta `https://<dominio>/api/health` de cada instalación:
  - avisa tras **dos fallas seguidas**;
  - si fallan todas a la vez, manda un solo mensaje: «el VPS no responde»;
  - avisa si el certificado TLS vence en menos de 14 días.
- **Latido:** responde a `?latido=<token>` guardando la hora. Si pasan 15 min sin latido, avisa que el vigilante del VPS dejó de correr.
- **Respaldos:** comprueba en su propio disco que cada cliente tenga un dump de menos de 26 h. Desde el parche 2026-11-08, una instalación que el vigía ve por primera vez tiene 26 h de gracia mientras no tenga ningún dump.
- **Sin aviso al recuperarse** (parche 2026-11-08), igual que el healthcheck: la recuperación se anota y sale en el resumen.
- **Resumen diario a las 8:00** (zona del operador): instalaciones sanas y respaldos al día. Si el resumen no llega, el canal de alertas tiene un problema. Desde el parche 2026-11-08 es el **único aviso de OK del día**: junta las fallas abiertas del vigía y las del VPS (del último latido) y las recuperaciones de las últimas 24 h de los dos, cada una con su instalación y su hora.
- **Estado y escritura:** el estado vive en `vigia-estado.json`, junto al script. No escribe fuera de su carpeta.

**`ALERT_WEBHOOK_URL`** del `.env` de la app deja de usarse: la app no manda alertas. Se quita de la validación de configuración y de `.env.template` (parche al spec).

## 4. Respaldos fuera del VPS y ensayo de restauración (CA-10)

**`scripts/ops/backup.sh <cliente>`** (VPS, cron diario de madrugada, escalonado por cliente; bajo `flock` de `.ops.lock`):
1. Primero el **dump**: `pg_dump -Fc` a `backups/diarios/db-<UTC>.dump`, verificado con `pg_restore --list`.
2. Luego los **archivos:** `files-<UTC>.tgz` local.
3. En local se conservan 3 diarios, más los respaldos de las dos últimas actualizaciones.
4. Se escribe el marcador `backups/ULTIMO_LOCAL`.
5. **Subida al hosting** con `rclone`. La configuración vive en `/etc/citaagil/rclone.conf` (root, 600): un remoto `hosting` (SFTP o FTP, lo que dé el hosting) envuelto en un remoto `cifrado` de tipo `crypt`, con `filename_encryption = off`.
   - **Base:** el dump va a `cifrado:<cliente>/diarios/`; los domingos, también a `cifrado:<cliente>/semanales/`.
   - **Archivos:** `rclone copy` del volumen de archivos a `cifrado:<cliente>/archivos/`. Es un espejo que solo crece, porque los archivos son inmutables y nunca se borran en el destino. Se sube **después** del dump, así que todo documento del dump tiene su archivo.
   - **Retención** en el hosting: 14 diarios y 8 semanales. Se borra desde el VPS, con la lista ordenada por nombre (función `sobrantes` de `scripts/ops/lib/comun.sh`, con prueba de shell).
   - **Verificación:** `rclone check --one-way` del dump subido. Si pasa, se escribe `backups/ULTIMA_SUBIDA`. Si falla, alerta.
6. **La contraseña de `crypt`** se guarda también en el gestor de contraseñas del operador. Sin ella, los respaldos del hosting no se pueden abrir. El procedimiento lo dice en rojo.

**`scripts/ops/ensayo-restauracion.sh --host <alias> <cliente> [fecha]`** (Mac, o cron mensual en el VPS escalonado por cliente):
1. Baja desde el **hosting** el dump de la fecha (por defecto el más reciente) y el espejo de archivos.
2. Crea la instalación temporal `/srv/citaagil/_ensayo-<cliente>/` con `install.sh`, la misma imagen del cliente, `APP_MODE=rehearsal` y un puerto interno libre. No tiene dominio.
3. Corre `restore.sh` y luego `cli verify-restore --expect-migration <la del cliente>`.
4. Mide la duración total, la anota en `/var/log/citaagil/ensayos.log` y avisa: «Ensayo villa-aurora: bien, 7 min (meta 2 h)».
5. Si `verify-restore` falla o la duración pasa de 2 h, avisa `FALLA`.
6. Al final, `docker compose down -v` y borra la carpeta temporal.

**`cli verify-restore`** gana lo que el §10 dejó para V9:
- `--expect-migration` coincide con la última aplicada;
- el `contentHash` de cada `IssuedDocument READY` coincide con su archivo;
- existe un Propietario activo con credencial de contraseña;
- se puede leer un evento con su saldo, si hay alguno.

Sale en JSON con `ok` y el detalle de cada verificación.

**`cli post-restore --backup-at <ISO>`** (restauración real tras un desastre, como dice el §10):
- cancela los `OutboundMessage PENDING` con `scheduledFor < now` (`cancelReason=RESTORED`);
- purga los trabajos `reminders.send` anteriores al punto de respaldo;
- lista los mensajes `ACCEPTED/SENT` del intervalo perdido, para revisarlos a mano.

El procedimiento de desastre va en `docs/tecnica/operacion.md`: instalación nueva, `restore.sh` desde el hosting, `post-restore` y revisión.

## 5. Pruebas

**CI** (`ci.yml`, con Compose, en cada PR):
- **`ci-smoke.sh` ampliado.** Pasos: instala, crea el Propietario, siembra con el perfil `smoke` (`runSeed`), respalda, restaura en otra instalación y corre `verify-restore` completo. Afirma `ok: true` y que fallaría con un PDF alterado.
- **`ci-upgrade.sh` nuevo.** Construye dos imágenes extra solo para la prueba: una con una migración inofensiva y otra con una migración que falla (`SELECT 1/0`).
  1. **Actualización buena:**
     - durante la ventana, un `POST` recibe 503 con `MAINTENANCE` y un `GET` responde 200;
     - al final, la versión y la migración son las nuevas, los conteos no cambian y `MAINTENANCE` no existe.
  2. **Falla antes de reabrir:** sale con código distinto de 0, la versión anterior queda en `/api/health`, los conteos son iguales, `MAINTENANCE` no existe y hay alerta `FALLA` en `ALERTA_ARCHIVO`.
  3. **Falla después de reabrir** (`UPGRADE_SIMULAR_FALLA=despues`): no se restaura y hay alerta de conciliación.
- **Unitarias:**
  - `proxy` con y sin `MAINTENANCE`;
  - el mensaje de 503 en `useSubmit`;
  - `semver-rule.mjs` (con `node --test`) y la retención y el «sin ruido» (pruebas de shell en `scripts/ops/tests/`);
  - el texto del aviso.
- **Con BD:**
  - `cli check`: DLQ, inciertos y documentos;
  - `verify-restore`: hash alterado falla y migración distinta falla;
  - `post-restore`: cancela los pendientes del intervalo y no toca los posteriores.
- **De forma:** `shellcheck` sobre `scripts/ops/*.sh`; `php -l scripts/ops/hosting/vigia.php` y una corrida de `vigia.php --prueba` con un `.ini` de ejemplo y URLs falsas.

**A mano, una vez, antes del primer cliente** (se registra en `docs/status.md`):
1. `release.sh 1.0.0`: la imagen `1.0.0` aparece en `ghcr.io`, y el VPS la descarga con su token de solo lectura.
2. Deploy de staging por el camino nuevo. En el teléfono, durante la ventana: el aviso arriba, y guardar dice «Estamos actualizando».
3. Detener a propósito el `web` de staging: llega por WhatsApp la `FALLA` y luego el `OK`.
4. `vigia.php` en el hosting:
   - recibe el latido;
   - avisa al quitar el cron del VPS;
   - avisa «el VPS no responde» con URLs falsas;
   - manda el resumen de las 8:00.
5. Llega el primer respaldo cifrado al hosting: el dump no se puede leer sin la contraseña.
6. Ensayo de restauración de staging desde el hosting, con su duración anotada.
7. La contraseña de `crypt` está en el gestor de contraseñas.

## 6. Alta de clientes y dominios (añadido el 2026-11-06, aprobado por el usuario)

- `alta-cliente.sh` (Mac) da de alta una instalación en un paso. Primero revisa sin cambiar nada: nombre, dominio, plan, puerto, RAM, disco, DNS e imagen. Después instala, crea al Propietario, publica el proxy y el certificado, comprueba el límite de 26 MB, agrega la URL a `vigia.ini`, comprueba la salud y avisa `ALTA`. Si algo falla, se vuelve a correr y sigue donde quedó; no deshace.
- **Puerto:** el primero desde 3100 en el que nadie escuche, que no sea el `WEB_PORT` de ninguna instalación (aunque esté apagada) y que no aparezca en un proxy de CloudPanel.
- **DNS:** antes de pedir un certificado, el registro A de cada dominio, consultado en 1.1.1.1 y 8.8.8.8, es solo la IPv4 del VPS. El AAAA está vacío o es la IPv6 del VPS. Vale igual para subdominios de `citaagil.com` y para dominios propios.
- **RAM:** se detiene si, después de sumar 410 MB, quedan menos de 1024 MB de `MemAvailable`, salvo con `--forzar-ram`. Avisa si el swap está usado en más del 50 %.
- **Propietario:** se crea con una contraseña aleatoria que nadie conoce. El operador recibe un enlace de un solo uso (`cli reset-access`, 30 min) para que el Propietario elija la suya. El enlace no va a bitácoras ni a alertas.
- **Un dominio canónico** por instalación (`APP_URL` = `BETTER_AUTH_URL`). Los demás son alias que responden 301 al canónico con la misma ruta. Nunca se sirve la app en dos dominios.
- `dominio-cliente.sh` cambia el canónico (el anterior queda como alias) o agrega un alias. Cambiar el canónico recrea `web` y `worker` (unos segundos sin servicio) y vuelve al `.env` anterior si la app no responde en el dominio nuevo. Todos vuelven a iniciar sesión una vez; los enlaces viejos siguen sirviendo por el 301.
- No contradice D-01: cada subdominio es su propia instalación, no un tenant.

## Criterios de aceptación

1. `release.sh` se niega a publicar un PARCHE que trae una migración y una versión que no está en `CHANGELOG.md`. Con una versión válida, la etiqueta produce `ghcr.io/…/citaagil:X.Y.Z`, y esa etiqueta no se puede reescribir.
2. `upgrade.sh` lanzado desde la Mac sigue corriendo si se corta la conexión, y `--seguir` muestra el resultado.
3. Durante la ventana, una mutación recibe 503 y la pantalla dice «Estamos actualizando…»; las consultas siguen. El respaldo se toma con el worker detenido, y `migrate deploy` corre antes de levantar la imagen nueva (CA-24).
4. Una migración que falla deja la instalación en la versión anterior, con los mismos datos y abierta. Una falla después de reabrir no restaura y avisa (CA-10).
5. La caída de una instalación, del worker o del VPS entero llega por WhatsApp en menos de 15 minutos, con la instalación y su dominio en la cabecera. Los avisos no se repiten más de una vez cada 2 h. La recuperación no manda mensaje: aparece en el resumen diario, que es el único OK del día (parche 2026-11-08). Una instalación recién dada de alta no avisa de respaldos en sus primeras 26 h.
6. Cada cliente tiene en el hosting un dump cifrado de menos de 26 h, 14 diarios, 8 semanales y su espejo de archivos.
7. El ensayo mensual restaura desde el hosting en una instalación `rehearsal`, pasa `verify-restore` completo (migración, `contentHash`, Propietario, evento) y anota la duración frente al RTO de 2 h (CA-10).
8. `versiones.sh` muestra en una tabla la versión, el estado y los respaldos de cada instalación del VPS.
9. Staging se despliega con la misma actualización con ventana que un cliente, y el VPS ya no construye imágenes.
10. `alta-cliente.sh --dry-run` no cambia nada y dice el puerto, la URL y por qué se detendría. Un dominio cuyo A no es el VPS, o que tiene un AAAA ajeno, se detiene antes de crear la instalación.
11. Un alta real deja `https://<dominio>/api/health` con la versión pedida, aceptando cuerpos de 26 MB en `/api/payment-proofs`, en `versiones.sh`, en `[instalaciones]` de `vigia.ini` y con un enlace de un solo uso para el Propietario. La contraseña no queda en el historial de ningún shell. Volver a correr el mismo comando no duplica nada ni repite el aviso `ALTA`.
12. `dominio-cliente.sh` cambia el canónico. El dominio anterior responde 301 al nuevo con la misma ruta, `vigia.ini` tiene la URL nueva y, si la app no responde en el dominio nuevo, el `.env` vuelve al anterior.

## Fuera de alcance

- La demo, `seed-demo`, `reset-demo` y las demos por cliente.
- El CRM de `app.citaagil.com`, o cualquier panel central de instalaciones (excluido en §2.3 del spec).
- Cambiar o probar con una instancia real los avisos de WhatsApp de la app (adaptador Lebytek o Green API). Va en un plan aparte.
- Un segundo VPS y actualizar varios clientes con un comando. El alta de un cliente y el cambio de dominio sí se automatizan (§6, añadido el 2026-11-06). La baja de un cliente sigue siendo manual.
- Rotar la contraseña de `crypt` o volver a cifrar respaldos viejos.
- Un Postgres compartido entre clientes. Hoy hay uno por instalación.

## Parche al spec (aprobado por el usuario el 2026-11-04; aplicado en r12)

En §10:
- **Instalación demo:** se agrega «Fuera de V9; se planeará como demos por cliente (`<salon>.citaagil.com`), cada una instalación `rehearsal` con la semilla».
- **Imagen única:** `ghcr.io/<org>/citaagil:<semver>` pasa a ser «construida por GitHub Actions al crear la etiqueta `vX.Y.Z`; `main-<sha>` para staging; semver con la regla de `docs/superpowers/specs/2026-11-03-v9-actualizaciones-controladas-design.md`».
- **Paso 7 de la actualización:** «login de prueba del operador» pasa a «`GET /login` y `cli smoke`, sin cuentas de servicio con login web».
- **Respaldos:** «Destino externo con `rclone` (O-05, diferible, V9)» pasa a «destino externo cifrado (`rclone crypt`) por SFTP o FTP en un hosting aparte; base diaria y semanal, y archivos como espejo que solo crece».
- **Supervisión:** las alertas van por Green API desde el host (`alerta.sh`), más un vigilante externo (`vigia.php`). Se quita `ALERT_WEBHOOK_URL` de la configuración de la app.

En §11.2, O-05 queda **cerrado en V9:** el hosting del operador, cifrado.

## Relación con otras entregas

| Entrega | Relación |
|---|---|
| Semilla (`2026-10-29-seed-dev-wipe-*`) | `ci-smoke.sh` siembra con `runSeed` (perfil `smoke`). La tarea que amplía `ci-smoke.sh` necesita la semilla en `main`. |
| Pulido móvil (`2026-11-03-pulido-movil-*`) | Se cruzan en `event-price-tab.tsx` y `event-data-tab.tsx` del detalle del evento. V9 solo cambia ahí el mensaje del `catch`. La tarea de V9 que los toca (Task 1) empieza con el pulido ya en `main`, o resuelve el cruce al integrar. |
| V0 | `install.sh`, `backup.sh`, `restore.sh`, `ci-smoke.sh` y `cli verify-restore` ya existen; V9 los amplía, no los reemplaza. |
| Avisos de la app con instancia real | Plan aparte. Comparte el proveedor (Green API) pero no el código: las alertas viven en `scripts/ops/`. |
