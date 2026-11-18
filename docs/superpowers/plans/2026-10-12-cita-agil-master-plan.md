# Cita Ágil — Plan maestro de implementación (índice de entregas V0–V9)

> **For agentic workers:** este documento es el índice. Cada entrega tiene (o tendrá) su propio plan ejecutable en `docs/superpowers/plans/2026-10-12-vN-<nombre>.md`. Ejecuta solo planes de entregas cuyos predecesores estén integrados. REQUIRED SUB-SKILL para cada plan: `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans`.

**Goal:** Construir Cita Ágil (single tenant, varios salones) en diez entregas verticales verificables, priorizando el recorrido cliente → reserva → anticipo → saldo → contrato antes de ampliar módulos.

**Architecture:** Monolito modular Next.js 16 App Router + worker pg-boss en el mismo repositorio e imagen; casos de uso en `src/usecases/` que abren una transacción Prisma, bloquean la fila `events`, aplican idempotencia y coordinan servicios de módulo; invariantes críticas en PostgreSQL (exclusión de rangos, FK compuesta, únicos).

**Tech Stack:** TypeScript 5.9.3 · Next.js 16.4.6 · React 19.3.0 · Prisma 7.10.0 + `@prisma/adapter-pg` · PostgreSQL 16 + `btree_gist` · Better Auth 1.7.7 · pg-boss 12.37.1 · Zod 4.6.7 · React Hook Form 7.90.0 · Tailwind 4.3.3 + shadcn · `@react-pdf/renderer` 4.9.0 · `react-big-calendar` 1.20.0 · Vitest 5.0.4 · Playwright 1.64.0 · pnpm 12.11.2 · Docker Compose.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (r4). Continuidad: `AGENTS.md`, `docs/status.md`, `docs/decisions.md`. El plan argumenta desde el spec; cada ejecutor lee ambos.

## Global Constraints (copiadas del spec; aplican a todas las entregas)

- Versiones **exactas** en `package.json` (sin `^`/`~`), lockfile pnpm commiteado. `prisma`, `@prisma/client`, `@prisma/adapter-pg` = `7.10.0`. Prohibido `pnpm add prisma` sin versión (`prisma@latest` instala 8 RC). CI falla si `prisma` ≥ 8.
- TypeScript `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`.
- Node ≥ 22.12 (`.nvmrc` = `24`).
- Dinero: `bigint` centavos en servidor; `BIGINT` en BD; cadena decimal entera en JSON; `parseMoney` para entrada; `applyBps` half-up simétrico; nunca `number` para importes salvo formateo con `assertSafeInteger`.
- Tiempo: toda conversión en `src/lib/time`; zona del evento congelada; prohibido `new Date(y, m, d)` con offsets fijos; `Occupancy.period` es `tstzrange [)`.
- Permisos: `ctx` solo desde `requireCtx()` (sesión en servidor); `authorize(ctx, action, venueId?)` en cada query, action y route handler; nunca confiar en `venueIds` del cliente.
- Concurrencia: `READ COMMITTED`; `SELECT … FOR UPDATE` de `events` antes de leer saldos o mutar hijos; escrituras condicionales por estado; reintento solo ante `40P01`/`40001`; llamadas externas fuera de transacciones.
- Idempotencia: `withIdempotency(tx, { scope, key, actorId, request }, run)` en toda mutación monetaria o de emisión; misma clave + payload distinto → `IDEMPOTENCY_MISMATCH`.
- Módulos: `src/modules/<m>/{domain,service.ts,queries.ts,schemas.ts,components}`; un módulo no escribe tablas ajenas; solo `src/usecases/*` coordinan varios servicios con la misma `tx`; `reports` puede leer cualquier tabla con `scopeFilter(ctx)`.
- Nada se borra físicamente salvo la categoría "operativos eliminables" (I-10). Auditoría en la misma transacción (I-09).
- Español en UI, MXN, etiquetas textuales además de color, táctil ≥ 44 px, nunca éxito antes de confirmar en servidor. Colores solo por tokens semánticos (D-25). Pantalla de negocio: DoD incluye revisión renderizada móvil+escritorio (carga, error, vacío, overflow).
- Demo = instalación aparte, misma imagen (`APP_MODE=rehearsal`). Módulos conmutables por instalación (D-24), sin forks ni plataforma de suscripciones.
- Cada tarea cita `R-xx`/`CA-xx`. El coordinador registra el cierre en `docs/status.md` (implementado ≠ verificado). Los subagentes no sobrescriben `AGENTS.md`, `docs/status.md` ni `docs/decisions.md`.
- Pruebas de integridad y concurrencia contra PostgreSQL real; carreras con dos conexiones y sincronización explícita.
- Un solo responsable integra `prisma/schema.prisma` y `prisma/migrations/`; una migración por tarea; prohibido editar migraciones aplicadas.
- Commits pequeños con mensajes `feat|fix|test|chore|docs(scope): …`.

