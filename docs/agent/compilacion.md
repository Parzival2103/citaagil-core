# Compilación — 2026-10-16

HEAD al escribir esto: `55cad7d` en `v2-correcciones-2`. `main` sigue en `27c187e`. Si Git ya avanzó, manda `git log`, no este número.

## Dónde vamos

El segundo cierre de V2 está en `v2-correcciones-2`, sin fusionar. El plan ejecutado es `docs/superpowers/plans/2026-10-16-v2-correcciones-2-implementation.md`.

## Hecho (no rehacer)

- V1, V2 y el primer cierre de correcciones, ya en `main`.
- Este cierre: reintento acotado y timeouts de sesión (§5.4); candado antes de la idempotencia y sin no-ops de expiración (§5.5); cron `maintenance.cleanup` (§8.3); quitar una línea la anula (`removedAt`, `removedById`); el contratado no queda negativo y el vendedor no quita importe libre ni se salta su tope (§5.6, D-20); el vendedor nuevo tiene el salón (D-05); no se archiva ni se cambia el modo de un salón con reservas vivas, y el guardado compara el modo con el salón ya bloqueado. Migración `20261016202742_event_lines_removed_at`.
- Revisión renderizada de V2 con los tres roles, en 390×844 y 1280×800. No la repitas como si faltara.

## Dejado así a propósito

- D-B, D-D (salvo la anulación de líneas), C-4 y C-11.
- §3.3: la etapa solo pasa de Contactado a Cotizado. Falta anotarlo en el spec; no se implementó el aviso al vendedor ni sugerir Ganado.
- Pagos, citas, fusión de fichas, KPIs de Inicio y turnos (`SHIFTS`).
- Un id de cliente que no existe responde HTTP 500. El evento de otro salón sí es 404.

## Qué no reabrir

- No editar migraciones aplicadas, incluida `20261016202742_event_lines_removed_at`.
- `prisma migrate dev --create-only` puede crear una carpeta vacía aunque no haya deriva. No la commitees.

## Siguiente paso

Integrar `v2-correcciones-2` a `main` cuando el usuario lo pida. No hay tarea pendiente de ese plan.
