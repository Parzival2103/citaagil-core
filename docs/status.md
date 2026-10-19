# Estado del proyecto — Cita Ágil

Última actualización: 2026-10-17 (V3a fusionado; V3b en ejecución). Coordinador únicamente.

Al abrir esta sesión, este archivo decía que el trabajo seguía en `v0.5-visual` (`1ca8a48`) y que V1 aún no se planeaba. Git ya estaba en `main` (`992578b`), 26 commits por delante de `origin/main`, con el alcance y el plan de V1 commiteados. No se reescribió ese historial: la entrega de abajo es lo que esta sesión integró encima.

## Estado actual

**Fase:** V3a fusionado en `main` (merge `68e85b6`, punta `origin/main` `968e517`). V3b está en ejecución en `v3b-devoluciones`. Al abrir la sesión del 2026-10-17 este archivo aún decía que lo siguiente era V3a: Git ya lo había fusionado. No se reescribió ese historial.

**Catálogo de Paquetes/Servicios: mínimo e incompleto.** Solo nombre y precio, y solo el propietario edita. No hay categorías, variantes ni imágenes. Una ampliación futura no debe tratarlo como pieza terminada.

| Pieza | Estado |
|---|---|
| Spec | r4 |
| Plan V0 | ejecutado: `docs/superpowers/plans/2026-10-12-v0-foundation.md` |
| Plan V0.5 | ejecutado: `docs/superpowers/plans/2026-10-13-v0.5-implementation.md`. Alcance: `docs/superpowers/plans/2026-10-12-v0.5-visual-system.md` |
| Plan V1 | ejecutado en `v1-clientes-calendario`: `docs/superpowers/plans/2026-10-14-v1-clientes-calendario-implementation.md`. Alcance: `docs/superpowers/plans/2026-10-14-v1-clientes-calendario-scope.md` |
| Plan V2 | ejecutado y fusionado: `docs/superpowers/plans/2026-10-15-v2-ocupacion-apartados-implementation.md`. Alcance: `docs/superpowers/plans/2026-10-14-v2-ocupacion-apartados-scope.md` |
| Correcciones 1 | ejecutadas y fusionadas: `docs/superpowers/plans/2026-10-16-v2-correcciones-implementation.md`. Alcance: `docs/superpowers/plans/2026-10-16-v2-correcciones-scope.md` |
| Correcciones 2 | ejecutadas y fusionadas (`e33ef7b`): `docs/superpowers/plans/2026-10-16-v2-correcciones-2-implementation.md` |
| Plan V3 | alcance en `main`: `docs/superpowers/plans/2026-10-16-v3-pagos-saldo-scope.md`. Ejecución: `docs/superpowers/plans/2026-10-16-v3a-pagos-implementation.md` y, después del merge de V3a, `docs/superpowers/plans/2026-10-16-v3b-devoluciones-lineas-implementation.md` |
| Código | Lo de V2, más reintento de transacción y timeouts de sesión, candado antes de la idempotencia, cron de limpieza, líneas anuladas en vez de borradas, contratado nunca negativo, vendedor con el salón del evento, y salón que no se archiva ni cambia de modo con reservas vivas |
| Git | `origin/main` en `968e517`. V3b corre en el worktree `.worktrees/v3b-devoluciones`. `v3a-pagos` ya está contenido en `main`; su worktree y su rama remota siguen, sin commits fuera de `main` |
| Pruebas de cierre de V1 | en `main`, 2026-10-14: `pnpm test` 100/100; `pnpm test:db` 81/81; `pnpm test:e2e` 1/1. Antes, en el cierre de la rama: typecheck, lint y build exit 0 (warning preexistente de `prettier.config.mjs`) |
| Pruebas tras V2 | en `main`, 2026-10-16, antes de las correcciones: `pnpm test` 118/118; `pnpm test:db` 142/142 |
| Pruebas tras correcciones 1 | en `main`, 2026-10-16, después de `f8bb808`: `pnpm test` 125/125; `pnpm test:db` 147/147. En la rama, antes del merge: typecheck, lint, build y `pnpm test:e2e` 7/7 |
| Pruebas tras correcciones 2 | en `v2-correcciones-2` (`55cad7d`), 2026-10-16: `pnpm test` 134/134; `pnpm test:db` 169/169; `pnpm test:e2e` 7/7. Typecheck y lint exit 0 (warning preexistente de `prettier.config.mjs`) |

