# Seguridad antes de la 1.0.0 — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: usa `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans` para ejecutar este plan tarea por tarea. Los pasos usan casillas (`- [ ]`). Lee primero `AGENTS.md`.

**Goal:** cerrar, antes de publicar la 1.0.0, los hallazgos Altos y Medios de la revisión de seguridad que se arreglan en el código, en el compose o en la plantilla del vhost. Así la primera versión que se vende ya trae los topes de recursos, y no hace falta una 2.0.0 por cambiar el compose justo después del lanzamiento. Los hallazgos del VPS (A1, A2 y la limpieza de A3) se hacen con el usuario en la Task 9.

**Architecture:** son cambios chicos en piezas que ya existen; no hay módulos nuevos.
- **Scripts de operación:** `umask` y permisos.
- **`docker-compose.yml`:** topes y `restart`.
- **`src/lib/auth.ts`:** IP real y un tope de intentos por correo.
- **`next.config.ts`:** cabeceras.
- **Subida de comprobantes:** píxeles, concurrencia y frecuencia.
- **`lib/alta.sh`:** tope de cuerpo en nginx.

**Tech Stack:** el de V9. Sin dependencias npm nuevas y sin migración de Prisma.

**Informe:** `docs/superpowers/plans/2026-11-06-revision-seguridad.md`, con los hallazgos A1–A4, M1–M6 y B1–B9. Spec de producto: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` §1.4 (restricciones), §10 «Seguridad» y «Actualización con ventana de mantenimiento», R-10, CA-10 y CA-24. **Decisión del usuario (2026-11-06):** estos arreglos entran antes de la 1.0.0. La 1.0.0 se publica cuando la consola del operador haga un alta de punta a punta, y los Bajos van en la 1.0.1, junto con los ~30 errores menores de QA.

## Alcance

| En este plan (antes de la 1.0.0) | Fuera, con su destino |
|---|---|
| A3 (permisos de respaldos en los scripts), A4 (topes de recursos), M1 (login), M2 (cabeceras), M3 (tope de cuerpo en nginx), M4 (imágenes), M5 (`restart` de `db`). Con el usuario, en el VPS: A1, A2 y la limpieza de A3. | B1–B9 → 1.0.1 · M6 (`apt upgrade` y reinicio) → ventana del VPS coordinada con los demás clientes, después de M5 · topes para agendrea, credikappa y kidslifeupmty → decisión del dueño del VPS |

## Global Constraints

- **Predecesor:** PR #26 (alta de clientes) en `main`. La Task 6 edita `scripts/ops/lib/alta.sh`. Las demás tareas no dependen de ese PR.
- **Rama** `cursor/seguridad`, desde `main` actualizado:

  ```bash
  git fetch origin && git worktree add .worktrees/seguridad -b cursor/seguridad origin/main
  ```
- **Cruces con otras ramas abiertas:**
  - **La consola, Tasks 6–10:** toca `subir-ops.sh` y `backup.sh`. Aquí el `umask` va en `lib/comun.sh` y en `install.sh`, no en `backup.sh`.
  - **`cursor/worker-sigterm`:** toca `Dockerfile` y `scripts/docker/entrypoint.sh`. Aquí no se tocan.

  Quien fusione después integra `main`.
- **Sin dependencias npm nuevas.** Sin migración de Prisma: los topes por correo y por usuario viven en memoria, porque hay un solo proceso `web` por instalación.
- **Next 16 no es el que conoces.** Antes de tocar `next.config.ts` o una ruta, lee la guía que corresponde en `node_modules/next/dist/docs/`. Antes de tocar `src/lib/auth.ts`, lee los tipos de Better Auth en `node_modules/better-auth`: `advanced.ipAddress` y `hooks.before`/`hooks.after`.
- **Español** en los mensajes al usuario. Un 429 dice cuándo volver a intentar.
- **Commits:** uno por tarea, locales, `fix|feat|docs(…): …`, terminados en `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Push, PR y todo lo que cambie el VPS, solo cuando el usuario lo pida.
- **No tocar** `../crmsalones`, `../villanovenasur`, ni los sitios de otros clientes del VPS.
- **Dueños de documentos:** el coordinador edita el spec, `docs/status.md`, `docs/decisions.md` y el plan maestro.

