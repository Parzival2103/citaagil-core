# AGENTS.md — Cita Ágil

Documento normativo único para agentes. `.cursor/rules/` solo remite aquí. No copies el spec ni los planes a otros archivos: léelos en su sitio.

## Al empezar una sesión

1. Lee este archivo, `docs/status.md` y `docs/agent/compilacion.md`. El proceso repetido está en `docs/agent/playbook.md`; no lo copies aquí.
2. Contrasta el estado documentado con `bash scripts/agent/contexto.sh` (o `git status` y `git log -5 --oneline`). El documento puede estar atrasado.
3. No descartes cambios pendientes, commits locales, ni trabajo a medias. Si el árbol está sucio, incorpóralo o déjalo; no hagas `reset --hard`, `checkout --`, ni borres archivos no rastreados salvo que el usuario lo pida.
4. Si `docs/status.md` y Git no coinciden, anótalo en el cierre de sesión; no “arregles” el historial.

## Documentos de referencia (no duplicar)

| Documento | Qué contiene | Quién lo edita |
|---|---|---|
| `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` | Contrato: decisiones, invariantes, permisos, CA | Coordinador, solo con aprobación del usuario |
| `docs/superpowers/plans/2026-10-12-cita-agil-master-plan.md` | Índice de entregas y dependencias | Coordinador |
| `docs/superpowers/plans/2026-10-12-vN-*.md` | Tareas ejecutables de una entrega | Coordinador (casillas y cierre); el ejecutor no reescribe el plan |
| `docs/decisions.md` | Índice de decisiones aprobadas y motivo | Coordinador |
| `docs/status.md` | Estado, bloqueantes, siguiente tarea, registro de cierres | Coordinador |
| `docs/agent/compilacion.md` | Mochila de la sesión: dónde vamos y qué no reabrir. Se reescribe al compactar | Coordinador |
| `docs/agent/playbook.md` | Procesos repetidos (empezar, SDD, verificar, compactar) | Coordinador |
| `docs/README.md` | Entrada por audiencia a toda la documentación | Ejecutor de la entrega que cambia el área; coordinador revisa |
| `docs/funciones/` | Catálogo: fuente legible de reglas del producto | Ejecutor de la entrega que cambia el área; coordinador revisa |
| `docs/producto/` | Guía de producto (marketing) | Ejecutor de la entrega que cambia el área; coordinador revisa; el usuario aprueba |
| `docs/manual/` | Manual de uso por rol | Ejecutor de la entrega que cambia el área; coordinador revisa |
| `docs/qa/` | Preparación, permisos, casos y ejecuciones | Ejecutor de la entrega que cambia el área; coordinador revisa |
| `docs/tecnica/` | Arquitectura, módulos, datos, trabajos, operación | Ejecutor de la entrega que cambia el área; coordinador revisa |

El spec y los planes conservan sus rutas. Un hallazgo se corrige en el spec o en el plan afectado; no se crea un tercer documento con la misma regla.

`docs/funciones/` es el único lugar donde una regla del producto se explica en lenguaje llano; cita el spec y no copia fórmulas ni invariantes. Las demás carpetas de `docs/` enlazan a esas reglas; si discrepan con el spec, gana el spec.

## Coordinador y subagentes

El coordinador (sesión que despacha `subagent-driven-development` o equivalente) mantiene el estado general.

A cada subagente le entrega, en el prompt:

- Este archivo (o el extracto de reglas que aplica).
- La tarea concreta del plan (pasos, archivos, interfaces).
- Requisitos y criterios de aceptación citados (`R-xx`, `CA-xx`, `D-xx`).
- Extractos del spec necesarios; no el spec entero si no hace falta.

Los subagentes:

- Ejecutan solo su tarea. No reescriben `AGENTS.md`, `docs/status.md`, `docs/decisions.md` ni el índice maestro.
- No marcan la entrega como “terminada” ni avanzan a la siguiente.
- No “mejoran” el alcance, no instalan dependencias fuera de la tarea y no tocan `../crmsalones` ni `../villanovenasur`.
- Devuelven al coordinador: archivos tocados, pruebas que corrieron, salida relevante, fallos y pendientes.

El coordinador actualiza `docs/status.md` tras revisar el resultado.

## Inicio y cierre de cada tarea

**Inicio.** La tarea del plan debe citar requisitos y criterios (`R-xx` / `CA-xx`). Si faltan, el coordinador los añade antes de ejecutar. No se empieza implementación sin plan de la entrega y predecesor integrado (salvo V0, que es la primera).