---

## Entregas, dependencias y criterios

```mermaid
flowchart LR
    V0[V0 Fundamentos] --> V05[V0.5 Sistema visual]
    V05 -->|aprobacion visual| V1[V1 Clientes y calendario]
    V1 --> V2[V2 Ocupacion y apartados]
    V2 --> V3[V3 Pagos y saldo]
    V3 --> V4[V4 Documentos PDF]
    V4 --> Recorrido{{Recorrido completo}}
    Recorrido --> V5[V5 Citas y WhatsApp]
    V5 --> V55[V5.5 Shell y sistema de interfaz]
    V55 --> V6[V6 Comisiones, gastos, caja]
    Recorrido --> V6
    V6 --> V65[V6.5 Pantallas pendientes]
    V5 --> V7[V7 Panel y reportes]
    V6 --> V7
    V7 --> V8[V8 Onboarding y movil]
    V8 --> V9[V9 Operacion completa]
```

| Entrega | Plan | Produce (contratos que las siguientes consumen) | CA |
|---|---|---|---|
| **V0 Fundamentos** | `2026-10-12-v0-foundation.md` (escrito) | Repo, Compose dev/CI, `lib/{config,errors,result,money,time,db,authz}`, Prisma 7 + migración inicial (`Company`, `Settings`, `User`+auth, `Venue`, `UserVenueAssignment`, `Occupancy` con exclusión, `IdempotencyRecord`, `AuditLog`, `WorkerHeartbeat`), Better Auth con `requireCtx()`, `withIdempotency`, `audit.record`, módulos `settings`, `venues`, `auth-access` (servicios + páginas mínimas con tokens CSS, sin hex de marca), worker pg-boss mínimo con `fromPrisma(tx)`, `/api/health`, CLI `create-owner`/`reset-access`/`verify-restore`, Dockerfile, compose de producción, `install.sh`/`backup.sh`/`restore.sh` para instalación vacía, CI. `AGENTS.md` ya existe: Task 21 actualiza comandos y README | CA-2 (básico), CA-10 (parcial), CA-14 (checks), CA-21, CA-22, CA-23 (actor), CA-9 (dinero/tiempo) |
| **V0.5 Sistema visual** | `2026-10-13-v0.5-implementation.md` (TDD). Alcance: `2026-10-12-v0.5-visual-system.md`. Referencia visual aprobada: `docs/superpowers/proposals/2026-10-12-v0.5-propuesta-visual.html` | Tokens semánticos, contraste, persistencia de marca (nombre, logo, color, menú claro/oscuro, preview/reset), `enabledModules` (D-24), propuestas `/prototipo/{inicio,calendario,evento}` móvil+escritorio. **Puerta:** aprobación visual del usuario en `docs/status.md` | CA-25, CA-26 |
| **V1 Clientes y calendario (lectura)** | ejecutado y en `main` (`docs/superpowers/plans/2026-10-14-v1-clientes-calendario-implementation.md`) | `customers`, `events` `DRAFT`/`QUOTED`, captura rápida, calendario lectura, shell. Reutiliza tokens y apariencia. DoD de pantalla §7.1. El aviso de teléfono duplicado solo informa y permite crear otro; no elige al existente | CA-1 (clientes/eventos), CA-11 (parcial), CA-25 (DoD) |
| **V2 Ocupación y apartados** | ejecutado y en `main` (`2026-10-15-v2-ocupacion-apartados-implementation.md`) | `scheduling`: `computePeriod`, `holdEvent`, `rescheduleEvent` (UPDATE en sitio), `cancelEvent` con `cancellationChargeAmount`, `confirmWithoutDeposit`, `extendHold`, `expireHoldIfDue` (cron + en línea), `completeEvent`, `ADMIN_BLOCK`, FK compuesta `occupancies(event_id, venue_id)`, re-apartar `EXPIRED`. **Entrada de UX acordada el 2026-10-14 (no es fusión):** al escribir el teléfono en el alta y en la captura, consultar antes de guardar y poder elegir el cliente ya existente; desde la ficha de cliente, crear un evento. Crear una cita desde esa ficha se discute en el mismo brainstorm: el módulo de citas sigue en V5. Pruebas de ese flujo: Vitest de servicio/caso de uso y Playwright del recorrido en pantalla | CA-2, CA-3 (sin pagos), CA-5, CA-14, CA-23 |
| **V3 Pagos y saldo** | ejecutado en `v3a-pagos` y `v3b-devoluciones` | `payments`: `registerPayment`, `reversePayment`, `registerRefund`/`voidRefund`, saldo, "Apartar y abonar", "Extender y abonar". Corrección posterior: con cobrado > 0 el vendedor agrega paquete o servicio del catálogo sin motivo, y no quita líneas (D-26) | CA-3 (con pagos), CA-4, CA-16, CA-17, CA-12 (asientos) |
| **V4 Documentos** | ejecutado y en `main` (`2026-10-19-v4a-documentos-implementation.md`, `2026-10-19-v4b-documentos-implementation.md`) | `documents`: plantillas, recibo por pago, folios, PDF. El recibo muestra Pendiente, Aceptado o Rechazado. En esta entrega todos salen Pendiente; V6 vuelve a emitirlos al aceptar o rechazar (D-27). Decide O-02 y O-04 | CA-6, CA-20 |
| **Recorrido completo** | — | Playwright móvil: onboarding mínimo → cliente → captura → apartar → abono → confirmación → contrato | CA-11 (parcial) |
| **V5 Citas y WhatsApp** | ejecutado y en `main` (`f4fd894`). Alcance: `2026-10-20-v5-citas-whatsapp-scope.md` y plan `2026-10-20-v5-citas-whatsapp-implementation.md` | Igual; `enabledModules.notifications=false` oculta Mensajes y no encola (D-24). Misma imagen; demo no se semilla aquí | CA-7, CA-15, CA-19 |
| **V5.5 Shell y sistema de interfaz** | `2026-10-21-v5.5-front-sistema-implementation.md` (escrito; corregido tras revisión, pendiente de aprobación para ejecutar). Predecesor: V5 en `main` y Next sin avisos de seguridad (`pnpm build` en exit 0) | Un solo shell en `(app)/layout.tsx`, navegación por modelo (`nav.ts`), primitivas `src/components/ui/`, tokens de control y foco, retícula responsive; migra Inicio, Calendario, Detalle, Clientes, Configuración, Citas, Mensajes y Más; Inicio con contrato `HomeKpi`/`HomePending` para V6/V7. Sin backend, migración ni dependencias nuevas; absorbe los menores de la revisión renderizada de V5. **Pausa de aprobación visual del usuario tras la Task 5** (rehace pantallas que V0.5 aprobó) | CA-25, CA-11 (parcial), CA-1 (alcance sin cambios) |
| **V6a Comprobantes y revisión** | ejecutado y en `main` (`2026-10-23-v6a-comprobantes-revision-implementation.md`) | Comprobante de transferencia o depósito y cola Aceptar / Rechazar / Saltar. Hasta aceptar, ese abono no cuenta ni confirma. El efectivo cuenta al momento (D-27) | CA-27 |
| **V6b Caja, gastos y comisiones** | ejecutado y en `main` (`56f558c`). Alcance `2026-10-24-v6b-caja-gastos-comisiones-scope.md`. Plan `2026-10-24-v6b-caja-gastos-comisiones-implementation.md` | Vista `cash_movements`, Cobros (movimientos y por día), gastos y su anulación, pantallas de comisiones, ajuste manual, pago al vendedor y su anulación, 10 % por defecto (H-34) | CA-12 (completo), CA-13, CA-18 |
| **V6.5 Pantallas pendientes** | hecho y en `main` (plan `2026-10-27-v6.5-pantallas-pendientes-implementation.md`) | Piezas que necesitan consultas, acciones o decisiones que hoy no existen: políticas, catálogo editable, edición de salón, roles/asignaciones/archivo de equipo, enlace de recuperación del propietario, perfil, y el pendiente a 7/30 días de Inicio. Cobros del periodo, flujo neto, comisión sobre la base y mensajes inciertos pasan a V6b. Se planea después de V6b | H-06, H-12, H-15, H-16, H-17 (documentación), CA-8 (parcial) |
| **V7 Panel y reportes** | ejecutado en `main` (`ea73a5d`) | Plan `docs/superpowers/plans/2026-10-26-v7-panel-reportes-implementation.md`. Alcance `docs/superpowers/specs/2026-10-26-v7-panel-reportes-design.md`. Spec r8. Sin migración | CA-8 |
| **V8 Onboarding y móvil** | onboarding en `main` (PR 16, `02ac1bf`); pulido móvil con plan `2026-11-03-pulido-movil-implementation.md`, sin empezar | Onboarding por plan (Starter 4 pasos, Plus y Max 6; paso Empresa reutiliza apariencia V0.5), bloqueo de zona, pulido móvil. No rediseña tokens | CA-11 (completo) |
| **V9 Operación completa** | diseño aprobado `docs/superpowers/specs/2026-11-03-v9-actualizaciones-controladas-design.md`; plan `docs/superpowers/plans/2026-11-03-v9-actualizaciones-controladas-implementation.md`, Tasks 1–11 fusionadas (PR #23, 2026-11-04); Task 12 en marcha: staging, alertas, respaldo cifrado, vigía y ensayo comprobados; faltan 1.0.0 (tras QA), el resumen de las 8:00 y la prueba en el teléfono | Versiones semver con imagen en `ghcr.io`, actualización por cliente con ventana de mantenimiento y vuelta atrás, alertas por WhatsApp (Green API) con vigilante externo, respaldos cifrados en el hosting y ensayo de restauración mensual. La demo salió de V9 (decisión del usuario, 2026-11-03) | CA-10, CA-24 |
| **Alta de clientes y dominios** | plan aprobado `2026-11-06-alta-cliente-implementation.md`, en ejecución. Predecesor: PR #24 | `alta-cliente.sh` y `dominio-cliente.sh` (Mac), `alta-remote.sh`, `dominio-remote.sh` y `enlace-propietario.sh` (VPS): alta en un paso con subdominio o dominio propio, puerto desde 3100, DNS comprobado antes del certificado, alias con 301. D-28 | CA-10 (operación) |
| **Consola del operador** | diseño `docs/superpowers/specs/2026-11-06-consola-operador-design.md` (spec r13, D-29); plan `2026-11-06-consola-operador-implementation.md`. Tasks 2–5 a la par del alta; 6–10 después | Página en el VPS (`127.0.0.1:3099`, túnel ssh) con el estado de cada instalación, alta, actualización, enlace del Propietario, cambio de dominio y ficha comercial. En la app solo `cli stats --json` (conteos) | CA-10, CA-24 |
| **Seguridad antes de la 1.0.0** | informe `2026-11-06-revision-seguridad.md`; plan `2026-11-06-seguridad-antes-1.0.0-implementation.md`, sin empezar. Predecesor de la Task 6: PR #26 | Respaldos solo para root, topes de recursos y `restart` en el compose, login por IP real y tope por correo, HSTS/CSP base, tope de cuerpo en el vhost, límites de imágenes de comprobante; endurecimiento de CloudPanel y SSH con el usuario | CA-10, CA-24 |
| **Consola: reintentar y baja** | parche 2 del diseño de la consola (spec r15, D-29 ampliada, aprobado el 2026-11-08); plan `2026-11-08-consola-reintentar-baja-implementation.md`, Tasks 1–5 y puerta hechas (rama `claude/consola-baja-65215b`); faltan PR y la prueba en el VPS (Task 6). Predecesor: PR de `fix/alta-espera-nginx` | Reintentar un trabajo fallido con los mismos datos, corregir el formulario del alta, generar otro enlace del Propietario y dar de baja una instalación con confirmación escrita (`baja-remote.sh`); nunca borra los respaldos del hosting | CA-24 (operación sin pasos manuales) |
| **Consola: landing** | parche 3 (spec r18, D-29); diseño `2026-11-12-consola-landing-design.md`; plan `2026-11-12-consola-landing-implementation.md`, rama `cursor/consola-landing` | Carpeta `/root/landing-work/<cliente>/`, plantilla, subidas, Simular/Publicar vía `landing-work-remote.sh`; sin Apagar en UI | CA-24 |
| **Avisos sin ruido** | parche 2026-11-08 del diseño V9 §3 y criterio 5 (aprobado por el usuario el 2026-11-08; no cambia el spec de producto); plan `2026-11-08-avisos-sin-ruido-implementation.md`, Tasks 1–4 en `main` (PR #42); falta el despliegue (Task 5) | Avisos de WhatsApp solo al fallar, con la instalación y su dominio en la cabecera; las recuperaciones y las fallas del VPS llegan en un solo resumen diario del vigía; gracia de 26 h en los respaldos de una alta nueva. Solo `scripts/ops/` y documentos |
| **Importador del sistema anterior** | spec r17 (D-30, R-17, CA-28); diseño `2026-11-07-importador-design.md`; plan `2026-11-07-importador-implementation.md`, Tasks 1–10 implementadas y revisadas, en `main` (PR #43); sale en la **1.1.0** junto con la página pública | Comando `cli import check\|run`, `importar.sh`/`importar-remote.sh`, receta `villanov` SQL→CSV, tabla `import_records`, acción `system.import`, «Sin teléfono» en pantallas | CA-28 |
| **Página pública** | spec r17 (D-31, R-18, CA-29); plan `2026-11-07-landing-implementation.md`, Tasks 1–8 cerradas (rama `claude/landing-2bc396`); sale en la **1.1.0** | Página pública por instalación en `/`, consulta de fecha libre con sugerencias, WhatsApp con mensaje armado, fotos y contenido que carga el operador (`landing.sh`); tabla `landing`, acción `system.landing` | CA-29 |
| **Diálogo central: avisos y confirmaciones** | plan `2026-11-12-dialogo-central-implementation.md` (aprobado por el usuario el 2026-11-12), implementado y en el PR #50 (borrador), sin merge. Predecesor: 1.1.0 en `main` | `FloatingDialog` (carcasa centrada con fondo atenuado), `NoticeView` (aviso que se desvanece) y `ConfirmDialog` (confirmación hasta que se responde) en `src/components/ui/floating-dialog.tsx`; migra las siete confirmaciones «¿seguro?» que hoy reemplazan al botón. Solo interfaz: PARCHE → 1.1.1 | R-16 · CA-25 · DoD §7.1 |

**Reglas de avance:** ningún plan Vn se escribe antes de integrar V(n−1), excepto el alcance de V0.5 ya fijado. V1 no se implementa sin aprobación visual de V0.5. Cada plan TDD se escribe con `writing-plans`. El coordinador cierra tareas en `docs/status.md`. Un integrador crea migraciones. El cierre de cada Vn incluye su documentación (`docs/agent/playbook.md` → «Documentar una entrega»).

## Mapa de archivos del repositorio (estructura fijada en V0)

```
citaagil-single/
  AGENTS.md                      normativo único para agentes
  .cursor/rules/citaagil.mdc     solo referencia a AGENTS.md
  docs/decisions.md              índice de D-xx (coordinador)
  docs/status.md                 estado y cierre de tareas (coordinador)
  docs/README.md                 entrada por audiencia
  docs/glosario.md               términos del producto
  docs/funciones/                catálogo (fuente legible de reglas)
  docs/producto/                 guía de producto (marketing)
  docs/manual/                   manual por rol
  docs/qa/                       permisos, preparación, casos, ejecuciones
  docs/tecnica/                  arquitectura, módulos, datos, trabajos, operación
  docs/plantillas/               plantillas para nuevas páginas
  scripts/docs/                  verificador `docs:check`
  package.json  pnpm-lock.yaml  .nvmrc  tsconfig.json  next.config.ts  eslint.config.mjs  prettier.config.mjs
  vitest.config.ts  playwright.config.ts (V1+)
  prisma.config.ts  prisma/schema.prisma  prisma/migrations/<ts>_<nombre>/migration.sql
  docker-compose.yml             dev/CI (perfil dev) y producción (perfil prod)
  Dockerfile
  scripts/ops/{install.sh,backup.sh,restore.sh,upgrade.sh(V9),healthcheck.sh(V9)}
  scripts/ops/.env.template
  src/
    app/                         rutas; layouts; actions.ts por ruta (delgadas)
    lib/{config,errors,result,money,time,db,authz,auth}.ts  (+ authz/server.ts)
    modules/<m>/{domain/,service.ts,queries.ts,schemas.ts,components/}
    usecases/<nombre>.ts
    jobs/{boss.ts,queues.ts,worker.ts,handlers/}
    cli/{index.ts,commands/}
    generated/prisma/            salida de prisma generate (ignorada en git)
  tests/
    unit/                        sin BD
    db/                          PostgreSQL real; setup aplica migraciones
    e2e/                         Playwright (V1+)
    helpers/{db.ts,sync.ts}      conexiones múltiples y barreras para carreras
  docs/superpowers/{specs,plans}
```