## File Map

| Archivo | Acción | Tarea |
|---|---|---|
| spec §10 «Seguridad», `docs/superpowers/specs/…` | Parche r14 | 1 |
| `scripts/ops/lib/comun.sh`, `scripts/ops/install.sh` | `umask 077`, carpetas en 700 | 2 |
| `scripts/ops/tests/permisos.test.sh` | Nuevo | 2 |
| `docker-compose.yml` | Topes de `web`, `worker` y `db`; `restart` en `db` | 3 |
| `scripts/ops/ci-smoke.sh` | Comprueba los topes con `docker inspect` | 3 |
| `src/lib/auth.ts`, `src/lib/login-throttle.ts` (nuevo) | IP por `x-real-ip`; tope por correo | 4 |
| `tests/unit/login-throttle.test.ts`, `tests/db/login-throttle.test.ts` | Nuevos | 4 |
| `next.config.ts`, `tests/unit/security-headers.test.ts` (nuevo) | Cabeceras | 5 |
| `scripts/ops/lib/alta.sh`, `scripts/ops/tests/alta-vhost.test.sh` | `client_max_body_size` en el vhost | 6 |
| `src/modules/payments/proof-image.ts`, `src/app/api/payment-proofs/route.ts`, `src/lib/limits.ts` (nuevo) | Píxeles, semáforo, tope por usuario | 7 |
| `tests/unit/limits.test.ts`, pruebas de comprobantes existentes | Nuevas o ajustadas | 7 |
| `docs/tecnica/operacion.md`, `docs/tecnica/*` que describan login, subidas y compose, `CHANGELOG.md` | Documentación | 8 |

---

### Task 1: Contrato (coordinador)

**Hecha por el coordinador:** el usuario aprobó el texto el 2026-11-06 y quedó aplicado en la r14.

- [x] **Step 1:** en §10, reemplazar la viñeta **Seguridad** por:

  > - **Seguridad:**
  >   - sesiones Better Auth en BD con cookies `Secure/HttpOnly/SameSite=Lax`;
  >   - rate limit en login y en enlaces de recuperación por la IP real (`X-Real-IP`, que pone el proxy), más un tope de 10 fallos en 15 min por correo;
  >   - cabeceras `Strict-Transport-Security` (sin `includeSubDomains`), una CSP base (`frame-ancestors`, `object-src`, `base-uri`, `form-action`) y `Permissions-Policy`, sin `X-Powered-By`;
  >   - cuerpos de 2 MB en el proxy, salvo 26 MB en `/api/payment-proofs`;
  >   - imágenes de comprobante de hasta 50 MP, como mucho 2 a la vez y 20 subidas cada 10 min por usuario;
  >   - topes de memoria, CPU y procesos por contenedor en el compose, y `restart: unless-stopped` en los tres servicios, para que una instalación no tumbe a las demás;
  >   - respaldos y carpetas de instalación solo para root (`umask 077`);
  >   - secretos fuera del repo; descargas por `authorize`; sin criptografía propia.
  >
  >   Revisión del 2026-11-06 en `docs/superpowers/plans/2026-11-06-revision-seguridad.md`.
- [x] **Step 2:** fila r14 en el historial, que cite este plan y el informe. No agrega D-xx ni CA-xx.
- [x] **Step 3:** `pnpm docs:check`. Commit `docs(spec): seguridad antes de la 1.0.0 (r14)`.

---

### Task 2: Respaldos y carpetas solo para root (A3)