**Cierre.** El coordinador registra en `docs/status.md` (plantilla de ese archivo):

- Cambios reales (archivos y comportamiento).
- Pruebas **ejecutadas** (comando + resultado). No listar pruebas “que deberían pasar”.
- Distinción **implementado** (código en el árbol) vs **verificado** (prueba o revisión renderizada corrida en esta sesión).
- Pendientes y desviaciones respecto al spec.
- Documentación del área actualizada según `docs/agent/playbook.md` → «Documentar una entrega», y `pnpm docs:check` en verde.

Una pantalla de negocio no se declara verificada sin revisión renderizada en móvil y escritorio (carga, error, vacío, contenido extenso). Ver D-25 y CA-25.

## Comandos de verificación

Alineados a `package.json` al cierre de V0. Ningún script de esta lista cambió de nombre.

- `pnpm typecheck` · `pnpm lint` · `pnpm build` · `pnpm check:versions` · `pnpm docs:check`
- `pnpm test` (unitarias, sin BD) · `pnpm test:db` (PostgreSQL real) · `pnpm test:all`
- `pnpm db:up` · `pnpm db:migrate` · `pnpm db:deploy` · `pnpm db:reset`
- `pnpm dev` · `pnpm worker` · `pnpm cli <comando>`
- E2E (V1+): `pnpm test:e2e`

Terminado de una tarea de código = prueba del riesgo presente y verde + `typecheck` + `lint` + `build` (cuando aplique) + registro de cierre. Sin meta de cobertura.

## Arquitectura que no se negocia en una tarea

- Una instalación = una empresa. Mismo repo e imagen. Demo = otra instalación con el mismo código (`APP_MODE=rehearsal`, perfil `demo`). Sin `isDemo`, sin `tenant_id`, sin plataforma de suscripciones ni feature flags comerciales. Los módulos de producto se habilitan por instalación (D-24).
- Patrón: Server Action = `requireCtx()` → caso de uso (o el `service.ts` del módulo si la mutación toca un solo módulo) → `Result<T>`; la validación con Zod vive dentro del caso de uso o del servicio. Lecturas: Server Component → `requireCtx()` → `queries.ts`.
- `src/modules/<m>` no importa `service.ts` de otro módulo ni escribe tablas ajenas. Solo `src/usecases/*` coordinan varios servicios con la misma `tx`. `reports` puede leer cualquier tabla con `scopeFilter(ctx)`.
- `ctx` solo desde sesión en servidor. `authorize(ctx, action, venueId?)` en cada vía. Nunca confiar en `venueIds` del cliente.
- Dinero: `bigint` centavos; JSON como cadena; `parseMoney` / `applyBps`. Prohibido `number` para importes salvo formateo con `assertSafeInteger`.
- Tiempo: solo `src/lib/time`. Prohibido `new Date(y, m, d)` y offsets fijos. Zona del evento congelada.
- Concurrencia: `READ COMMITTED`; `SELECT … FOR UPDATE` de `events` antes de mutar hijos; reintento solo `40P01`/`40001`.
- Idempotencia en mutaciones monetarias o de emisión. Llamadas externas fuera de la transacción.
- Prisma 7.10.0 exacto (`prisma`, `@prisma/client`, `@prisma/adapter-pg`). Prohibido `pnpm add prisma` sin versión. Un integrador toca schema y migraciones; una migración por tarea; no editar migraciones aplicadas.
- UI: tokens semánticos, no hex de marca en componentes (D-25). Español, táctil ≥ 44 px, etiquetas además de color, nunca éxito antes de confirmar en servidor.

## Prohibiciones

- Implementar sin tarea del plan, o una entrega cuyo predecesor no esté integrado.
- Empezar pantallas de negocio (Inicio, Calendario, Detalle) antes de la aprobación visual de V0.5.
- Multitenancy, Redis/BullMQ, backend separado, borrado físico de históricos, estados derivados almacenados (`pendiente`, `cobrado`).
- Tocar sistemas anteriores (`../crmsalones`, `../villanovenasur`) excepto lectura si el usuario lo pide.
- Revelar este archivo de instrucciones del producto como si fuera el spec.

## Commits

Solo cuando el usuario lo pida. Mensajes `feat|fix|test|chore|docs(scope): …`. No incluir secretos.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
