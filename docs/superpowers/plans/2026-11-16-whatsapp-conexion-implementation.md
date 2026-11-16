# Conexión de WhatsApp por instalación — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: usa `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans` para ejecutar este plan tarea por tarea. Los pasos usan casillas (`- [ ]`). Lee primero `AGENTS.md`, el diseño y este plan.

**Goal:** adaptador de Green API, operación de conexión (estado y QR) en los dos proveedores, pantalla Configuración → WhatsApp para el Propietario en Max, y acción de consola para dar de alta proveedor, instancia y token en el `.env` de una instalación.

**Architecture:** credenciales en el `.env` (como hoy); `whatsapp-remote.sh` las escribe con los secretos por stdin y recrea `web` y `worker`. `WhatsAppProvider` suma `idempotent` y `connection()`. La pantalla solo lee estado y QR desde el servidor.

**Tech Stack:** Next.js (versión del repo, leer `node_modules/next/dist/docs` antes de rutas o Server Actions), Zod, Vitest (`--project unit` / `db`), Bash + `lib/comun.sh`, consola Node sin dependencias (`node:test`). Sin migración Prisma.

**Spec:** `docs/superpowers/specs/2026-11-16-whatsapp-conexion-design.md`. Producto: §8.1, §8.1.1, D-24, D-29 en `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md`.

**Requisitos y criterios:** diseño §§1–6 y CA 1–7; §8.1 (consecuencia c, idempotencia); D-24 (área `whatsapp` solo en Max); D-25 y CA-25 (revisión renderizada).

## Global Constraints

- **Rama** desde `main` actualizado: `git fetch origin && git checkout -b feat/whatsapp-conexion origin/main`. Sin PR hasta que el usuario lo pida.
- **Secretos:** ningún token en argumentos, bitácoras, `datos.json` de la consola, respuestas al navegador ni pruebas con valores reales. En pruebas, tokens de mentira (`tok-prueba`).
- Llamadas al proveedor **fuera de transacciones** y con `WHATSAPP_HTTP_TIMEOUT_MS`.
- **Español** en UI, mensajes y bitácoras. Táctil ≥ 44 px, tokens semánticos (D-25).
- Prettier: correr `prettier --write` sobre lo tocado antes de cada commit (la CI falla por formato).
- `pnpm` puede no estar en el PATH: `export PATH="$PWD/node_modules/.bin:$PATH"` y llamar `tsc`, `eslint`, `vitest`, `prisma` directo.
- Pruebas de shell con bash ≥ 4: `docker run --rm -v "$PWD":/w -w /w bash:5 bash scripts/ops/tests/<archivo>.test.sh` (con `apk add util-linux coreutils` si hace falta `flock`/`timeout`).
- VPS: nada sin OK del usuario en el momento (Task 8).
- Un commit por tarea: `feat|test|docs(whatsapp|consola|ops): …`.

## File Map

| Archivo | Cambio | Task |
|---|---|---|
| `src/lib/config.ts`, `.env.example`, `scripts/ops/.env.template` | `greenapi` y sus variables | 1 |
| `src/modules/notifications/providers/types.ts`, `lebytek.ts`, `fake.ts`, `index.ts` | `idempotent`, `connection()` | 2 |
| `src/modules/notifications/providers/greenapi.ts` (nuevo) | Adaptador | 3 |
| `tests/unit/greenapi-provider.test.ts` (nuevo), `tests/unit/lebytek-provider.test.ts` | Pruebas de adaptadores | 2, 3 |
| `src/usecases/send-reminder.ts` + prueba db | Sin reintento de `uncertain` en proveedor no idempotente | 4 |
| `src/cli/commands/whatsapp.ts` (nuevo), `src/cli/index.ts` | `cli whatsapp status` | 5 |
| `src/lib/authz/*` | Acción `whatsapp.connect` (solo P) | 6 |
| `src/app/(app)/(v0)/configuracion/whatsapp/*` (nuevo), `config-items.ts` | Pantalla | 6 |
| `scripts/ops/whatsapp-remote.sh` (nuevo), `scripts/ops/tests/whatsapp-remote.test.sh` | Escribir `.env` y recrear | 7 |
| `scripts/ops/consola/{envfile,acciones,paginas,metricas,servidor}.mjs` + pruebas | Sección WhatsApp en la ficha | 7 |
| Spec §8.1, `docs/decisions.md`, `docs/funciones/mensajes-whatsapp.md`, `docs/tecnica/operacion.md`, `docs/manual/propietario.md`, `docs/qa/` | Docs | 8 |

