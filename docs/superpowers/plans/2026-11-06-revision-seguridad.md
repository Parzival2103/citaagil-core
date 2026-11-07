# Revisión de seguridad antes de la venta (2026-11-06)

Revisión de **solo lectura**. No se cambió código, configuración del VPS, CloudPanel ni firewall. Este informe es la entrada para que el coordinador decida qué se arregla y escriba el plan.

- **Código:** `main` en `10a44a3`.
- **Staging:** imagen `ghcr.io/parzival2103/citaagil:main-d0ead10`, en `/docker/staging-citaagil`, puerto 3040.
- **VPS:** `lebytek-vps`, Ubuntu 24.04.4, 2 vCPU, 7.8 GB de RAM, 2 GB de swap, Docker 29.6.1, CloudPanel 2.5.3.
- **Pruebas contra staging, todas mínimas:**
  - 9 inicios de sesión fallidos con un correo inventado, y 7 más con `X-Forwarded-For` falso;
  - 4 solicitudes de restablecimiento y 2 restablecimientos con token inventado;
  - un inicio y cierre de sesión con una cuenta ficticia de `credenciales.txt`, hecho desde el VPS hacia `127.0.0.1:3040` y sin imprimir la contraseña;
  - `curl -I`.
- **Desde la Mac:** `nc` solo a los puertos que `ss` mostró escuchando en `0.0.0.0` / `[::]`.
- **No se probó contra** producción, agendrea, credikappa, kidslifeupmty ni lebytek.

Hay dos etiquetas de evidencia:

- **Comprobado:** se vio con un comando o en el código, en esta sesión.
- **Supuesto:** es una inferencia o una estimación; no se midió.

---

## Resumen

| # | Severidad | Hallazgo | Dónde se arregla |
|---|---|---|---|
| A1 | **Alto** | Panel de CloudPanel (8443) abierto a todo internet, admin sin 2FA, sin Basic Auth; phpMyAdmin en el mismo puerto | VPS (ufw, CloudPanel) |
| A2 | **Alto** | SSH acepta login de root y contraseñas (root tiene contraseña); varios usuarios de sitio con contraseña | VPS (`sshd_config.d`) |
| A3 | **Alto** | Los respaldos de la base y de los archivos los puede leer cualquier usuario del sistema | `scripts/ops/backup.sh`, `upgrade-remote.sh`, `install.sh`; limpieza en el VPS |
| A4 | **Alto** | Ningún contenedor del VPS tiene tope de memoria, CPU ni PIDs: una instalación desbocada puede tumbar a todas y a los sitios de otros clientes | `docker-compose.yml` (versión MAYOR) |
| M1 | Medio | El límite de login cuenta por IP en memoria; con `X-Forwarded-For` todo cae en un cubo compartido; no hay límite por cuenta | `src/lib/auth.ts` |
| M2 | Medio | Sin HSTS ni CSP en las respuestas reales; `x-powered-by: Next.js` | `next.config.ts` |
| M3 | Medio | nginx deja entrar cuerpos de 64 MB a cualquier ruta; `/api/auth/*` los lee enteros a memoria sin sesión | vhost nginx (plantilla de alta) |
| M4 | Medio | `sharp` admite imágenes de 100 MP (unos 400 MB de RAM por decodificación), sin tope de concurrencia ni de frecuencia | `src/modules/payments/proof-image.ts`, ruta de subida |
| M5 | Medio | El servicio `db` no tiene `restart:`: tras reiniciar el VPS, la base no arranca | `docker-compose.yml` |
| M6 | Medio | 450 paquetes por actualizar (177 de seguridad), actualizaciones automáticas apagadas, kernel atrasado | VPS |
| B1 | Bajo | `/api/auth/request-password-reset` está abierto al público sin canal de entrega; además hay una carrera en `setResetLinkHandler` | `src/lib/auth.ts`, `src/modules/auth-access/reset-link.ts` |
| B2 | Bajo | `/api/health` público revela la versión exacta, la migración y los latidos | `src/app/api/health/route.ts` |
| B3 | Bajo | Sin límite de frecuencia en Server Actions, subidas, exportaciones ni emisión de documentos | código (límite por usuario) |
| B4 | Bajo | El logo se valida por el MIME que manda el navegador, no por sus bytes | `src/modules/appearance/logo.ts` |
| B5 | Bajo | Los PDF de comprobante se sirven `inline` sin `CSP: sandbox` | `src/app/api/payment-proofs/[paymentId]/route.ts` |
| B6 | Bajo | `shadcn` (un CLI) está en `dependencies` y mete 21 avisos de `pnpm audit` en la imagen; ninguno es alcanzable en tiempo de ejecución | `package.json` |
| B7 | Bajo | MariaDB, FTP, SMTP, Varnish y nginx:8080 escuchan en `0.0.0.0`; hoy solo el firewall los protege. Además la regla de ufw abre `8433:8443` en vez de `8443` | VPS |
| B8 | Bajo | El contenedor corre como `node` (bien), pero `/app` es escribible y no hay `read_only`, `cap_drop` ni `no-new-privileges` | `docker-compose.yml`, `Dockerfile` |
| B9 | Bajo | Las acciones de GitHub se fijan por etiqueta (`@v4`), no por SHA | `.github/workflows/*.yml` |

Ningún hallazgo es Crítico. No encontré un acceso sin autenticación a los datos ni un fallo de autorización entre salones.

---

## Temas pedidos

### 1. Rate limiting

**Qué existe** (comprobado en `src/lib/auth.ts:46-55` y en `node_modules/better-auth/dist/api/rate-limiter/index.mjs`):

| Ruta | Límite | Comprobado en staging |
|---|---|---|
| `POST /api/auth/sign-in/email` | 5 por 60 s por IP | Sí: `401 ×5`, luego `429` con `x-retry-after: 59` |
| `POST /api/auth/request-password-reset` | 3 por 300 s por IP | Sí: `200 ×3`, luego `429` |
| Resto de `/api/auth/*` (incluido `/reset-password`, que consume el token) | 30 por 60 s por IP (global) | `reset-password` con token falso: `400` |
| `/change-password`, `/change-email`, `/sign-up` | regla especial de Better Auth: 3 por 10 s (`sign-up` está bloqueado por hook) | Solo en el código |

