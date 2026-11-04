# Operación

Cómo se empaqueta, se instala y se vigila una instalación. Una instalación es una empresa: un directorio con su `docker-compose.yml`, su `.env` propio, una base PostgreSQL y un volumen de archivos. Contrato: [spec §10](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md#10-despliegue-configuración-migraciones-respaldos-y-recuperación).

Revisado: 2026-10-23 contra `4a0ce22` (V6a).

> Esta página no contiene valores reales: ni contraseñas, ni claves, ni direcciones de servidores. Las variables se nombran por su propósito. Los valores de una instalación nunca se escriben en el repositorio.

## La imagen (`Dockerfile`)

Imagen única para `web`, `worker` y CLI, en tres etapas:

1. **`base`**: Node 24 (`bookworm-slim`), `openssl` (Prisma lo necesita) y pnpm activado con Corepack a la versión fijada.
2. **`build`**: instala dependencias con el lockfile congelado, copia el código y corre `prisma generate` y `next build` con variables de compilación ficticias, solo para que el build no falle; después deja solo dependencias de producción. `APP_VERSION` entra como argumento de build.
3. **`runner`**: usuario `node`, copia `.next`, `node_modules`, `prisma` y `src` (el worker y el CLI se ejecutan con `tsx` desde `src`), crea `/app/files` y arranca con `pnpm start` (puerto 3000).

El `HEALTHCHECK` de la imagen pide `/api/health` y considera sano un 200 o un 503 (el servicio responde, aunque esté degradado). El contenedor `worker` no sirve HTTP, así que Compose le pone otro healthcheck: `src/jobs/healthcheck.mjs`, que mira el latido en la base. Diferencias con el spec (imagen `standalone` y `worker.js` compilado): [H-13 en los hallazgos](../superpowers/plans/2026-10-21-documentacion-hallazgos.md).

## Compose (`docker-compose.yml`)

Dos perfiles en el mismo archivo.

| Perfil | Servicios                                                                                                                             | Para qué                                                                                                                                                                                                                       |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `dev`  | `postgres` (PostgreSQL 16, publicado solo en `127.0.0.1` con un puerto propio, con una segunda base `citaagil_test` para las pruebas) | Desarrollo y CI: `pnpm db:up`, `pnpm db:down`.                                                                                                                                                                                 |
| `prod` | `db` (PostgreSQL 16, sin puertos publicados), `web`, `worker`                                                                         | Una instalación. `web` publica solo en `127.0.0.1` el puerto configurado, para el proxy inverso del host. `web` y `worker` comparten el volumen `files`, esperan a que la base esté sana y reinician solos (`unless-stopped`). |

El nombre del proyecto Compose de cada instalación es el de su directorio (lo fija `install.sh`); así los volúmenes y contenedores de dos instalaciones no se mezclan, ni con la base de desarrollo.

## Proxy inverso y tamaño de los comprobantes

`web` solo escucha en `127.0.0.1`; delante va el proxy del host (por ejemplo nginx con CloudPanel). `POST /api/payment-proofs` recibe la foto del comprobante: la aplicación acepta hasta 25 MB de archivo más el cuerpo multipart (`PROOF_MAX_UPLOAD_BYTES` y `MULTIPART_OVERHEAD` en `src/modules/payments/domain/`), así que el proxy debe permitir cuerpos de **al menos 26 MB** en esa ruta. El valor por defecto de nginx (`client_max_body_size 1m`) corta la subida con un 413 en HTML que la aplicación no genera; la pantalla lo muestra como «No se guardó nada.» y las fotos de celular nunca se guardan. La imagen se compacta después de aceptarla.

Después de cada despliegue que toque el proxy o cambie de servidor, sube un comprobante real desde un abono por transferencia, pasando por el proxy (no por `127.0.0.1`), y comprueba que se guarda.

## Instalar en el teléfono

Cita Ágil se puede agregar a la pantalla de inicio. El manifiesto está en `src/app/manifest.ts`: abre en `/inicio`, a pantalla completa, con fondo `#E2E7EC` (el `muted` del tema claro, un paso más oscuro que el fondo de la página). El icono es el logo fijo de Cita Ágil (`public/pwa/logo.jpg`), no el logo de la empresa ni el color principal de la instalación. El navegador registra `public/sw.js`; ese worker no guarda páginas ni la sesión, solo permite la instalación. En el teléfono: Android, menú del navegador y «Instalar aplicación» o «Agregar a la pantalla principal»; iPhone, Compartir y «Agregar a inicio». Hace falta HTTPS, como en staging.

## Scripts de `scripts/ops/`

Todos se ejecutan en el host, no dentro de un contenedor.

| Script          | Uso                                                                                                  | Qué hace                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `install.sh`    | `PLAN=max MAX_VENUES=5 MAX_USERS=20 install.sh <directorio> <imagen:versión> <url de la app> [modo]` | Crea el directorio de la instalación, copia el `docker-compose.yml`, genera un `.env` nuevo desde `scripts/ops/.env.template` con contraseña de base y secreto de sesión aleatorios (permisos 600; si ya existe, no lo toca), levanta la base, aplica las migraciones (`prisma migrate deploy`), levanta `web` y `worker` y espera a que `/api/health` responda. Exige `PLAN`, `MAX_VENUES` y `MAX_USERS` en el entorno. Se niega a seguir si el proyecto Compose se llamara como el de desarrollo. Un `.env` que ya existe necesita las líneas `PLAN`, `MAX_VENUES` y `MAX_USERS` antes del siguiente despliegue, o el proceso no arranca. |
| `backup.sh`     | `backup.sh <directorio> <destino>`                                                                   | Respaldo consistente: primero `pg_dump` en formato personalizado (instantánea de una transacción) y después un `tar` de los archivos. El orden importa: los PDF son inmutables y solo se añaden, así que todo documento del volcado tiene archivo. Escribe `LATEST` con la marca de tiempo.                                                                                                                                                                                                                                                                                                                                                 |
| `restore.sh`    | `restore.sh <directorio de una instalación vacía> <respaldo> [marca]`                                | Solo sobre una instalación recién creada con `install.sh` y sin uso. Detiene `web` y `worker`, restaura la base en una base temporal y la renombra, restaura los archivos, aplica migraciones, levanta los servicios y corre `pnpm cli verify-restore`. Para ensayos, instalar con el modo `rehearsal`.                                                                                                                                                                                                                                                                                                                                     |
| `ci-smoke.sh`   | `ci-smoke.sh`                                                                                        | Prueba de humo de operación en CI: construye la imagen, instala, crea un propietario, verifica `/api/health`, respalda, instala una segunda instalación, restaura y verifica.                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `.env.template` | —                                                                                                    | Plantilla del `.env` de una instalación (marcadores de posición, no valores).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

En CI (`.github/workflows/ci.yml`) corren los trabajos `quality` (versiones, lint, tipos, formato, pruebas unitarias), `db` (pruebas con PostgreSQL), `build` y `ops-smoke` (en `main` o con la etiqueta `ops`).

### Planeado (V9)

| Pieza                                       | Etiqueta      | Qué hará                                                                                                                                             |
| ------------------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `upgrade.sh`                                | Planeado (V9) | Actualización con ventana de mantenimiento: modo mantenimiento, apagado ordenado del worker, respaldo, nueva imagen, migraciones, humo y reapertura. |
| `healthcheck.sh`                            | Planeado (V9) | Supervisión desde el host: salud, antigüedad del último respaldo y alerta a un webhook.                                                              |
| Instalación demo, `seed-demo`, `reset-demo` | Planeado (V9) | Una instalación más con la misma imagen y datos ficticios. Ver [trabajos](trabajos.md#comandos-planeados).                                           |
| Respaldo a destino externo y retención      | Planeado (V9) | Copia a un almacenamiento externo con retención de respaldos diarios y semanales.                                                                    |

## Semilla y vaciado locales

Herramienta de **desarrollo**, no de producto: deja la instalación local casi nueva o la llena con datos sintéticos relativos al día de la corrida. No es el onboarding (V8) ni la instalación demo de V9 (`seed-demo`). El código vive en `src/seed/` (entra en la imagen para que V9 lo reutilice; la aplicación no lo importa); las entradas son `scripts/dev/seed-local.ts` y `scripts/dev/wipe-local.ts`, y el diseño está en el [spec de semilla y vaciado](../superpowers/specs/2026-10-29-seed-dev-wipe-design.md).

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

## Salud del sistema

`GET /api/health` (`src/app/api/health/route.ts`) responde JSON con `status`, `version`, `db`, la última migración aplicada, la antigüedad en segundos del latido `worker.heartbeat` y la del latido `holds.expire`.

| Estado     | Código HTTP | Cuándo                                                                              |
| ---------- | ----------- | ----------------------------------------------------------------------------------- |
| `ok`       | 200         | La base responde y el latido del worker tiene 300 segundos o menos y reportó éxito. |
| `degraded` | 503         | La base responde, pero no hay latido, tiene más de 300 segundos o reportó fallo.    |
| `down`     | 503         | La base no responde.                                                                |

El healthcheck del contenedor `worker` (`src/jobs/healthcheck.mjs`) aplica el mismo criterio sobre el mismo latido. Los registros se escriben como JSON a la salida estándar con `pino` (`src/lib/logger.ts`), con las variables y cabeceras sensibles redactadas.

## Variables de entorno

Se validan con Zod al arrancar (`src/lib/config.ts`); si falta una obligatoria o es inválida, el proceso no arranca y dice cuál. El archivo `.env.example` del repositorio es la plantilla para desarrollo.

| Variable                                                      | Obligatoria                     | Para qué sirve                                                                                                                                                                        |
| ------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                | Sí                              | Cadena de conexión a PostgreSQL.                                                                                                                                                      |
| `BETTER_AUTH_SECRET`                                          | Sí (32 caracteres o más)        | Secreto con que Better Auth firma las sesiones.                                                                                                                                       |
| `BETTER_AUTH_URL`                                             | Sí                              | URL base de la autenticación.                                                                                                                                                         |
| `APP_URL`                                                     | Sí                              | URL pública de la aplicación; es el único origen de confianza para la autenticación y la base de los enlaces de recuperación.                                                         |
| `APP_MODE`                                                    | Sí                              | `production`, `rehearsal` (ensayo: fuerza el proveedor de WhatsApp simulado y apaga el correo) o `dev`. Las propuestas visuales `/prototipo` solo se muestran en `dev` y `rehearsal`. |
| `PLAN`                                                        | Sí                              | `starter`, `plus` o `max`. Junto con los topes define el plan de la instalación.                                                                                                      |
| `MAX_VENUES`                                                  | Sí                              | Tope de salones. En el ejemplo de Max son 5.                                                                                                                                          |
| `MAX_USERS`                                                   | Sí                              | Tope de usuarios. En el ejemplo de Max son 20.                                                                                                                                        |
| `FILES_DIR`                                                   | Sí                              | Carpeta de los archivos (PDF emitidos, logo y comprobantes de abonos). En contenedor es el volumen `files`.                                                                           |
| `WHATSAPP_PROVIDER`                                           | Sí                              | `fake` o `lebytek`. Hoy solo se valida; el envío llega con V5.                                                                                                                        |
| `LEBYTEK_API_URL`, `LEBYTEK_API_TOKEN`, `LEBYTEK_INSTANCE_ID` | Solo con el proveedor `lebytek` | Datos de la cuenta del proveedor. Si se elige `lebytek` y falta alguno, el arranque falla. Hoy ningún código los usa.                                                                 |
| `SMTP_URL`                                                    | No                              | Servidor de correo. Hoy no se envía correo: si está definida, el sistema solo avisa en el registro que el envío no está implementado.                                                 |
| `ALERT_WEBHOOK_URL`                                           | No                              | Destino de alertas. Hoy solo se valida; la supervisión que lo usa es de V9.                                                                                                           |
| `LOG_LEVEL`                                                   | No (`info`)                     | Nivel de registro: `fatal`, `error`, `warn`, `info`, `debug` o `trace`.                                                                                                               |
| `APP_VERSION`                                                 | No (`dev`)                      | Versión que reporta `/api/health` y que lleva cada línea de registro. La fija la imagen.                                                                                              |
| `NODE_ENV`                                                    | No                              | La define Next y el contenedor. En producción activa cookies seguras y el límite de peticiones de la autenticación.                                                                   |

Variables de la instalación con Compose (las lee `docker-compose.yml`, no la aplicación): `CITAAGIL_IMAGE` (imagen y versión), `WEB_PORT` (puerto local de `web`), `POSTGRES_USER`, `POSTGRES_PASSWORD` y `POSTGRES_DB` (la base del perfil `prod`) y `COMPOSE_PROJECT_NAME` (la agrega `install.sh`). Variables de desarrollo y pruebas: `TEST_DATABASE_URL` (base de las pruebas con PostgreSQL) y `OPERATOR` (nombre del operador para el CLI).

Con `APP_MODE` en `rehearsal`, la configuración fuerza `WHATSAPP_PROVIDER` a `fake` y descarta `SMTP_URL`, aunque el `.env` los defina. El plan se valida igual: sin las tres variables, o si no cuadran, el proceso no arranca.

`src/lib/plan.ts` es quien responde, ya con el entorno validado, qué áreas están encendidas y si cabe otro salón o usuario.

| Plan                     | `MAX_VENUES` | `MAX_USERS` |
| ------------------------ | -----------: | ----------: |
| `starter`                |            1 |           3 |
| `plus`                   |            3 |           8 |
| `max`                    |            5 |          20 |
| `max` con n pasos, n ≥ 1 |        5 + n |     20 + 6n |

El ejemplo local, la demo y `.env.example` traen Max 5/20. Siete salones son `PLAN=max`, `MAX_VENUES=7`, `MAX_USERS=32`. Plus con 10 usuarios no arranca. `MAX_VENUES` por debajo de 5 con `PLAN=max` tampoco.

## Migraciones y datos

- Se aplican con `pnpm db:deploy` (`prisma migrate deploy`). `install.sh` y `restore.sh` lo hacen por ti. En desarrollo: `pnpm db:migrate` crea una migración y `pnpm db:reset` reinicia la base.
- Una migración por tarea, solo hacia adelante; no se editan las ya aplicadas. Ver [datos](datos.md).
- El volcado de la base incluye el esquema `pgboss`, las tablas de autenticación y las secuencias de folios.

## Recuperar el acceso

Sin correo configurado, el acceso se recupera desde el CLI: `reset-access` imprime un enlace de un solo uso de 30 minutos. Ver [trabajos](trabajos.md#comandos-del-cli).
