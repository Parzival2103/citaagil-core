# Compilación — 2026-10-17

HEAD al escribir esto: `968e517` en `origin/main`. V3b corre en `.worktrees/v3b-devoluciones` (`v3b-devoluciones`). Si Git ya avanzó, manda `git log`, no este número.

## Dónde vamos

V3a está fusionado (`68e85b6`). El trabajo en curso es V3b: `docs/superpowers/plans/2026-10-16-v3b-devoluciones-lineas-implementation.md`, Task 0. Alcance: `docs/superpowers/plans/2026-10-16-v3-pagos-saldo-scope.md`.

## Hecho (no rehacer)

- V1, V2, los dos cierres de correcciones y V3a, ya en `main`.
- V3a: pagos, saldo, anulación, abono al apartar o extender. Migración `20261017200226_v3a_payments`.
- La rama `v3a-pagos` y su worktree siguen, pero no tienen commits fuera de `main`.

## Dejado así a propósito

- D-B, C-4 y C-11.
- §3.3 y las decisiones `[spec]` del alcance de V3 no se escribieron en el spec: hace falta aprobación.
- La revisión renderizada de V3a no tiene evidencia. Se recorre en la Task 13 de V3b.
- Citas, fusión de fichas, KPIs de Inicio y turnos (`SHIFTS`).

## Qué no reabrir

- No editar migraciones aplicadas, incluida `20261017200226_v3a_payments`.
- `prisma migrate dev --create-only` puede crear una carpeta vacía aunque no haya deriva. No la commitees.
- Una sola migración nueva en V3b (Task 1), con las FK de `by_id` de anulaciones y devoluciones.
- No reabrir el plan de V3a ni el de correcciones.

## Siguiente paso

Task 1 de `docs/superpowers/plans/2026-10-16-v3b-devoluciones-lineas-implementation.md` en el worktree de V3b. La Task 0 ya está en la rama (`cfe774a`..`48abf9e`). El punto 5 (FK de `by_id`) entra en la migración de esta Task 1, junto con las relaciones de Prisma en ambos lados.
