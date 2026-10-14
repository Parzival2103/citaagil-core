# Estado del proyecto — Cita Ágil

Última actualización: 2026-10-14 (V1 en `main`; entradas de UX anotadas para el brainstorm de V2). Coordinador únicamente.

Al abrir esta sesión, este archivo decía que el trabajo seguía en `v0.5-visual` (`1ca8a48`) y que V1 aún no se planeaba. Git ya estaba en `main` (`992578b`), 26 commits por delante de `origin/main`, con el alcance y el plan de V1 commiteados. No se reescribió ese historial: la entrega de abajo es lo que esta sesión integró encima.

## Estado actual

**Fase:** V1 en `main` (avance rápido hasta `fc314f9`, más esta nota). Sin push. V0.5 sigue cerrado.

**Catálogo de Paquetes/Servicios: mínimo e incompleto.** Solo nombre y precio, y solo el propietario edita. No hay categorías, variantes ni imágenes. Una ampliación futura no debe tratarlo como pieza terminada.

| Pieza | Estado |
|---|---|
| Spec | r4 |
| Plan V0 | ejecutado: `docs/superpowers/plans/2026-10-12-v0-foundation.md` |
| Plan V0.5 | ejecutado: `docs/superpowers/plans/2026-10-13-v0.5-implementation.md`. Alcance: `docs/superpowers/plans/2026-10-12-v0.5-visual-system.md` |
| Plan V1 | ejecutado en `v1-clientes-calendario`: `docs/superpowers/plans/2026-10-14-v1-clientes-calendario-implementation.md`. Alcance: `docs/superpowers/plans/2026-10-14-v1-clientes-calendario-scope.md` |
| Código | V0 + V0.5, más clientes compartidos, catálogo mínimo, eventos `DRAFT`/`QUOTED`, captura rápida, calendario de lectura con marcador «Interés», ficha de cliente y detalle de evento |
| Git | `main` local, sin push. La rama de trabajo se fusionó y se eliminó |
| Pruebas de cierre de V1 | en `main`, 2026-10-14: `pnpm test` 100/100; `pnpm test:db` 81/81; `pnpm test:e2e` 1/1. Antes, en el cierre de la rama: typecheck, lint y build exit 0 (warning preexistente de `prettier.config.mjs`) |

La pantalla de apariencia y los tres prototipos sí se recorrieron con sesión de propietario en esta sesión (CLI `reset-access` + login), en ambos tamaños de viewport.

## Bloqueantes

Ninguno para el código de V1. No se tocaron `20261012213505_init` ni `20261013203336_appearance_and_modules`. La migración nueva es `20261014194003_customers_events_catalog`. `main` no está en el remoto.

## Siguiente tarea

Brainstorm de V2 (ocupación y apartados). Llevar estas dos entradas de UX, acordadas el 2026-10-14, sin implementarlas todavía:

1. Al escribir el teléfono en el alta de cliente y en la captura rápida, consultar antes de guardar y poder elegir el cliente que ya existe. No es fusión de fichas: la fusión sigue diferida (reasigna eventos, citas y pagos).
2. Desde la ficha de cliente, crear un evento. Crear una cita desde esa misma ficha se discute en este brainstorm; el módulo de citas sigue asignado a V5.

Cuando se diseñen, sus pruebas son Vitest (servicio y caso de uso) y Playwright (el recorrido en pantalla). El aviso actual de V1 —mostrar el nombre y «Crear uno nuevo de todos modos»— queda como está.

No hay KPIs de Inicio, pagos ni `Occupancy` de eventos.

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