- **Cuándo está activo:** solo con `NODE_ENV=production` y `APP_MODE≠dev`. Las imágenes cumplen las dos condiciones.
- **Dónde vive:** en memoria, en un `Map` del proceso (`storage: 'memory'` por omisión, porque no hay `secondaryStorage`). Con un solo proceso `web` por instalación el conteo es coherente, pero se borra en cada reinicio o despliegue. El riesgo es menor: una ventana de 60 s se pierde.
- **Orden:** el límite se decide en `onRequest`, antes de leer el cuerpo (`better-auth/dist/api/index.mjs:172`).

**Qué queda sin límite:**

- **Enlace de recuperación del Propietario.** `issueResetLink` llama a `auth.api.requestPasswordReset` desde el servidor, y esas llamadas no pasan por el limitador. Está protegido por `authorize(ctx, 'user.manage')` (`src/modules/auth-access/service.ts:323`); con eso basta.
- **`cli reset-access`:** solo desde el servidor. Basta.
- **Las Server Actions** (23 archivos; todas empiezan por `requireCtx` o `getCtx`, comprobado con grep). No tienen ningún límite.
- **`/api/payment-proofs` (POST y GET), `/api/documents/[id]` y `/api/exports/[report]`.** Exigen sesión, pero no tienen límite.
- **`/api/health`:** sin límite.
- **No hay límite por cuenta.** Un atacante con muchas IP (botnet, o IPv6 fuera del mismo /64) prueba contraseñas de una cuenta sin tope. Ver M1.

### 2. Tamaño de archivos y cuerpos

| Punto | Valor | Evidencia |
|---|---|---|
| nginx global | `client_max_body_size 64M` | `/etc/nginx/nginx.conf:44` (comprobado) |
| vhost de staging | no lo cambia | `/etc/nginx/sites-enabled/staging.citaagil.com.conf` (comprobado) |
| Server Actions | 1 MB (valor por omisión de Next; `next.config.ts` no define `serverActions.bodySizeLimit`) | `next.config.ts`; `node_modules/next/dist/server/app-render/action-handler.js:513` |
| `POST /api/payment-proofs` | Primero exige sesión (no lee el cuerpo sin ella). Después exige `Content-Length` (411 sin él) ≤ 25 MB + 256 KB (413). Luego aplica 25 MB de imagen y 5 MB de PDF. | `src/app/api/payment-proofs/route.ts:13-27`, `src/modules/payments/domain/proof-upload-size.ts`, `proof-file.ts` |
| Tipo del comprobante | Por **contenido**: firma de PDF, JPEG, PNG o WebP (`sniffProof`); después toda imagen se decodifica y recodifica con `sharp` (quita EXIF y GPS). Un `.jpg` con HTML dentro no pasa. | `proof-file.ts:16-29`, `proof-image.ts` |
| Logo | ≤ 1 MB (más el tope de 1 MB de la Server Action). El tipo sale del MIME del navegador, no de los bytes; ver B4. | `src/modules/appearance/logo.ts:27-32` |
| `/api/auth/*` | Sin tope propio: `better-call` hace `request.json()` o `request.text()` del cuerpo entero. El único tope es el de nginx, 64 MB. | `node_modules/better-call/dist/utils.mjs:25,53`; ver M3 |

**Archivo enorme.**

- Sin sesión: `/api/payment-proofs` responde 401 sin leer nada.
- Con sesión: un `Content-Length` mayor de unos 25.25 MB da 413 antes de leer.
- Mayor de 64 MB: nginx corta con 413 en HTML.
- En `/api/auth/*`, un cuerpo de hasta 64 MB sí se lee a memoria, sin sesión (M3).

**Tipo falso.** Se rechaza por la firma de los bytes, y la imagen además debe decodificarse. El PDF se guarda tal cual (no se reescribe) y se sirve `inline` (B5).

**Exportaciones y PDF.**

- `/api/exports` exige `report.read` (Propietario y Administrador). Arma el CSV entero en memoria y no limita el rango de fechas (`src/modules/reports/domain/csv.ts:52-65`). El volumen está acotado por los datos de una sola empresa; Bajo (B3).
- Los PDF se generan en el `worker`, uno por documento (`singletonKey`). Un usuario con `document.issue` puede emitir estados de cuenta y recibos sin límite: crecen el disco y la CPU del worker. Bajo (B3).
- Los comprobantes «en espera» que nadie adjunta se borran a las 24 h (`src/jobs/handlers/maintenance-cleanup.ts:13`). Hasta entonces, un Vendedor puede llenar disco a razón de 5 MB por PDF y por petición.
- **Disco hoy:** 65 GB libres de 96 (comprobado, `df -h`).

### 3. RAM y recursos por instalación

**`docker-compose.yml`** (comprobado): no hay `mem_limit`, `cpus`, `pids_limit`, `logging`, `read_only` ni `security_opt` en ningún servicio. Además, `db` no tiene `restart:` (M5).

**Logs:** los limita el demonio, no el compose. `/etc/docker/daemon.json` tiene `json-file` con `max-size: 10m` y `max-file: 3`, y cada contenedor lo hereda (comprobado con `docker inspect`). Está bien, siempre que el VPS lo conserve; en otro servidor no viene con el repo.

**Uso real** (`docker stats --no-stream`, 23:0x UTC; límite visible en cada contenedor = 7.755 GiB, o sea, ninguno):

| Contenedor | RAM | PIDs |
|---|---|---|
| staging-citaagil-web-1 | 203 MiB | 119 |
| staging-citaagil-worker-1 | 203 MiB | 36 |
| staging-citaagil-db-1 | 56 MiB | 8 |
| kidslifeupmty-db (MySQL 8.4) | 62 MiB (más 404 MB en swap) | 36 |
| agendrea-app | 74 MiB | 11 |
| resto (credikappa, kidslifeupmty, agendrea-staging, bases) | 9–30 MiB cada uno | 6–11 |