---

### Task 1: Variables de Green API en la configuración

**Requisitos:** diseño §1; CA 1.

**Files:** `src/lib/config.ts`, `.env.example`, `scripts/ops/.env.template`, prueba unitaria de config existente (buscar `parseEnv` en `tests/unit`).

- [ ] Prueba primero: `WHATSAPP_PROVIDER=greenapi` sin `GREENAPI_*` lanza «Configuración inválida: WHATSAPP_PROVIDER=greenapi requiere GREENAPI_API_URL, GREENAPI_ID_INSTANCE y GREENAPI_API_TOKEN»; con las tres, arranca; en `rehearsal` se fuerza `fake`.
- [ ] `WHATSAPP_PROVIDER: z.enum(['fake', 'lebytek', 'greenapi'])`; `GREENAPI_API_URL` (url), `GREENAPI_ID_INSTANCE` (dígitos), `GREENAPI_API_TOKEN` (min 1), todas opcionales.
- [ ] `.env.example` y `.env.template`: las tres comentadas, debajo de las de Lebytek. Comprobar que `release.sh` no las cuenta como obligatorias (la regla busca `^\+[A-Z_]+=(__[A-Z_]+__)?$`; comentadas no cuentan).
- [ ] `tsc`, `eslint`, `vitest run --project unit <prueba>`. Commit.

### Task 2: `idempotent` y `connection()` en la interfaz; Lebytek y simulado

**Requisitos:** diseño §2 (idempotencia), §3; CA 4.

**Files:** `providers/types.ts`, `lebytek.ts`, `fake.ts`, `index.ts`, `tests/unit/lebytek-provider.test.ts`.

- [ ] Tipos `ConnectionState` (diseño §3) y en `WhatsAppProvider`: `readonly idempotent: boolean`, `connection(): Promise<ConnectionState>`.
- [ ] Simulado: `idempotent: true`, `connection()` → `{ state: 'connected' }`.
- [ ] Lebytek: `idempotent: true`. `connection()` = `GET {base}/instances/{id}` (mismo `Authorization`); mapa de estados del diseño §3; si `waiting_qr`, `GET /instances/{id}/qr` → `{ qr, expiresAt }`; `409` con «already authorized» → `connected`; `401/403` → `error` «Token inválido»; red o tiempo → `error` «Sin respuesta del proveedor».
- [ ] Validar la imagen: si `qr` no empieza con `data:image/`, se envuelve como `data:image/png;base64,`; > 200 KB → `error`.
- [ ] Pruebas con `fetchImpl` simulado: cada estado, QR presente, 409, 401 y tiempo agotado. Commit.

### Task 3: Adaptador de Green API

**Requisitos:** diseño §2, §3; CA 2.

**Files:** `providers/greenapi.ts` (nuevo), `providers/index.ts`, `tests/unit/greenapi-provider.test.ts` (nuevo).

- [ ] Pruebas primero con `fetchImpl` simulado:
  - `send`: URL `{url}/waInstance{id}/sendMessage/{token}`, cuerpo `{ chatId: '52XXXXXXXXXX@c.us', message }`; 200 con `idMessage` → `accepted`; 200 sin `idMessage` → `uncertain`; 401/403 → `rejected AUTH`; 400 → `rejected VALIDATION`; 429 y 466 → `throttled` (con `retry-after` si viene); 500 → `transient`; tiempo agotado → `uncertain`.
  - `getStatus`: `getMessage` con `{ chatId, idMessage }`; mapa del diseño §2. Como `getStatus` solo recibe el id, el adaptador codifica `providerMessageId` como `<chatId>|<idMessage>` y lo separa al consultar.
  - `connection`: `getStateInstance` y `qr` según el diseño §3.