**Files:** Modify `scripts/ops/lib/comun.sh`, `scripts/ops/install.sh` · Create `scripts/ops/tests/permisos.test.sh`

- [ ] **Step 1: prueba que falla** (`scripts/ops/tests/permisos.test.sh`, en `bash:5`):
  1. Carga `lib/comun.sh` en un subshell, crea un archivo y una carpeta, y comprueba con `stat -c %a` que quedan en `600` y `700`.
  2. Corre `install.sh` contra un `$DIR` temporal, con `docker` y `curl` dobles en el `PATH` (como `install-puerto.test.sh`). Comprueba que `$DIR` queda en `700`, `.env` en `600` y `$DIR/backups` (se crea si no existe) en `700`.
  3. Con un `$DIR` que ya existía en `755`, vuelve a correr `install.sh`: queda en `700`.

  Esperado: falla.
- [ ] **Step 2:**
  - Al principio de `lib/comun.sh`, `umask 077`, con un comentario: «respaldos y estado solo para root (revisión de seguridad A3)». Todos los scripts del VPS que crean respaldos la cargan: `backup.sh`, `upgrade-remote.sh`, `restore.sh` y `ensayo-remote.sh`. Comprobar con `grep -L 'lib/comun.sh'` que ninguno se queda fuera, y si alguno no la carga, ponerle su propio `umask 077`.
  - En `install.sh`, `umask 077` después de `set -euo pipefail`; después de `mkdir -p "$DIR"`, `chmod 700 "$DIR"` y `mkdir -p "$DIR/backups" && chmod 700 "$DIR/backups"`.
  - Los volúmenes de Docker no se ven afectados: los archivos de `files` y `pgdata` los crean los contenedores.
- [ ] **Step 3:** la prueba pasa. `run.sh` completo en `bash:5` y `shellcheck` sin avisos. En particular, `backup-retencion.test.sh` y `alta-remote.test.sh` siguen en verde.
- [ ] **Step 4:** commit `fix(ops): respaldos y carpetas de instalación solo para root`.

---

### Task 3: Topes de recursos y `restart` de la base (A4, M5)

**Files:** Modify `docker-compose.yml`, `scripts/ops/ci-smoke.sh`

- [ ] **Step 1: medir picos en staging** con el usuario. Es solo lectura del VPS, más acciones normales en la app de staging. Mientras corre `docker stats --format '{{.Name}} {{.MemUsage}} {{.PIDs}}'` cada segundo, hacer en staging:
  - subir un comprobante JPEG de celular, de unos 12 MP;
  - emitir un contrato y un estado de cuenta;
  - exportar un CSV de 12 meses.

  Anotar en el reporte el pico de `web`, `worker` y `db`. Si el usuario no puede en este momento, usar los valores de abajo y medir en la Task 10.
- [ ] **Step 2: `docker-compose.yml`.** En `db`, `web` y `worker` (perfil `prod`, no en el `postgres` de desarrollo):

  ```yaml
    db:
      # …lo que ya tiene…
      restart: unless-stopped
      mem_limit: 512m
      memswap_limit: 512m
      pids_limit: 200
    web:
      # …
      mem_limit: 768m
      memswap_limit: 768m
      cpus: 1.0
      pids_limit: 256
      environment:
        NODE_OPTIONS: --max-old-space-size=512
    worker:
      # …
      mem_limit: 640m
      memswap_limit: 640m
      cpus: 1.0
      pids_limit: 128
      environment:
        NODE_OPTIONS: --max-old-space-size=448
  ```

  - **Ajuste por la medición:** cada `mem_limit` debe quedar al menos 1.5 veces sobre el pico medido. `--max-old-space-size` va a unos dos tercios del `mem_limit`, para que V8 recolecte antes de que el kernel mate el proceso.
  - **`environment` y `env_file`:** si el compose ya pone `NODE_OPTIONS` por `env_file`, gana `environment`. Comprobar que el `.env.template` no lo define.
  - **Un comentario arriba del bloque:** «topes por instalación: que una no tumbe a las demás ni a otros sitios del VPS (revisión de seguridad A4); ver `docs/tecnica/operacion.md` → Compose».