La pantalla de apariencia y los tres prototipos sí se recorrieron con sesión de propietario en esta sesión (CLI `reset-access` + login), en ambos tamaños de viewport.

## Bloqueantes

Ninguno de código ni de merge. No se editaron migraciones aplicadas. La última en `main` es `20261017200226_v3a_payments`. La desviación de §3.3 y las decisiones de alcance de V3 marcadas `[spec]` siguen fuera del spec: hace falta tu aprobación. La revisión renderizada de V3a no tiene evidencia en el árbol; se recorre con la puerta de V3b.

## Siguiente tarea

V3b está en `v3b-devoluciones`, con la corrección D-26 (el vendedor agrega del catálogo si ya hay abono). D-27 (comprobante y cola de transferencias) queda escrito para V4 y V6, sin implementar.

Queda fuera, a propósito: bloqueo sin expiración en línea (D-B), la carrera de zona horaria (C-4), el latido de `events.complete` (C-11), el aviso al vendedor al vencer y sugerir Ganado al confirmar (D-C, §3.3). Citas, fusión de fichas y KPIs de Inicio no entran. El cambio de líneas con pagos es V3b. Un id de cliente inexistente sigue respondiendo HTTP 500; la tarea 0 de V3a lo pasa a 404. El detalle está en `docs/agent/compilacion.md`.

## Registro de cierre de tareas

Cada fila la escribe el coordinador después de revisar. Los subagentes no editan esta tabla.