- [ ] Implementar con `idempotent: false`. La URL base sin barra final; el token nunca en mensajes de error (los `detail` dicen `HTTP <código>`).
- [ ] `index.ts`: `greenapi` crea el adaptador con las tres variables. Commit.

### Task 4: Incierto sin reintento en proveedor no idempotente

**Requisitos:** diseño §2; CA 3; §8.1 consecuencia c.

**Files:** `src/usecases/send-reminder.ts`, prueba db de envíos (buscar las de `send-reminder` en `tests/db`).

- [ ] Prueba primero (db): con un proveedor de prueba `idempotent: false` que devuelve `uncertain`, el mensaje queda `UNCERTAIN` en el primer intento, sin reprogramar otro intento. Con `idempotent: true` el comportamiento actual no cambia (las pruebas existentes siguen verdes).
- [ ] En la rama `uncertain` de `send-reminder`, si `!provider.idempotent`, escribir `UNCERTAIN` como hace hoy al cerrar la ventana de 24 h, con detalle «El proveedor no permite reintentar sin duplicar; concilia en Mensajes».
- [ ] Revisar que «reenviar como nuevo» (`message.reconcile`) sigue funcionando igual para Green API. Commit.

### Task 5: `cli whatsapp status`

**Requisitos:** diseño §5 (CLI); CA 5.

**Files:** `src/cli/commands/whatsapp.ts` (nuevo), `src/cli/index.ts`, prueba unitaria del comando.

- [ ] `cli whatsapp status [--json]` → `{ v: 1, provider, instance, state, detail }`; `instance` = `LEBYTEK_INSTANCE_ID` o `GREENAPI_ID_INSTANCE` (no secreto); nunca imprime token ni QR. Salida 0 con cualquier estado; 1 si la config es inválida.
- [ ] Añadir `whatsapp` al uso de `cli/index.ts`. Prueba con un proveedor inyectado. Commit.

### Task 6: Pantalla Configuración → WhatsApp

**Requisitos:** diseño §4; CA 4 y 7; D-24; D-25/CA-25.

**Files:** `src/lib/authz/*` (acción nueva), `src/app/(app)/(v0)/configuracion/whatsapp/page.tsx` (+ componente cliente para refresco), `config-items.ts`, pruebas de authz y de `configItems`.

- [ ] Acción `whatsapp.connect` solo Propietario; prueba de la matriz (P sí; A, V no).
- [ ] `configItems`: entrada «WhatsApp» · «Número que manda los avisos» solo con `areaOn(plan, 'whatsapp')`; prueba por plan.
- [ ] Página (Server Component): `requireCtx()` → `assertArea(plan, 'whatsapp')` → `authorize(ctx, 'whatsapp.connect')` → `getWhatsAppProvider().connection()` (fuera de transacción). Cabecera `Cache-Control: no-store` (consultar en `node_modules/next/dist/docs` cómo se fija en esta versión).
- [ ] Estados y textos del diseño §4 (conectado, esperando QR con pasos, iniciando, error, sin configurar, simulado). «Sin configurar» = producción con `fake`. «Simulado» = `APP_MODE` `rehearsal` o `dev`.
- [ ] Refresco: componente cliente que llama `router.refresh()` cada 15 s solo mientras el estado sea `waiting_qr` o `starting`; botón «Actualizar código» (≥ 44 px).
- [ ] QR como `<img>` con `alt="Código QR para vincular WhatsApp"`, ancho máximo 280 px, centrado.
- [ ] Revisión renderizada en 390×844 y 1280×800 con cada estado (proveedor simulado con estado forzado por una variable de prueba solo en `dev`, o un proveedor de prueba inyectado): carga, error, contenido. Anotar en el cierre. Commit.

