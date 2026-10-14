# Estado del proyecto — Cita Ágil

Última actualización: 2026-10-13 (plan TDD de V0.5). Coordinador únicamente.

## Estado actual

**Fase:** V0 integrado en `main` (`9357eea`, etiqueta local `v0.0.0-v0`). No se ha hecho push. La dirección visual de V0.5 está aprobada en `docs/superpowers/proposals/2026-10-12-v0.5-propuesta-visual.html` (2026-10-13). Esa nota no cierra V0.5: la puerta se anota cuando el usuario recorra `/prototipo/*`. Siguiente tarea: ejecutar Task 1 del plan TDD. No implementar V1.

| Pieza | Estado |
|---|---|
| Spec | r4 |
| Plan V0 | ejecutado: `docs/superpowers/plans/2026-10-12-v0-foundation.md` |
| Plan V0.5 | TDD: `docs/superpowers/plans/2026-10-13-v0.5-implementation.md`. Alcance: `docs/superpowers/plans/2026-10-12-v0.5-visual-system.md` |
| Código | scaffold, auth, permisos, dinero, tiempo, schema con exclusión, worker, CLI, imagen, CI. Sin tema ni prototipos |
| Git | `main` en `9357eea` |
| Pruebas de cierre | unitarias 47, base de datos 37, `pnpm build`, `ci-smoke` exit 0 (reportadas en las tareas; la revisión final no las reejecutó) |

La pantalla de configuración con sesión de propietario no se recorrió en el navegador en esta sesión. Sin cookie, `/inicio` y `/configuracion/empresa` responden 307 a `/login`.

## Bloqueantes

Ninguno para ejecutar el plan TDD de V0.5. Antes de los prototipos: ampliar el matcher de `src/proxy.ts` (Task 8) y la migración de apariencia no debe borrar el SQL escrito a mano de la migración inicial (exclusión, checks, `btree_gist`).

Puerta de pantallas de negocio: tu aprobación visual al cerrar V0.5.

## Siguiente tarea

Ejecutar Task 1 de `docs/superpowers/plans/2026-10-13-v0.5-implementation.md` (contraste). No implementar V1. La aprobación de la propuesta HTML no sustituye la puerta de `/prototipo/*`.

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
