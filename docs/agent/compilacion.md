# Compilación — 2026-10-16

HEAD al escribir esto: `8983ec2` en `main`. Este archivo se commitea encima. Si Git ya avanzó, manda `git log`, no este número.

## Dónde vamos

V2 está cerrado en `main` (merge `e33ef7b`). El siguiente trabajo es V3a: `docs/superpowers/plans/2026-10-16-v3a-pagos-implementation.md`. Alcance: `docs/superpowers/plans/2026-10-16-v3-pagos-saldo-scope.md`.

## Hecho (no rehacer)

- V1, V2 y los dos cierres de correcciones, ya en `main`.
- Cierre 2: reintento y timeouts (§5.4); candado antes de la idempotencia (§5.5); cron `maintenance.cleanup`; líneas anuladas (`removedAt`); contratado nunca negativo; vendedor con el salón (D-05); salón con reservas vivas no se archiva ni cambia de modo. Migración `20261016202742_event_lines_removed_at`.
- Revisión renderizada de V2 con los tres roles, en 390×844 y 1280×800.
- Planes V3a y V3b commiteados. V3b exige líneas idempotentes y el precio de catálogo bajo el candado.

## Dejado así a propósito

- D-B, C-4 y C-11. D-D (cambio de líneas con pagos) es V3b.
- §3.3: la etapa solo pasa de Contactado a Cotizado. Falta anotarlo en el spec, con aprobación, antes de cerrar V3a.
- Citas, fusión de fichas, KPIs de Inicio y turnos (`SHIFTS`).
- Un id de cliente que no existe responde HTTP 500. La tarea 0 de V3a lo pasa a 404.

## Qué no reabrir

- No editar migraciones aplicadas, incluida `20261016202742_event_lines_removed_at`.
- `prisma migrate dev --create-only` puede crear una carpeta vacía aunque no haya deriva. No la commitees.
- V3b no empieza hasta que V3a esté fusionado.

## Siguiente paso

Ejecutar la tarea 0 de `docs/superpowers/plans/2026-10-16-v3a-pagos-implementation.md` en el worktree de V3a.