Staging suma **unos 462 MiB** en reposo, en línea con los ~410 MB documentados.

**Memoria del host** (`free -m`):

| | Total | Usada | Libre | buff/cache | Disponible |
|---|---|---|---|---|---|
| Memoria | 7940 | 2637 | 485 | 5400 | **5303** |
| Swap | 2047 | **1561** | 486 | | |

`swappiness=60`. No hay OOM en los últimos 30 días (`journalctl -k`).

**Swap (~76 % usado): comprobado que es swap «frío».** `vmstat 2 4` da `si=0 so=0`. Los procesos con más swap son `mysqld` (404 MB, la base de kidslifeupmty), `dockerd` (119 MB) y `mariadbd` (104 MB): páginas que el kernel sacó hace tiempo y que nadie vuelve a pedir. Hoy no indica falta de memoria; hay 5.3 GB disponibles. Sí indica que el margen de swap para una subida brusca es de menos de 0.5 GB.

**Si una instalación se dispara** (supuesto razonado, no provocado): sin `mem_limit`, el contenedor puede crecer hasta agotar la RAM y el swap del host. Entonces el OOM killer del kernel mata el proceso con mayor `oom_score`: puede ser la base de otra instalación, el MySQL de otro cliente o un `node` cualquiera. Mientras tanto, el swap a disco ralentiza todo el VPS, nginx incluido, o sea, los sitios de todos los clientes. **Sí, una instalación puede tumbar a las demás y a los otros sitios.** Hay vectores concretos en la propia app (M3, M4). Ver A4.

**Capacidad aproximada:** con 5.3 GB disponibles y la reserva de 1 GB del plan de alta, caben unas 8 instalaciones más como staging. Eso, siempre que ninguna tenga picos.

### 4. Puertos abiertos

**Escuchando en `0.0.0.0` o `[::]`** (`ss -ltnp` / `ss -lunp`, comprobado):

| Puerto | Proceso | ufw | Desde fuera (`nc -z -G 3`) |
|---|---|---|---|
| 22/tcp | sshd | ALLOW Anywhere (v4/v6) | **abierto** (v4 y v6) |
| 80/tcp | nginx | ALLOW | **abierto** |
| 443/tcp y 443/udp (QUIC) | nginx | ALLOW | **abierto** |
| 8443/tcp | nginx de CloudPanel | ALLOW `8433:8443` Anywhere | **abierto** (v4 y v6); `GET /` → 302 al login |
| 21/tcp | proftpd | no | cerrado o filtrado |
| 25/tcp | postfix | no | cerrado o filtrado |
| 3306/tcp | mariadbd | no | cerrado o filtrado (v4 y v6) |
| 6081/tcp | varnish | no | cerrado o filtrado |
| 8080/tcp | nginx | no | cerrado o filtrado |

- **Política del firewall:** `iptables -P INPUT DROP`, `ip6tables -P INPUT DROP` y `FORWARD DROP`. ufw está activo, con `deny (incoming)` por omisión. Hay 470 líneas de `nft`, que son las mismas reglas de ufw y Docker en el backend de nftables.
- **Docker** (comprobado): todos los puertos publicados están en `127.0.0.1`:
  - 3010, 3011, 3020, 3030, 3040: aplicaciones;
  - 5432, 5433, 5434: bases de agendrea y credikappa.

  Ninguno se salta el firewall. Las reglas `DOCKER` solo aceptan tráfico hacia las IP de los puentes. Docker 29.6.1 ya trae el arreglo que impide alcanzar desde la red local los puertos publicados en `127.0.0.1`.
- **Cita Ágil no publica PostgreSQL**: su `db` no tiene `ports`.
- **SSH:** ver A2. fail2ban está activo con una sola jail, `sshd`: `maxretry 5`, `findtime 600`, `bantime 600`, backend `systemd`, ban con nftables. Lleva 37 fallos y 5 bans en total. En `auth.log` y sus rotaciones solo hay 7 «Failed password»; todos los accesos aceptados son `publickey` de root (68).
- **CloudPanel 8443:** ver A1.

---

## Hallazgos

### A1 — Alto — El panel de CloudPanel está expuesto a internet sin segundo factor

**Qué es.** El panel que controla todo el VPS se puede abrir desde cualquier IP y entra solo con usuario y contraseña. Ese panel administra:

- todos los sitios y sus usuarios del sistema;
- el gestor de archivos;
- las bases;
- los certificados.

**Evidencia (comprobado):**

- `ufw status verbose`: `8433:8443/tcp ALLOW IN Anywhere` y `(v6)`.
- `nc -z 2.24.197.198 8443` abierto, también por IPv6; `curl -k https://2.24.197.198:8443/` → `302`.
- `/home/clp/services/nginx/sites-enabled/cloudpanel.conf:18-29`: Basic Auth solo si existe `basic-auth/credentials`. Ese archivo **no existe** (en la carpeta solo está `.gitignore`), así que `auth_basic off`. Para `/phpmyadmin` se apaga siempre.
- Base de CloudPanel, consulta en solo lectura: `SELECT role, mfa, status FROM user` → `ROLE_ADMIN|0|1` (un admin, **sin MFA**). `blocked_ip` está vacía.
- `client_max_body_size 5048M` en el panel.

**Cómo se explotaría.** Hay tres vías:

- adivinar o reutilizar la contraseña del admin (credential stuffing);
- una vulnerabilidad del panel o de phpMyAdmin;
- una sesión robada.

Con eso, el atacante obtiene control de todos los sitios, y en la práctica root: puede crear usuarios, editar vhosts y leer `/docker/*` desde el gestor de archivos. No probé el panel: no sé si limita los intentos de login (**supuesto**).

**Arreglo (VPS):**