- [ ] **Step 3: `ci-smoke.sh`.** Después de levantar la instalación de prueba, comprobar con `docker inspect -f '{{.HostConfig.Memory}} {{.HostConfig.PidsLimit}} {{.HostConfig.RestartPolicy.Name}}'` que los tres servicios tienen un tope de memoria mayor que 0, un tope de PIDs mayor que 0 y `unless-stopped`. Si no, `FALLA` y salida distinta de 0.
- [ ] **Step 4:** `docker compose --profile prod config` sin errores. `ci-upgrade.sh` en local, si se puede (lo corre ops-smoke). El humo completo lo corre ops-smoke en el PR.
- [ ] **Step 5:** commit `fix(ops): topes de recursos por contenedor y restart de la base`.

**Nota:** `upgrade-remote.sh` no copia el compose a las instalaciones. Hoy solo existe staging y no hay clientes. En la Task 10, el coordinador copia el compose nuevo a staging con el usuario, en una ventana; desde la 1.0.0, cada alta ya trae el compose con topes.

---

### Task 4: Login con IP real y tope por correo (M1)

**Files:** Modify `src/lib/auth.ts` · Create `src/lib/login-throttle.ts`, `tests/unit/login-throttle.test.ts`, `tests/db/login-throttle.test.ts`

**Interfaces:**
- `createLoginThrottle({ max = 10, windowMs = 15 * 60_000, now = Date.now })` devuelve:
  - `blockedFor(email): number`, los ms que faltan, o 0;
  - `fail(email): void`;
  - `succeed(email): void`, que borra el conteo.
- El correo se normaliza (recortado y en minúsculas).
- El mapa poda las entradas vencidas en cada `fail`, para no crecer sin fin. Tope duro de 10 000 claves: al pasarlo, borra las más viejas.

- [ ] **Step 1: pruebas que fallan.**
  - `tests/unit/login-throttle.test.ts`, con `now` falso:
    - 9 fallos dejan pasar y el 10.º bloquea;
    - `blockedFor` da el tiempo restante y vuelve a 0 al vencer la ventana;
    - `succeed` borra el conteo;
    - `A@x.com` y ` a@x.com ` son la misma clave;
    - con 10 001 correos distintos el mapa no pasa de 10 000.
  - `tests/db/login-throttle.test.ts`, con un Propietario creado con `createOwner` y llamando a `auth.handler(new Request(…/api/auth/sign-in/email, …))`:
    - 10 intentos con contraseña mala;
    - el 11.º, **con la contraseña buena**, responde 429 con un mensaje en español que dice en cuántos minutos volver a intentar;
    - otro correo sigue entrando.

    El limitador por IP de Better Auth está apagado fuera de producción. Esta prueba ejercita solo el tope por correo, que debe valer en todos los modos salvo `APP_MODE=dev`, para que se pueda probar.
- [ ] **Step 2: `src/lib/auth.ts`:**
  - `advanced.ipAddress.ipAddressHeaders: ['x-real-ip']`. nginx lo sobrescribe con `$remote_addr`, y `web` solo escucha en `127.0.0.1`. Confirmar el nombre exacto de la opción en los tipos de Better Auth 1.7.
  - En `hooks.before`, para `/sign-in/email` con `ctx.request`: si `blockedFor(email) > 0`, lanzar `APIError('TOO_MANY_REQUESTS', { message: 'Demasiados intentos con este correo. Vuelve a intentar en N minutos.' })`.
  - En `hooks.after`, para la misma ruta: si la respuesta fue error de credenciales, `fail(email)`; si hubo sesión, `succeed(email)`. Leer en la documentación de Better Auth cómo se obtiene el resultado en `hooks.after`.
  - El limitador es un singleton del módulo: un solo proceso `web`.