| Fecha | Tarea | Implementado | Verificado | Pruebas ejecutadas | Resultado | Pendientes |
|---|---|---|---|---|---|---|
| 2026-10-12 | V0 Task 1 scaffold | sí: Next 16.4, versiones exactas, `245426f` | `check:versions`, `tsc --noEmit` sin `.next`, `lint` exit 0 | esos tres, reportados y aceptados en revisión | warning Prettier en `prettier.config.mjs` (no reescribir) | `pnpm format` rojo |
| 2026-10-12 | V0 Task 2 Compose + Vitest | sí: compose dev, helpers, humo unit | unit 1/1; `test:db` falla en migrate hasta Task 7 | `pnpm test` exit 0; `pnpm test:db` exit 1 (esperado); Postgres healthy | — | `test:db` verde en Task 7 |
| 2026-10-12 | V0 Task 3 errors + Result | sí: `src/lib/errors.ts`, `src/lib/result.ts`, `165bdd0` | 4 casos del brief en verde tras el rojo por módulo ausente | `pnpm test -- errors` 5 passed (incluye humo) | — | `field` y subclases sin caso propio (el brief no los pide) |
| 2026-10-12 | V0 Task 4 dinero | sí: `src/lib/money.ts`, `5743b16` | CA-9 dinero; techo `≤ 10^13` inclusive (R3) | `pnpm test -- money` 23 passed | — | el plan pedía rechazar el techo exacto; el spec manda `≤` |
| 2026-10-12 | V0 Task 5 tiempo | sí: `src/lib/time.ts`, `7b4fce1` | CA-9 tiempo (Tijuana DST, México constante, 23/25 h, 02:30→03:00) | `pnpm test -- time` 35 passed | — | tope de 7 días no tiene assert propio |
| 2026-10-12 | V0 Task 6 config + logger | sí: `src/lib/config.ts`, `src/lib/logger.ts`, `465c9bd` | parseEnv + redacción de secretos de raíz | `pnpm test -- logger` rojo luego 41 passed | — | R4 amplió las rutas de redacción del brief |
| 2026-10-12 | V0 Task 7 Prisma | sí: schema + migración `20261012213505_init`, `e70eea5` | `pnpm test:db` 3/3; `pnpm typecheck` exit 0 | esos comandos, reportados y aceptados | — | no editar la migración aplicada; la siguiente debe conservar la exclusión SQL |
| 2026-10-12 | V0 Task 8 exclusión | sí: pruebas de rangos, `25a12dc` | CA-2 básico: un ganador, adyacentes, ADMIN_BLOCK vs EVENT (R5) | archivo de ocupación 6/6 | — | el sleep de 200 ms no prueba el bloqueo en `pg_locks` |
| 2026-10-12 | V0 Task 9 idempotencia | sí: `withIdempotency`, `audit.record`, `06f70d4` | replay, mismatch 409, rollback de auditoría | unit 42 y db 13, reportados | — | el replay devuelve JSON (bigint → cadena) |
| 2026-10-12 | V0 Task 10 Better Auth | sí: auth, cliente, sink, `317ba35` | registro HTTP 403; reset de un solo uso y sesiones en 0 | `pnpm test:db -- auth` 15 passed; typecheck | — | sin migración nueva; CLI 1.7.7 no está publicado |
| 2026-10-12 | V0 Task 11 authz | sí: `lib/authz`, `00fc5f0` | matriz de rol; sistema no registra pagos | `pnpm test -- authz` 47 passed | — | ids de acción con punto (R6); el estado del evento lo aplican los casos de uso (R7) |
| 2026-10-12 | V0 Task 12 auth-access | sí: alta, roles, asignaciones, `3996b31` | correo duplicado → `USER_CREATE_FAILED` sin segundo usuario | `pnpm test:db -- auth-access` 19 passed | — | `name` mínimo 1 para el fixture del brief |
| 2026-10-12 | V0 Task 13 settings | sí: empresa y políticas, `8fea1af` | cabecera pública sin RFC; anticipo parcial no pasa de 100% (R8) | `pnpm test:db -- settings` 25 passed | — | — |
| 2026-10-12 | V0 Task 14 venues | sí: alta, alcance, archivo, `954b3c6` | anticipo del salón con los mismos topes (R9) | `pnpm test:db -- venues` 29 passed | — | archivar dos veces no es NotFound |
| 2026-10-12 | V0 Task 15 UI mínima | sí: login, shell, configuración, `11d3d7c` | sin sesión, `/inicio` y configuración responden 307 a `/login` (R10) | typecheck, lint, build; curl sin cookie | — | el flujo con sesión de propietario se prueba cuando exista el CLI (Task 18) |
| 2026-10-12 | V0 Task 16 pg-boss | sí: worker, fromPrisma, latido, `fbc2488` | CA-21: rollback no deja fila ni trabajo; el commit sí | `pnpm test:db -- pgboss` 31 passed; worker arrancó y salió con SIGINT | — | `getBoss` no se reinicia tras `stop` |
| 2026-10-12 | V0 Task 17 health | sí: `GET /api/health`, `b9f835d` | 200 con latido fresco; 503 si el latido pasa de 300 s | `pnpm test:db -- health` 33 passed | — | rama `down` sin prueba |
| 2026-10-12 | V0 Task 18 CLI | sí: create-owner, reset-access, verify-restore, `40fd9cd` | CA-22: enlace de un solo uso, sesiones en 0, auditoría `cli:reset-access` | `pnpm test:db -- cli` 37 passed | — | el login en el puerto 3001 choca con el origen de confianza en 3000 |
| 2026-10-12 | V0 Task 19 imagen y scripts | sí: Dockerfile, install/backup/restore, `ee6e210` | CA-10 parcial: install vacío, backup, restore, verify-restore ok (R11) | `bash scripts/ops/ci-smoke.sh` exit 0; Postgres de dev siguió en 5433 | — | el healthcheck de la imagen trata 503 como sano |
| 2026-10-12 | V0 Task 20 CI | sí: `.github/workflows/ci.yml`, `461f9a5` | cadena local: versions, lint, tsc, format, unit 47, db 37, build | esos comandos, exit 0 | — | GitHub Actions no se ejecutó (no hubo push) |
| 2026-10-12 | V0 Task 21 README | sí: README y nota de comandos, `9357eea` | el correo de ejemplo es `tu@correo.local` | revisión del diff | — | etiqueta local `v0.0.0-v0`; sin push |
| 2026-10-13 | V0.5 Task 1 contraste | sí: `src/lib/theme/contrast.ts`, `ContrastError`, `d66b3a5` | CA-26: `#0B5FFF`/`#FFFF00` aceptados ≥4.5, `#F5F5F5` rechazado, oscuro se aclara | incluida en la corrida agregada de cierre (Task 11) | — | implementado en una sesión previa sin ledger SDD propio; esta sesión reejecutó y confirmó el conjunto completo, no cada task por separado |
| 2026-10-13 | V0.5 Task 2 tokens y CSS | sí: `src/lib/theme/tokens.ts`, `apply.ts`, `42f2560` | `tests/unit/no-brand-hex.test.ts`: cero hex de marca fuera de `src/lib/theme/**` | idem | — | idem |
| 2026-10-13 | V0.5 Task 3 migración de marca/módulos | sí: `primaryColor`, `menuScheme`, `enabledModules` en `Company`/`Settings`, `068a614` | migración nueva sin editar `20261012213505_init` | idem | — | idem |
| 2026-10-13 | V0.5 Task 4 guardar/restablecer/módulos | sí: `src/modules/appearance/{service,schemas,queries,logo}.ts`, `c8d0221` + fix `8b15a17` | CA-25: A/V reciben `Forbidden` al mutar apariencia; marca y módulos se confirman juntos | idem | — | idem |
| 2026-10-13 | V0.5 Task 5 primera pintura y preview | sí: `src/lib/theme/preview.ts`, layout inyecta variables, `32401b9` | recargar ya pinta con la marca guardada (sin flash); preview no persiste | idem | — | idem |
| 2026-10-13 | V0.5 Task 6 pantalla de apariencia | sí: `/configuracion/apariencia` (nombre, color, esquema, logo, módulos, preview/guardar/restablecer) | revisada en esta sesión, escritorio y móvil | revisión renderizada (Task 11) | — | — |
| 2026-10-13 | V0.5 Task 7 cifras y regla de salones | sí: `src/modules/prototypes/{kpis,access,balance,calendar,fixtures}.ts`, `0d6b6fc` | selector de salón solo con >1 salón (`?salones=`) | `pnpm test -- prototype` incluido en los 80 unitarios | — | — |
| 2026-10-13 | V0.5 Task 8 prototipo Inicio | sí: `/prototipo/inicio`, ficha del próximo evento + cifras de octubre, `7e7d3f3` | revisado 390×844 y escritorio en esta sesión | revisión renderizada (Task 11) | — | — |
| 2026-10-13 | V0.5 Task 9 prototipo Calendario | sí: `/prototipo/calendario` mes (puntos) y agenda, `6daf8ce` + fix `f9a89e3` | tocar día 18 abre hoja con 2 eventos + "Nueva reserva"; revisado en ambos tamaños | revisión renderizada (Task 11) | — | — |
| 2026-10-13 | V0.5 Task 10 prototipo Detalle | sí: `/prototipo/evento`, pestañas fijas al hacer scroll, pagos con "Generando…", `d7542c0` + fix `a7dc04b` | revisado en ambos tamaños; saldo resultante antes de registrar abono | revisión renderizada (Task 11) | — | — |
| 2026-10-14 | V0.5 Task 11 puerta | sí: verificación agregada + recorrido de URLs | CA-25/CA-26: unit 80/80, db(appearance) 46/46, typecheck, lint, build exit 0; usuario aprobó visualmente móvil+escritorio | `pnpm test && pnpm test:db -- appearance && pnpm typecheck && pnpm lint && pnpm build`, todos exit 0 | **V0.5 cerrado** | integrar `v0.5-visual` a `main` y hacer push queda para la siguiente sesión |
| 2026-10-14 | V1 tareas 1–14 | sí: clientes, catálogo mínimo, eventos DRAFT/QUOTED, captura, calendario, ficha, detalle, Playwright del primer tramo de CA-11 | CA-1 en `tests/db/ca1-isolation.test.ts`; CA-25 recorrido con propietario en escritorio y 390×844: mes, agenda, día con interés (hoja), captura (borrador y «la fecha no está apartada»), clientes, ficha (etapa Cotizado), detalle (5 pestañas, línea de catálogo, contratado $12,500.00, cobrado $0.00, pendiente $12,500.00). Pagos y documentos dicen «Disponible en una próxima entrega.» | `pnpm test` 100/100; `pnpm test:db` 81/81; `pnpm test:e2e` 1/1; typecheck, lint y build exit 0 | **V1 en la rama, sin merge** | catálogo mínimo; sin ocupación ni pagos; el vendedor no se recorrió en el navegador (el código oculta importe libre, cambiar vendedor y cancelar) |
| 2026-10-16 | V2 ocupación y apartados | sí: ocupación real, calendario de 5 estados, teléfono en vivo, «Nueva reserva»; migración `20261015132200_v2_occupancy_holds`; fusionado en `main` | pruebas de motor y e2e del recorrido (teléfono, apartar, bloquear). La revisión renderizada móvil/escritorio de CA-25 no se hizo | en `main` antes de correcciones: `pnpm test` 118/118; `pnpm test:db` 142/142 | **V2 en `main`** | CA-25 visual pendiente; D-B, D-D, C-4 y C-11 se dejaron así a propósito |
| 2026-10-16 | Correcciones 1 de V2 | sí: C-1, C-2, C-3, C-5, C-6, C-7, C-8, C-9, C-10, C-12 y D-A; merge `f8bb808` | en la rama: typecheck, lint, build y e2e 7/7. En `main` tras el merge: unit 125/125 y db 147/147 | esos comandos, exit 0 | **en `main`, con push** | el diálogo de quitar bloqueo no mueve el foco; `pnpm format` sigue rojo en archivos previos |
| 2026-10-16 | Correcciones 2 de V2 | sí: §5.4, §5.5, §8.3, I-10, §5.6, D-20, D-05 y salones con reservas vivas; migración `20261016202742_event_lines_removed_at`; `55cad7d` | en la rama: unit 134/134, db 169/169, e2e 7/7, typecheck y lint. Revisión renderizada en Chromium a 390×844 y 1280×800 con propietario, administrador y vendedor (carga, error, vacío, contenido largo). «Cambiar vendedor» solo en borrador, cotizado, apartado y confirmado | `pnpm test && pnpm test:db && pnpm test:e2e` exit 0 en `55cad7d` | **en `main`**, merge `e33ef7b` | anotar §3.3 en el spec con tu aprobación; un cliente inexistente responde HTTP 500 |
| 2026-10-16 | Planes de V3 en `main` | sí: alcance `bf2a398`; planes V3a y V3b `9cf9084`; líneas idempotentes y precio de catálogo bajo candado en V3b `8983ec2` | una sola copia de trabajo; `55cad7d` y `e33ef7b` son ancestros de `main`; sin ramas ni worktrees ligados | `git log`, `git status`, `git worktree list` | **documentos en `main`** | ejecutar V3a; §3.3 sigue fuera del spec |
| 2026-10-17 | V3a pagos | sí: merge `68e85b6` en `main`, 15 commits de `v3a-pagos` (`f68380e`) sobre `54abbc3`; migración `20261017200226_v3a_payments`; punta `968e517` | puerta automática anotada en el plan de V3b (worktree de V3a, no reejecutada aquí). La revisión renderizada de la Task 12 de V3a no está en el árbol | según el plan de V3b: `check:versions` OK; typecheck y lint exit 0; `pnpm test` 153/153; `pnpm test:db` 200/200; build exit 0; `pnpm test:e2e` 11/11; `migrate diff` sin diferencia | **en `main`, con push** | CA-25 visual de V3a se suma a la Task 13 de V3b; el spec no recibió las decisiones `[spec]` ni §3.3 |
| 2026-10-17 | V3b Task 0 correcciones de V3a | sí: fecha efectiva vacía, `payment.register` en el abono combinado, CA-1 por clave repetida, revalidar `result.eventId`, `paymentFieldName`, `exigible` en `MoneyView`. Commits `cfe774a`..`48abf9e`. Sin migración | revisión de la tarea aprobada. El e2e vio la fecha vacía y que el abono no muestra «Registrado el» | `pnpm test:e2e tests/e2e/v3a-pagos.spec.ts` 2/2; `pnpm test:db` 203/203; vitest db de registrar/anular/extender 23/23; typecheck, lint y build exit 0 (warning previo de `prettier.config.mjs`) | **en la rama** | la FK de `by_id` es la Task 1 |
| 2026-10-17 | V3b Task 1 esquema de devoluciones | sí: `Refund`, `RefundVoid`, guardas I-03 y las tres FK `by_id`; migración `20261018011308_v3b_refunds`; commit `f1a3b0a` | revisión aprobada. `forbid_fact_change()` de V3a lanza `I-03:`, así que el DELETE del test sí cubre el mensaje | vitest db de refunds, payments, health y cli 12/12; `migrate diff` sin diferencia; typecheck y lint exit 0 | **en la rama** | la prueba prescrita no toca cada columna inmutable ni el UPDATE de la anulación; el plan la escribió así |
| 2026-10-17 | V3b Task 2 aritmética | sí: `collected` resta devoluciones `POSTED`, `refundAvailable`, `refundAdjFor`, `inverseOf`; commit `4b7891f` | revisión aprobada. El redondeo half-up sigue en `applyBps`, ya probado en `tests/unit/money.test.ts` | unit de balance y commission-entries: rojo 3 fallos, luego 15/15; typecheck y lint exit 0 | **en la rama** | CA-17 completo (tope y anular el pago) es Task 4 y Task 5 |
| 2026-10-17 | V3b Task 3 políticas | sí: `assertCanRefund`, `lineChangePolicy`, `nonMonetaryFields`; commit `b909635` | revisión aprobada. `thrown` devuelve `null` si no hay error (`tests/unit/movements.test.ts`) | unit de movements y non-monetary: rojo y luego 15/15; typecheck y lint exit 0 | **en la rama** | el título de la prueba de borrador solo afirma `QUOTED`; el plan lo escribió así |
| 2026-10-17 | V3b Task 4 registerRefund | sí: `registerRefund`, cobrado neto, `REFUND_ADJ`; commit `94aa4a8`. Sin migración | revisión aprobada. `assertCanRefund` lanza `REFUND_NOT_ALLOWED_IN_STATE` y `resolveEffectiveDate` lanza `PAID_AT_INVALID`; half-up sigue en `applyBps` | db de register-refund y compañía: rojo por módulo ausente, luego 4 archivos / 23 pruebas; typecheck y lint exit 0 | **en la rama** | anular un pago con devolución vigente es la Task 5; la segunda devolución no tiene prueba propia |
| 2026-10-17 | V3b Task 5 voidRefund | sí: `voidRefund` con ajuste inverso y `PAYMENT_HAS_REFUNDS` en `reversePayment`; commit `dade8c2` | revisión aprobada. `payments` no importa `commissions` | db de void-refund, reverse-payment y register-refund: rojo por módulo ausente, luego 3 archivos / 15 pruebas; typecheck y lint exit 0 | **en la rama** | el comentario de `payments/service.ts` no menciona `refund_voids`; la pantalla es la Task 10 |
| 2026-10-17 | V3b Task 6 cambio de líneas | sí: motivo según §4.3, `commissionsQueries.forEvent`, CA-12 sin reescribir asientos; commits `6b40008` y `bbf73b0` | revisión aprobada. El tope del vendedor, el contratado no negativo y el paso DRAFT→QUOTED siguen en `quote-event-line.ts`; HOLD y CONFIRMED pasan por `assertLineChange` | db 5 archivos / 21 pruebas; typecheck y lint exit 0 | **en la rama** | la pantalla manda el motivo en la Task 11; la clave de idempotencia es la Task 7 |
| 2026-10-17 | V3b Task 7 líneas idempotentes | sí: scopes `event.line.add` y `event.line.remove`, precio de catálogo con `FOR SHARE` dentro de la transacción; commit `5a51152` | revisión aprobada. No queda lectura de catálogo antes de la transacción ni idempotencia antes del candado | db 28 pruebas (idempotencia, cotizar, líneas, comisiones, candados, catálogo, aislamiento); typecheck y lint exit 0 | **en la rama** | la pantalla envía la clave en la Task 11 |
| 2026-10-17 | V3b Task 8 datos no monetarios | sí: `updateNonMonetary` acepta HOLD y CONFIRMED, rechaza fecha y el tipo para V en confirmado; commit `5fc060a` | revisión aprobada. `nonMonetaryFields` sigue con fecha apagada en ocupación y tipo apagado para V en CONFIRMED | db events-service y v1-mutations-lock 13/13; typecheck y lint exit 0 | **en la rama** | la prueba no envía solo horario; el plan solo manda la fecha |
| 2026-10-17 | V3b Task 9 consultas | sí: devoluciones en `forEvent`, `listForCustomer` en alcance; `collectedByEvents` sigue restando devoluciones `POSTED`; commit `d72ac96` | revisión aprobada | db payments-queries 6/6; typecheck y lint exit 0 | **en la rama** | la prueba no afirma `refunded`; el plan no lo pidió |
| 2026-10-17 | V3b Task 10 pantalla de devoluciones | sí: devolver y anular desde Pagos, fecha vacía, aviso de comisión cableado; commit `8d7069d` | revisión aprobada. El e2e no enciende `overBase` ni recorre los dos viewports | Playwright v3b + v3a 3/3; typecheck, lint y build exit 0 | **en la rama** | CA-25 visual y el aviso encendido son la Task 13 |
| 2026-10-17 | V3b Task 11 Precio y Datos | sí: motivo, clave y campos según estado; Guardar datos se rehabilita si falla la red; commits `6f5b78d` y `338e334` | revisión del arreglo: el `.catch` y el `.finally` están. El e2e no simula el rechazo | Playwright v3b 2/2 tras el arreglo; typecheck exit 0. Antes, el conjunto de e2e del brief 11/11 y build exit 0 | **en la rama** | `DataSummary` sigue la frase vieja; la prueba no relee la fecha |
| 2026-10-17 | V3b Task 12 ficha Pagos | sí: la ficha lista abonos en alcance con enlace al evento; commit `6c3cd06` | revisión aprobada. `listForCustomer` filtra por salón | e2e v3b + layout móvil 5/5; typecheck, lint y build exit 0 | **en la rama** | el e2e no abre vacío, anulado ni devuelto |
| 2026-10-17 | V3b Task 13 puerta | sí: sin commits de código. Una migración `20261018011308_v3b_refunds`. Recorrido Chromium a 390×844 y 1280×900 con propietario, administrador y vendedora | revisión del informe aprobada. Suites en verde. La pestaña del editor no se quedó abierta | `check:versions`, typecheck, lint exit 0 (warning previo de prettier); `pnpm test` 164/164; `pnpm test:db` 231/231; build exit 0; `pnpm test:e2e` 14/14; `migrate diff` sin diferencia | **en la rama** | el spec no recibió las decisiones `[spec]` ni los scopes nuevos; hace falta tu aprobación |

### Plantilla (copiar al cerrar)

```
### YYYY-MM-DD — Vn Task N: <título>
- Req/CA: R-.. / CA-..
- Implementado: <sí/no + qué archivos>
- Verificado: <sí/no + cómo>
- Pruebas ejecutadas: `comando` → exit N; <qué falló o pasó>
- Revisión visual (si pantalla): móvil / escritorio; carga, error, vacío, overflow
- Pendientes / desviaciones:
```

## Distinciones

- **Implementado:** el cambio está en el árbol (y commit, si el usuario lo pidió).
- **Verificado:** alguien corrió las pruebas o la revisión renderizada y anotó el resultado aquí.
- Un CA del spec no está verificado por el hecho de existir en el plan.