1. Cerrar 8443 al público. Dos maneras:
   - `ufw delete allow 8433:8443/tcp` y permitir 8443 solo desde la IP del operador;
   - mejor aún, quitar la regla y entrar con un túnel `ssh -L 8443:127.0.0.1:8443 lebytek-vps`.
2. Activar 2FA para el admin en CloudPanel.
3. Si 8443 debe quedar abierto, activar Basic Auth del panel (crea `basic-auth/credentials`).
4. Corregir el rango: `8433:8443` abre 11 puertos.

Afecta a todos los clientes del VPS, no solo a Cita Ágil; coordinar con el dueño.

### A2 — Alto — SSH permite root y contraseñas

**Qué es.** Cualquiera en internet puede intentar entrar como root con contraseña. Root tiene contraseña. También la tienen varios usuarios del sistema con shell, que son los usuarios de sitio de CloudPanel.

**Evidencia (comprobado):**

- `sshd -T` da: `permitrootlogin yes`, `passwordauthentication yes`, `maxauthtries 6`, `x11forwarding yes`, `port 22`.
- `passwd -S` (solo estado, sin hash): `root P`, `citaagil P`, `citaagil-staging P`, `lebytek P` (P = tiene contraseña).
- Hay 13 usuarios con shell; entre ellos `citaagil`, `citaagil-app`, `citaagil-portal`, `citaagil-api` y `citaagil-staging`.
- En los registros, root solo entra por clave (`Accepted publickey for root` ×68).
- fail2ban protege, con los valores de la sección 4.

**Cómo se explotaría.** Fuerza bruta distribuida contra root o contra un usuario de sitio. fail2ban banea por IP, pero solo 10 minutos y tras 5 fallos; una botnet rota IP. Un usuario de sitio comprometido basta para leer los respaldos (A3).

**Arreglo (VPS):** un archivo `/etc/ssh/sshd_config.d/90-endurecer.conf` con:

```
PermitRootLogin prohibit-password
PasswordAuthentication no
KbdInteractiveAuthentication no
X11Forwarding no
MaxAuthTries 3
```

Antes de aplicarlo, confirmar que ningún cliente entra con contraseña. Los usuarios de sitio de CloudPanel suelen usar SFTP con contraseña; si alguno la necesita, usar `Match User` solo para él. Subir el `bantime` de fail2ban a 1 h o más, con `bantime.increment = true`.

### A3 — Alto — Respaldos legibles por cualquier usuario del sistema

**Qué es.** Los volcados de la base y el tar de archivos quedan con permisos `644` o `664`, en directorios `755` o `775`. Los volcados contienen clientes, teléfonos, importes, hashes de contraseñas y tokens de sesión; el tar contiene las fotos de los comprobantes bancarios. Cualquier usuario del VPS, incluidos los de sitios de otros clientes, puede leerlos.

**Evidencia (comprobado):**

- `ls -la /docker/staging-citaagil/backups/diarios/`: `db-*.dump` y `files-*.tgz` con `-rw-r--r--` y `-rw-rw-r--`; el directorio con `drwxr-xr-x`.
- `backups/pre-*/db.dump` con `-rw-rw-r--`.
- En la raíz de staging hay 23 `backup-pre-*.sql.gz` (del despliegue viejo) con `-rw-rw-r--`, y 11 copias `src.prev-*` del código.
- Prueba de lectura sin cambiar nada: `su -s /bin/sh citaagil-staging -c "test -r …/backup-pre-d171857.sql.gz"` → **legible**.
- `grep umask|chmod scripts/ops/backup.sh scripts/ops/lib/*.sh scripts/ops/upgrade-remote.sh` → nada. Solo `install.sh:22` hace `chmod 600 .env`.
- `/docker`, `/srv` y `/opt/citaagil` tienen `755` o `775`; `/var/log/citaagil` y `/var/lib/citaagil` tienen `775` y son de root.

**Comprobado y supuesto.** En staging está comprobado. Que en los clientes (`/srv/citaagil/<cliente>`, que aún no existe) pase lo mismo es un **supuesto fuerte**: `backup.sh` es el que escribió los `diarios/` de staging con esos permisos.

**Cómo se explotaría.** Hay que comprometer cualquier sitio PHP del VPS; esos corren con php-fpm bajo su propio usuario de sitio. También sirve un usuario SFTP o SSH (A2). Desde ahí basta con `cat` para llevarse las bases de todos los clientes de Cita Ágil. Los respaldos del hosting sí van cifrados; los locales no.

**Arreglo:**

- **Código (`scripts/ops`):**
  - `umask 077` al principio de `backup.sh`, `upgrade-remote.sh`, `install.sh`, `restore.sh` y `ensayo-remote.sh` (o en `lib/comun.sh`);
  - `chmod 700` del directorio de la instalación y de `backups/` en `install.sh`.
- **VPS, en una ventana:** `chmod -R go-rwx /docker/staging-citaagil`. Borrar, con el OK del usuario, los 23 `backup-pre-*.sql.gz`, los `build.log.*` y los `src.prev-*` viejos de staging.

### A4 — Alto — Sin topes de recursos en los contenedores

**Qué es.** Ningún contenedor del VPS (de Cita Ágil ni de otros) tiene límite de memoria, CPU ni procesos. Una sola instalación con una fuga, un bug o un abuso puede quedarse con toda la máquina.

**Evidencia (comprobado):**

- `docker inspect` de los 11 contenedores: `mem=0 pids=<no value> cpus=0`.
- `docker stats`: el límite es `7.755GiB` en todos.
- `docker-compose.yml` no tiene `mem_limit`, `cpus` ni `pids_limit`.

**Cómo se explotaría.** Hay vectores dentro de la app:

- **M4:** un Vendedor sube varios PNG de 100 MP a la vez.
- **M3:** cualquiera, sin sesión, manda cuerpos de 64 MB a `/api/auth/*`.
- Un error de programación, por ejemplo una exportación enorme.

El host entra en swap y luego el OOM killer elige una víctima. Esa víctima puede ser la base de otro cliente o nginx. Lo de la víctima es **supuesto**; el comportamiento del kernel es el conocido, pero no se provocó.