- [ ] **Step 3:** las pruebas pasan, junto con `tests/db/auth*.test.ts` y el e2e de login. `pnpm typecheck` y `pnpm lint` en verde.
- [ ] **Step 4:** commit `fix(auth): IP real del proxy y tope de intentos por correo`.

**Riesgo aceptado (escribirlo en `docs/tecnica`):** quien conozca un correo puede bloquearlo 15 minutos. El Propietario siempre puede recuperar el acceso con `enlace-propietario.sh` o con `cli reset-access`.

---

### Task 5: Cabeceras de seguridad (M2)

**Files:** Modify `next.config.ts` · Create `tests/unit/security-headers.test.ts`

- [ ] **Step 1: prueba que falla.** Importa la config y llama a `await nextConfig.headers()`. Comprueba que:
  - hay una regla `source: '/:path*'` con `Strict-Transport-Security: max-age=31536000`, sin `includeSubDomains`;
  - la regla trae `Content-Security-Policy` con `frame-ancestors 'self'`, `object-src 'none'`, `base-uri 'self'` y `form-action 'self'`;
  - trae `Permissions-Policy: camera=(), microphone=(), geolocation=()` y `X-Content-Type-Options: nosniff`;
  - `nextConfig.poweredByHeader === false`;
  - la regla de `/sw.js` sigue igual.
- [ ] **Step 2: `next.config.ts`.** Agregar `poweredByHeader: false` y la regla. **Sin** `script-src` ni nonces en esta tarea: una CSP de scripts exige `proxy.ts` y revisar cada pantalla, y va aparte.
- [ ] **Step 3: revisión renderizada** en local, con `pnpm build && pnpm start` y el navegador integrado:
  - login, Inicio, un evento, subir un comprobante, ver un PDF y la exportación;
  - sin errores de CSP en la consola;
  - el service worker sigue registrándose.

  Anotar lo visto.
- [ ] **Step 4:** `pnpm test`, `typecheck`, `lint` y `build` en verde. Commit `fix(web): HSTS, CSP base y Permissions-Policy`.

---

### Task 6: Tope de cuerpo en el vhost de cada cliente (M3)

**Requisito:** PR #26 en `main`.

**Files:** Modify `scripts/ops/lib/alta.sh`, `scripts/ops/alta-remote.sh` (solo el paso que la llama), `scripts/ops/tests/alta-vhost.test.sh`

- [ ] **Step 1: prueba que falla**, en `alta-vhost.test.sh` y con la plantilla de vhost que ya usa esa prueba. Una función pura nueva, `vhost_limites < vhost`, devuelve el vhost con:
  - `client_max_body_size 2m;` en el `server` de 443, una sola vez;
  - un bloque nuevo, insertado antes de `location / {`:

    ```nginx
    location = /api/payment-proofs {
      client_max_body_size 26m;
      try_files $uri @reverse_proxy;
    }
    ```

  Aplicarla dos veces da lo mismo que una. Un vhost sin `location / {` sale con 3.
- [ ] **Step 2: `lib/alta.sh`:**
  - `vhost_limites`, la pura;
  - `asegurar_limites <dominio>`, con efecto. Usa el mismo patrón que `asegurar_redireccion`: respaldo del archivo y de la plantilla en `ALTA_VHOSTS_BAK`, cambio en el archivo y en el sqlite de CloudPanel, `nginx -t` (y vuelve atrás si falla) y `systemctl reload nginx`.

  En `alta-remote.sh` y `dominio-remote.sh`, llamarla después de `asegurar_certificado` del canónico y antes de `cuerpo_26mb_pasa`. Los alias redirigen y no la necesitan. Agregar los dobles a `tests/alta-dobles.sh`, y comprobar que `funciones-definidas.test.sh` la ve.