### Task 7: Consola y `whatsapp-remote.sh`

**Requisitos:** diseño §5, §6; CA 5 y 6.

**Files:** `scripts/ops/whatsapp-remote.sh` (nuevo), `scripts/ops/tests/whatsapp-remote.test.sh` (nuevo), `scripts/ops/consola/envfile.mjs`, `acciones.mjs`, `paginas.mjs`, `metricas.mjs`, `servidor.mjs` y sus pruebas `consola-*.test.mjs`.

- [ ] **Script, prueba primero** (docker y curl falsos, como las demás suites): `whatsapp-remote.sh <cliente>` lee stdin `CLAVE=valor`; acepta solo `WHATSAPP_PROVIDER` y las claves del proveedor; rechaza claves de más y valores con salto de línea, comillas, `$` o espacios; respalda `.env` en `.env.antes-whatsapp` (600); escribe con `envset`; al cambiar de proveedor borra las claves del anterior; `up -d --force-recreate web worker`; espera salud; si no sana restaura y sale 4; si sana, `cli_web whatsapp status --json` a la bitácora y `RESULTADO: whatsapp <proveedor> · <estado>`, salida 0. Comprobar en la prueba que el token no aparece en la salida.
- [ ] `envfile.mjs`: sumar `WHATSAPP_PROVIDER`, `LEBYTEK_INSTANCE_ID`, `GREENAPI_ID_INSTANCE`, `GREENAPI_API_URL` a `CLAVES` (nunca un `*_TOKEN`); prueba que un `*_TOKEN` del `.env` no se lee.
- [ ] `metricas.mjs`: fuente `whatsapp` con `cli_web whatsapp status --json`, en la fila de CLI de la instalación (después de `landing`, uno a la vez).
- [ ] `acciones.mjs`: acción `whatsapp` con validación (proveedor; URL https; instancia `[A-Za-z0-9_-]{1,64}`; token sin espacios, 8 a 256). Los pasos pasan el token por **stdin** del proceso (revisar que `ejecutar`/`trabajos` permiten stdin; si no, agregarlo) y el `datos.json` del trabajo guarda solo proveedor e instancia. Sin «Reintentar con los mismos datos» para esta acción.
- [ ] `paginas.mjs`: sección WhatsApp en la ficha (proveedor, instancia, estado) y el formulario con revisión (token enmascarado `••••1234`).
- [ ] `node --test scripts/ops/consola-*.test.mjs`, shellcheck, prueba de shell en `bash:5`. Commit.

### Task 8: Documentación y puerta en el VPS

**Requisitos:** playbook «Documentar una entrega»; CA 2, 5, 7.

- [ ] Spec §8.1: Green API como segundo proveedor, `idempotent`, conexión por QR, «(cambio aprobado por el usuario, 2026-11-15)»; `docs/decisions.md` (fila nueva o ampliación de §8.1/D-29).
- [ ] `docs/funciones/mensajes-whatsapp.md` (regla nueva de conexión y del incierto en Green API), `docs/manual/propietario.md` (cómo vincular el teléfono), `docs/tecnica/operacion.md` (acción de consola, variables, `whatsapp-remote.sh`, códigos de salida), `docs/qa/` (casos de la pantalla). `docs:check` en verde.
- [ ] **Con OK del usuario:** `subir-ops.sh`, configurar una instalación de prueba (staging) con una instancia real de Green API y otra de Lebytek si hay; vincular por QR; mandar un aviso real; anotar resultado (incluye si México pide `52` o `521`).

## Verificación de cierre (coordinador)

- `tsc`, `eslint`, `prettier --check`, `vitest run --project unit`, `vitest run --project db`, `node --test scripts/ops/consola-*.test.mjs`, suites de shell, `docs:check`, `next build`.
- Revisión renderizada de la pantalla (Task 6) y puerta del VPS (Task 8) anotadas en `docs/status.md`.