**Arreglo (compose, versión MAYOR según `docs/tecnica/operacion.md`):**

1. Añadir, por ejemplo, a `web`: `mem_limit: 768m`, `memswap_limit: 768m`, `pids_limit: 256`, `cpus: 1.0`.
2. A `worker`: `mem_limit: 512m`, `pids_limit: 128`.
3. A `db`: `mem_limit: 512m`.
4. Los valores salen de medir picos en staging (subida de comprobante y render de PDF); en reposo usan unos 200 MiB.
5. Con el tope, el OOM ocurre dentro del contenedor, `restart: unless-stopped` lo levanta y los demás no se enteran.
6. Opcional, en el VPS: `NODE_OPTIONS=--max-old-space-size=512` en el `.env`.
7. Al dueño del VPS: poner topes también a agendrea, credikappa y kidslifeupmty.

### M1 — Medio — Límite de login: por IP, en memoria, con un cubo compartido si llega `X-Forwarded-For`

**Qué es.** El límite de 5 intentos por minuto funciona por IP. Pero Better Auth, sin `trustedProxies`, solo confía en `X-Forwarded-For` si trae **un** valor. nginx usa `$proxy_add_x_forwarded_for`, que **añade** la IP real a lo que mande el cliente. Así, si el cliente manda cualquier `X-Forwarded-For`, el valor llega con dos IP. Better Auth no puede resolver la IP y usa una sola clave compartida, `no-trusted-ip|/sign-in/email`. Tampoco hay límite por cuenta.

**Evidencia:**

- Código: `node_modules/@better-auth/core/dist/utils/ip.mjs` (`getIPFromHeader`: «Otherwise only a single-value header is trusted»; `NO_TRUSTED_IP_KEY`).
- Vhost: `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;` y `proxy_set_header X-Real-IP $remote_addr;`.
- Prueba en staging (comprobado):
  - 8 intentos sin cabecera → `401 401 401 401 401 429 429 429`;
  - después, con mi IP ya bloqueada, 7 intentos con `X-Forwarded-For: 203.0.113.1…7` → `401 ×5, 429 429`.

  Con la cabecera falsa escapé de mi cubo, pero las IP rotadas fueron a parar todas al mismo cubo compartido.

**Cómo se explotaría:**

- **Bloqueo a terceros:** cualquiera llena el cubo compartido y deja sin login a los usuarios legítimos cuyo proxy, operador móvil o red corporativa añada `X-Forwarded-For`. Que esas redes existan entre los clientes es un **supuesto**.
- **Fuerza bruta:** con muchas IP no hay tope por cuenta. Con la regla de 5 por minuto por IP y la política de 10 caracteres mínimos el riesgo es moderado. No hay lista de contraseñas filtradas.
- **Reinicios:** en cada reinicio o despliegue el contador vuelve a cero.

**Arreglo (`src/lib/auth.ts`):**

- `advanced.ipAddress.ipAddressHeaders: ['x-real-ip']`. nginx lo sobrescribe con `$remote_addr`, y `web` solo escucha en `127.0.0.1`. Otra opción: `trustedProxies: ['127.0.0.1', '::1']` y seguir con `x-forwarded-for`.
- Añadir un límite por correo, por ejemplo 10 fallos en 15 min, con un `hooks.before` sobre `/sign-in/email` que cuente en la base. Better Auth no lo trae.
- Opcional: `rateLimit.storage: 'database'`, con su migración `rateLimit`, para que el conteo sobreviva a los reinicios.

Que la base del vhost de cada cliente ponga `X-Real-IP` también depende de la plantilla de alta. CloudPanel lo hace por omisión (comprobado en staging).

### M2 — Medio — Faltan HSTS y CSP

**Qué es.** El navegador no sabe que debe usar siempre HTTPS. Tampoco hay una política que limite qué scripts pueden correr en la página.

**Evidencia (comprobado, `curl -I https://staging.citaagil.com/login`):**

- Sí vienen: `x-frame-options: SAMEORIGIN`, `x-content-type-options: nosniff`, `referrer-policy: same-origin`, `x-xss-protection`. Las pone `/etc/nginx/global_settings`, de CloudPanel, no la app.
- No vienen `strict-transport-security` ni `content-security-policy`. En `global_settings`, HSTS y CSP están **comentados**.
- Viene `x-powered-by: Next.js`.
- `http://staging…/login` responde 301 a HTTPS.
- `next.config.ts` solo define cabeceras para `/sw.js`.

**Cómo se explotaría:**

- **Sin HSTS:** en una red Wi-Fi hostil, la primera petición por HTTP se puede interceptar (SSL stripping) antes del 301.
- **Sin CSP:** cualquier XSS que aparezca en el futuro no tiene segunda barrera. Hoy no encontré un XSS: React escapa y no vi `dangerouslySetInnerHTML` con datos del usuario. No hice una búsqueda exhaustiva (**supuesto**).

**Arreglo (`next.config.ts`, para que valga en todas las instalaciones sin depender del vhost):**