- [ ] **Step 3: comprobación con efecto.** Después de `cuerpo_26mb_pasa`, un `cuerpo_grande_rechazado <dominio>`: un POST de 3 MB a `/api/auth/sign-in/email` debe dar 413. Si no, `falla`.
- [ ] **Step 4:** suite de shell en `bash:5`, y `shellcheck` sin avisos. Commit `fix(ops): tope de cuerpo de 2 MB en el vhost, 26 MB solo para comprobantes`.

**Por qué 2 MB y no 1:** las Server Actions aceptan hasta 1 MB (el logo es de ≤ 1 MB más el resto del formulario). 2 MB deja ese margen y corta los 64 MB de hoy.

---

### Task 7: Imágenes de comprobante: píxeles, concurrencia y frecuencia (M4)

**Files:** Modify `src/modules/payments/proof-image.ts`, `src/app/api/payment-proofs/route.ts` · Create `src/lib/limits.ts`, `tests/unit/limits.test.ts` · Ajustar las pruebas de comprobantes existentes si hace falta

**Interfaces** (`src/lib/limits.ts`):
- `createSemaphore(n)` → `run<T>(fn: () => Promise<T>): Promise<T>`. Como mucho `n` a la vez; el resto espera en orden.
- `createUserRateLimit({ max, windowMs, now })` → `hit(userId): { ok: true } | { ok: false, retryAfterSec }`. Ventana deslizante, con poda y tope de claves igual que el de la Task 4.

- [ ] **Step 1: pruebas que fallan** (`tests/unit/limits.test.ts`):
  - con `n = 2`, una tercera tarea no empieza hasta que termina una;
  - un error en una tarea libera el lugar;
  - `hit` permite 20 en 10 min, rechaza la 21.ª con `retryAfterSec > 0` y vuelve a permitir al vencer;
  - usuarios distintos no se afectan.
- [ ] **Step 2:**
  - `proof-image.ts`: `limitInputPixels: 50_000_000`, y la llamada a `sharp` dentro de `compactSemaphore.run(...)`, con un semáforo de módulo de 2.
  - `route.ts`: después de `getCtx()` y antes de leer el cuerpo, `uploadLimit.hit(ctx.userId)`, con un tope de módulo de 20 cada 10 min. Si no pasa, 429 con `Retry-After` y el mensaje «Subiste muchos comprobantes seguidos. Vuelve a intentar en N minutos.».
  - Leer el archivo una sola vez: `file.arrayBuffer()` una vez, y pasar ese `Uint8Array`. Sin copias de más.
- [ ] **Step 3: prueba de la ruta** (en el archivo de pruebas de comprobantes que ya exista, o uno nuevo en `tests/db/`): la subida 21.ª de un mismo usuario da 429 sin leer el cuerpo. Una imagen de más de 50 MP, generada con `sharp` en la prueba, da el error de validación de siempre.
- [ ] **Step 4:** `pnpm test`, `pnpm test:db`, `typecheck`, `lint` y el e2e de comprobantes en verde. Commit `fix(pagos): tope de píxeles, concurrencia y frecuencia en comprobantes`.

---

### Task 8: Documentación

**Files:** `docs/tecnica/operacion.md` (secciones Compose, Proxy inverso, Alta de un cliente); el archivo de `docs/tecnica/` que describa la autenticación; `CHANGELOG.md`.

- [ ] **Step 1: `operacion.md`:**
  - **Compose:** los topes, cómo se ajustan y que el compose nuevo se copia a mano a las instalaciones que ya existían, en una ventana. Hoy solo es staging.
  - **Proxy inverso:** 2 MB, con 26 MB solo para `/api/payment-proofs`; lo pone el alta.
  - **Login:** el tope por correo y el riesgo aceptado de bloqueo.
- [ ] **Step 2: `CHANGELOG.md`**, en la 1.0.0 sin publicar:
  - en «Cambios»: cabeceras, tope por correo y límites de comprobantes;
  - en «Para el operador»: topes del compose, `restart` de la base, `umask` de los respaldos y tope de cuerpo del vhost.
- [ ] **Step 3:** `pnpm docs:check` y `prettier --check`. Commit `docs: seguridad antes de la 1.0.0`.

---

### Task 9: En el VPS, con el usuario (coordinador)

No es código. Cada paso se hace solo con el OK del usuario en el momento, porque afecta también a sus otros clientes del VPS.

- [x] **A1, CloudPanel:**
  1. El usuario activa 2FA para el admin en el panel.
  2. Se abre un túnel de prueba: `ssh -L 8443:127.0.0.1:8443 lebytek-vps` y luego `https://localhost:8443`, y se confirma que el usuario entra.
  3. Se quita la regla `8433:8443/tcp` de ufw. (2026-11-07: CloudPanel administra ufw desde su base; las reglas del 8443 se borraron en su pantalla de firewall, y el panel regeneró ufw.)
  4. Desde la Mac, `nc -z -w 3 2.24.197.198 8443` ya no conecta, por IPv4 ni por IPv6.
- [x] **A2, SSH:**
  1. El usuario confirma qué cuentas entran por SFTP con contraseña. (2026-11-07: ninguna; solo llaves para todas, sin `Match User`.)
  2. Se escribe `/etc/ssh/sshd_config.d/01-endurecer.conf` (no `90-`: sshd se queda con el primer valor que lee, y `50-cloud-init.conf` trae `PasswordAuthentication yes`) con `PermitRootLogin prohibit-password`, `PasswordAuthentication no`, `KbdInteractiveAuthentication no`, `X11Forwarding no` y `MaxAuthTries 3`. Las cuentas que necesiten contraseña van en un `Match User`.
  3. `sshd -t`, y `systemctl reload ssh` **con una segunda sesión ssh abierta**, para no quedarse fuera.
  4. Desde la Mac, `ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no root@…` es rechazado.
  5. fail2ban: `bantime = 1h` y `bantime.increment = true` en la jail `sshd`.
- [x] **A3, staging:**
  1. `chmod -R go-rwx /docker/staging-citaagil`.
  2. Con el OK del usuario, borrar los 23 `backup-pre-*.sql.gz`, los `src.prev-*` y los `build.log.*` viejos. Antes se listan y se muestran.
  3. `su -s /bin/sh citaagil-staging -c "test -r …"` sobre un dump da «no legible».
- [x] Registrar en `docs/status.md` cada comando corrido y su resultado.

---

### Task 10: Puerta, PR y staging

- [ ] **Step 1:** puerta completa en la rama:
  - `check:versions`, `typecheck`, `lint`, `test`, `test:db`, `build`, `test:e2e`, `test:ops` y `docs:check`;
  - suite de shell en `bash:5`, y `shellcheck`.
- [ ] **Step 2:** PR con la etiqueta `ops`, para que corra ops-smoke con la comprobación de topes de la Task 3. Esperar CI en verde y la fusión del usuario.
- [ ] **Step 3: staging**, con el usuario y en una ventana:
  1. Copiar el `docker-compose.yml` nuevo a `/docker/staging-citaagil`.
  2. Aplicar `asegurar_limites staging.citaagil.com`.
  3. Desplegar `main-<sha>` con `deploy-staging.sh`.
- [ ] **Step 4: comprobar en staging:**
  - `docker inspect` muestra los topes;
  - `curl -I https://staging.citaagil.com/login` trae HSTS, CSP y `Permissions-Policy`, y no trae `x-powered-by`;
  - un POST de 3 MB a `/api/auth/sign-in/email` da 413;
  - subir un comprobante real funciona;
  - 11 logins fallidos con un correo inventado dan 429 por correo;
  - repetir la medición de picos de la Task 3 y ajustar si alguno pasa de dos tercios del tope.
- [ ] **Step 5:** el coordinador registra el cierre en `docs/status.md`, con lo **verificado**.