- `poweredByHeader: false`.
- Un `headers()` para `/:path*` con:
  - `Strict-Transport-Security: max-age=31536000`. Sin `includeSubDomains` mientras otros subdominios de `citaagil.com` sigan en el sistema anterior.
  - `Content-Security-Policy` con al menos `frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'`.
  - Una CSP de scripts con nonce exige el `proxy.ts`. Hay que leer la guía de Next 16 en `node_modules/next/dist/docs/` antes de hacerlo.
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`.

### M3 — Medio — Cuerpos de 64 MB sin sesión en `/api/auth/*`

**Qué es.** nginx deja pasar hasta 64 MB a cualquier ruta. Las rutas de autenticación leen el cuerpo completo a memoria antes de validar.

**Evidencia:** `nginx.conf:44` y `better-call/dist/utils.mjs:25,53` (comprobados). El límite global de 30 por minuto por IP se aplica antes de leer (comprobado en el código), así que una IP puede meter unos 2 GB por minuto. El uso real de memoria por petición **no se midió** (supuesto: el cuerpo de texto más el objeto JSON, del orden de 2 a 3 veces el tamaño).

**Cómo se explotaría.** Desde unas cuantas IP, `POST /api/auth/sign-in/email` con un JSON de 60 MB, repetido. Cada petición ocupa cientos de MB mientras se procesa. Sin `mem_limit` (A4) la presión cae sobre todo el VPS.

**Arreglo (nginx, plantilla del vhost de cada cliente):** `client_max_body_size 1m;` en el `server`, y un bloque `location = /api/payment-proofs { client_max_body_size 26m; try_files $uri @reverse_proxy; }`. Esto obliga a actualizar el texto de «Proxy inverso» en `docs/tecnica/operacion.md` y el script de alta.

### M4 — Medio — Decodificación de imágenes costosa y sin control de concurrencia

**Qué es.** Un comprobante de 25 MB puede ser un PNG o WebP de hasta 100 millones de píxeles. `sharp` lo decodifica entero, sin control de cuántas subidas se procesan a la vez ni de cada cuánto sube alguien.

**Evidencia:** `src/modules/payments/proof-image.ts:13` (`limitInputPixels: 100_000_000`, comprobado). En la ruta, la petición se duplica en memoria: `formData()` y luego `arrayBuffer()`, más el `Uint8Array` (`route.ts:29-45`). La estimación de unos 400 MB por imagen de 100 MP en RGBA es un **supuesto**: no se midió. En JPEG, `sharp` reduce al cargar y gasta mucho menos.

**Cómo se explotaría.** Un Vendedor, o una cuenta robada de Vendedor, lanza varias subidas en paralelo de un PNG de 10 000 × 10 000 bien comprimido.

**Arreglo (código):**

- Bajar `limitInputPixels` a unos 50 MP. Las fotos de celular comunes tienen 12 a 48 MP.
- Un semáforo en proceso para 1 o 2 compactaciones simultáneas (un solo proceso `web`, así que vale en memoria).
- Un límite por usuario en `POST /api/payment-proofs`, por ejemplo 20 cada 10 min.
- Leer el archivo una sola vez.

### M5 — Medio — La base no se levanta sola tras un reinicio

**Qué es.** En el compose, `web` y `worker` tienen `restart: unless-stopped`, pero `db` no. Si el VPS se reinicia, la app arranca sin base y queda caída hasta que alguien la levante a mano. Ya pasó un reinicio el 2026-10-17.

**Evidencia (comprobado):** en `docker-compose.yml` el servicio `db` no tiene `restart`, y `docker inspect staging-citaagil-db-1` da `restart=no`.

**Arreglo (compose):** `restart: unless-stopped` en `db`. Puede ir en el mismo cambio MAYOR que A4.

### M6 — Medio — Parches del sistema atrasados

**Evidencia (comprobado):**

- `apt list --upgradable`: 450 paquetes; 177 vienen de `noble-security`. Entre ellos:
  - `libssl3t64` 3.0.13-0ubuntu3.11 → .16;
  - `libc6` 8.7 → 8.9;
  - `libpam*`, `libexpat1`, `libxml2`, `curl`;
  - `linux-image-virtual` 6.8.0-124 → 147;
  - nginx de CloudPanel 1.30.3 → 1.30.6;
  - `docker-ce` 29.6.1 → 29.9.2 y `containerd.io` 2.2.5 → 2.4.2;
  - MariaDB 11.4.12 → .13.
- `/etc/apt/apt.conf.d/20auto-upgrades`: `Update-Package-Lists "0"` y `Unattended-Upgrade "0"`.
- `upgrade-stamp` del 2026-06-29.
- No hay `/var/run/reboot-required`, porque no se instaló nada.

**Supuesto:** no revisé uno por uno los CVE de cada paquete; alguno podría ser Alto.

**Arreglo (VPS):** una ventana coordinada con los demás clientes: `apt upgrade`, reinicio, y comprobar que nginx (y no Apache) toma el 80. Activar `unattended-upgrades` solo para `-security`, con `Automatic-Reboot "false"` y aviso al operador. El reinicio después de esa ventana es justo cuando M5 importa.

### B1 — Bajo — Solicitud de restablecimiento pública y carrera en el enlace del Propietario

**Qué es.** `POST /api/auth/request-password-reset` está abierto sin sesión. Sin SMTP no entrega nada (solo escribe un aviso en el registro), pero crea tokens. Por otro lado, `issueResetLink` usa un manejador **global** (`setResetLinkHandler`) mientras espera a Better Auth. Si en ese instante entra una solicitud pública para otro correo, el Propietario puede recibir el enlace **de otra cuenta**.

**Evidencia:**

- `src/modules/auth-access/reset-link.ts:19-28` y `src/lib/reset-link-sink.ts:4-14` (comprobado).
- En staging, el endpoint responde `200 ×3` y luego `429` (comprobado).

**Cómo se explotaría.** Habría que acertar, al milisegundo, el momento en que el Propietario genera un enlace. Si se logra, el Propietario entrega a un Vendedor el enlace de la cuenta que eligió el atacante (por ejemplo, la del propio Propietario). Es poco probable.

**Arreglo (código):**

1. En `hooks.before`, rechazar `/request-password-reset` cuando `ctx.request` exista, igual que ya se hace con `/sign-up/email`. Así solo queda la vía de servidor.
2. Pasar el enlace por `AsyncLocalStorage` en lugar de una variable de módulo.

### B2 — Bajo — `/api/health` revela de más

**Evidencia (comprobado):**

```
{"status":"ok","version":"main-d0ead10","maintenance":false,"db":"ok","migration":"20261103193000_restore_cancel_reason","workerHeartbeatAgeSec":37,"holdsExpireAgeSec":37}
```

Lo devuelve sin sesión. El vigía externo solo usa `status` (`scripts/ops/hosting/vigia.php:73`). `healthcheck.sh` consulta `127.0.0.1` desde el host.

**Cómo se explotaría.** Por la versión y la migración exactas, un atacante sabe qué instalaciones siguen sin un parche publicado.

**Arreglo:** públicamente, solo `{status, maintenance}`. El detalle, cuando la petición llega sin `X-Forwarded-For` (directo a `127.0.0.1`) o con un token. Revisar que `upgrade-remote.sh` y `versiones.sh` usen la vía local.

### B3 — Bajo — Sin límite de frecuencia fuera de Better Auth

**Qué es.** Server Actions, subidas, descargas, exportaciones y emisión de documentos no tienen tope por usuario. Todo exige sesión y `authorize`.

**Cómo se explotaría.** Solo con una cuenta interna (o robada): llenar disco con PDF y comprobantes en espera, o cargar el worker.

**Arreglo:** un limitador sencillo en memoria por `userId` para `POST /api/payment-proofs` y la emisión de documentos. Tope de rango en exportaciones, por ejemplo 24 meses.

### B4 — Bajo — Logo validado por MIME del navegador

**Evidencia:** `assertLogo` mira `file.type` (`src/modules/appearance/logo.ts:27`), no los bytes. El logo se muestra como `data:` URL dentro de `<img>`, así que no hay XSS. Un archivo que no sea imagen sí puede hacer fallar el render de los PDF. Solo el Propietario lo sube.

**Arreglo:** reutilizar `sniffProof`, o recodificar con `sharp` igual que los comprobantes.

### B5 — Bajo — PDF de comprobante `inline` sin aislamiento

**Evidencia:** `src/app/api/payment-proofs/[paymentId]/route.ts:17-23` usa `inline` y `nosniff`, sin CSP. El PDF se guarda tal como lo subió el usuario. El JavaScript de un PDF corre en el visor del navegador, que lo aísla en buena medida (**supuesto**, según el navegador).

**Arreglo:** añadir `Content-Security-Policy: sandbox` a esa respuesta y a `/api/documents/[id]`.

### B6 — Bajo — Avisos de dependencias, todos fuera del camino de ejecución

**Evidencia (comprobado, `pnpm audit --prod`):**

- 21 avisos: 9 altos, 9 moderados y 3 bajos.
- Todos llegan por:
  - `shadcn` (`undici`, `body-parser`, `qs`, `systeminformation`, `zod` 3.x, `minimatch`, `deepmerge`);
  - `mysql2`, por `better-auth` y `prisma`, aunque la app usa PostgreSQL;
  - `deepmerge-ts`, por `@prisma/config`;
  - `fast-uri`, por `@hookform/resolvers`/`ajv`, del lado del cliente.
- `shadcn` solo se usa en `src/app/globals.css:3` (`@import 'shadcn/tailwind.css'`), en tiempo de build.
- La API de avisos de GitHub da **0** avisos para `next@16.4.2`, `better-auth@1.7.7`, `sharp@0.35.5`, `pg-boss@12.37.1`, `@react-pdf/renderer@4.9.0` y `zod@4.6.7`.
- Hay `next` 16.4.5, publicado el 2026-11-03; `better-auth` va en 1.7.18.

**Arreglo:**

- Mover `shadcn` a `devDependencies`: el build lo sigue teniendo y la imagen final ya hace `pnpm prune --prod`.
- Subir `next` a 16.4.5 y `better-auth` a 1.7.x reciente, con la versión exacta, la puerta completa y la regla de `check:versions`.
- Revisar `pnpm audit` antes de cada versión.

### B7 — Bajo — Servicios en `0.0.0.0` protegidos solo por el firewall

**Evidencia:** sección 4. Escuchan en `0.0.0.0` MariaDB (3306), proftpd (21), postfix (25), Varnish (6081) y nginx (8080). Desde fuera aparecen cerrados (comprobado).

**Riesgo:** si un día se apaga ufw, o se agrega por error un `allow` amplio, quedan expuestos.

**Arreglo (VPS):** `bind-address = 127.0.0.1` en MariaDB si nadie la usa desde fuera. Desactivar proftpd si nadie usa FTP. postfix en `inet_interfaces = loopback-only`. Corregir el rango `8433:8443`.

### B8 — Bajo — Endurecimiento del contenedor

**Evidencia:**

- `docker run … id` da `uid=1000(node)` (comprobado; bien).
- En `docker inspect`: `ro=false`, sin `CapDrop` ni `SecurityOpt`.
- `Dockerfile` copia `/app` con `--chown=node:node`: el proceso puede reescribir su propio código.

**Arreglo:**

- **Compose:** `read_only: true` con `tmpfs: [/tmp]`; el volumen `files` sigue escribible. Además `cap_drop: [ALL]` y `security_opt: [no-new-privileges:true]`.
- **Dockerfile:** copiar como root y dejar a `node` solo `/app/files`. Next escribe en `.next/cache`, así que hay que montarlo como `tmpfs` o volumen.

### B9 — Bajo — Acciones de GitHub sin fijar por SHA

**Evidencia:** en `.github/workflows/imagen.yml` aparecen `actions/checkout@v4` y `docker/*@v3/v6`. El workflow tiene `packages: write`.

**Riesgo:** si una de esas etiquetas se compromete, la imagen publicada lleva código ajeno.

**Arreglo:** fijar cada acción por SHA del commit, con un comentario de la versión.

---

## Comprobado frente a supuesto

**Comprobado en esta sesión:**

- límites de login y de restablecimiento en staging (429);
- el cubo compartido con `X-Forwarded-For`;
- atributos de la cookie;
- cabeceras;
- `/api/health`;
- puertos (`ss` y `nc`);
- ufw, iptables y fail2ban;
- `sshd -T`;
- CloudPanel sin MFA ni Basic Auth;
- permisos de los respaldos y su lectura por otro usuario;
- `docker inspect` y `docker stats`;
- `free` y `vmstat`;
- `daemon.json`;
- paquetes pendientes;
- `pnpm audit`;
- capas, variables y archivos de la imagen (sin `.env`; el secreto de build solo vive en la etapa `build`);
- `git grep` de secretos (nada; el repo es privado, aunque los planes contienen la IP del VPS y el dominio del hosting);
- todo lo citado como `archivo:línea`.

**Supuesto (no medido ni provocado):**

- la RAM por decodificación de 100 MP y por un cuerpo JSON de 64 MB;
- qué proceso mataría el OOM killer;
- que `backup.sh` deje los mismos permisos en `/srv/citaagil/<cliente>`, que aún no existe;
- si el login de CloudPanel limita intentos;
- la gravedad CVE por CVE de los 177 paquetes;
- el comportamiento del visor de PDF;
- que no haya XSS (no hice una búsqueda exhaustiva).

---

## Lo que está bien (no reabrir)

| Área | Qué se comprobó | Evidencia |
|---|---|---|
| Cookie de sesión | `__Secure-better-auth.session_token`, `HttpOnly; Secure; SameSite=Lax`, `Max-Age=604800` | login en staging desde el VPS (valor recortado) |
| Sesiones en base | Better Auth con adaptador Prisma; restablecer la contraseña revoca las sesiones; archivar a un usuario y cambiar su rol borra sus sesiones | `src/lib/auth.ts:19`, `src/modules/auth-access/service.ts:288,340` |
| Registro público | Bloqueado por hook para peticiones HTTP | `src/lib/auth.ts:58-63` |
| Orígenes de confianza | `trustedOrigins: [APP_URL]` | `src/lib/auth.ts:15` |
| `ctx` desde la sesión | `getCtx` lee la sesión en el servidor; un usuario archivado o con rol inválido obtiene `null` | `src/lib/authz/server.ts` |
| Server Actions | Las 23 abren con `requireCtx` o `getCtx`, y los servicios llaman a `authorize` | grep de los archivos `'use server'` |
| Descarga de documentos | `authorize('venue.read')` más `inScope(venueId)` del evento; fuera de alcance responde 404 (D-20); se verifica el hash | `src/usecases/document-access.ts:52-63` |
| Descarga de comprobantes | Lo mismo, más `assertArea('cobros')` y la verificación del hash | `src/usecases/open-payment-proof.ts:19-37` |
| Exportaciones | Exigen sesión; `buildExport` aplica `authorize` y el área del plan | `src/app/api/exports/[report]/route.ts`, `src/modules/reports/export.ts` |
| Subida de comprobante | Sesión antes de leer; `Content-Length` obligatorio; tipo por bytes; recodificación que quita EXIF y GPS; archivo antes que la fila y limpieza a las 24 h | `src/app/api/payment-proofs/route.ts`, `proof-file.ts`, `proof-image.ts`, `maintenance-cleanup.ts` |
| Server Actions, tamaño | 1 MB por omisión de Next | `next.config.ts` (sin cambio) |
| Respuestas de descarga | `Cache-Control: private, no-store` y `nosniff` | rutas de `/api/*` |
| Mantenimiento | `proxy.ts` responde 503 a todo lo que no sea GET o HEAD durante la ventana | `src/proxy.ts` |
| Usuario del contenedor | `node` (uid 1000) en `web` y `worker` | `docker run … id`, `docker inspect` |
| Imagen sin secretos | Sin `.env`, `.pem` ni claves en `/app`; las variables de la imagen solo traen rutas y versiones | `docker image inspect`, `find` |
| Repo sin secretos | `git grep` de patrones de token y clave sin coincidencias; `.env*` fuera del repo y de la imagen (`.dockerignore`); el repo es privado | `git grep`, `gh repo view` |
| PostgreSQL de Cita Ágil | Sin puertos publicados | `docker-compose.yml`, `docker ps` |
| `web` en loopback | `127.0.0.1:3040` | `ss`, `docker ps` |
| Docker y firewall | Todo lo publicado está en `127.0.0.1`; `INPUT` y `FORWARD` en `DROP`; Docker 29 | `iptables -S`, `ss` |
| Logs | El demonio rota a 10 MB × 3 | `/etc/docker/daemon.json` |
| Secretos del host | `/etc/citaagil` en `700`, sus archivos en `600`, de root; los `.env*` y `credenciales.txt` de staging en `600` | `ls -la` |
| HTTP → HTTPS | 301 en el vhost | `curl -I http://…` |
| nginx | `server_tokens off`; `X-Frame-Options` y `nosniff` desde `global_settings` | `nginx.conf:48`, `curl -I` |
| fail2ban | Activo, jail `sshd`, ban con nftables (endurecer: ver A2) | `fail2ban-client status sshd` |
| Dependencias principales | Sin avisos para `next@16.4.2`, `better-auth@1.7.7`, `sharp`, `pg-boss`, `@react-pdf/renderer`, `zod@4.6.7` | API de avisos de GitHub, `pnpm audit` |
| Swap | Frío (`si/so = 0`); hoy no hay presión de memoria | `vmstat 2 4` |
| Vigía | Solo necesita `status` de `/api/health` | `vigia.php:73` |

---

## Orden sugerido para el plan (decide el coordinador)

1. **VPS, sin código y de inmediato:**
   - A1: cerrar 8443 y activar 2FA;
   - A2: SSH sin contraseña ni root por contraseña;
   - A3: `chmod`, y limpiar los restos de staging con el OK del usuario.
2. **Código, una versión PARCHE:**
   - M1: `x-real-ip` y límite por correo;
   - M2: cabeceras;
   - M4: píxeles, semáforo y límite de subidas;
   - B1, B2, B5;
   - `umask` en `scripts/ops` (A3);
   - B6: mover `shadcn` y subir `next` y `better-auth`.
3. **Compose, una versión MAYOR:**
   - A4: topes de recursos;
   - M5: `restart` en `db`;
   - B8: endurecimiento del contenedor;
   - el operador copia el compose en cada instalación dentro de la ventana.
4. **Plantilla del vhost de alta:** M3, `client_max_body_size 1m` con una excepción de 26 MB para comprobantes.
5. **Ventana del VPS coordinada con los demás clientes:** M6 (`apt upgrade` y reinicio, después de M5) y B7.
