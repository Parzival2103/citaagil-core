# Compilación — 2026-10-15

HEAD al escribir esto: `496938b` en `main` local, sin push. Si Git ya avanzó, manda `git log`, no este número.

## Dónde vamos

V1 está en `main` y verificado. El alcance de V2 está cerrado (`087038d`) y el plan TDD está escrito y revisado (`496938b`). SDD de V2 no ha empezado.

## Hecho (no rehacer)

- V1: clientes, catálogo mínimo, eventos `DRAFT`/`QUOTED`, captura rápida, calendario con «Interés», ficha y detalle. Pruebas en `main` el 2026-10-14: `pnpm test` 100/100, `pnpm test:db` 81/81, `pnpm test:e2e` 1/1.
- Inicio real (`/inicio`) sigue siendo el saludo de V0. Las cifras están en `/prototipo/inicio` y en V7. No las adelantes.
- El aviso de teléfono de V1 solo informa al guardar. La consulta al escribir y «Usar este cliente» entran en el plan de V2, no ahora sueltas.
- Catálogo de paquetes y servicios: mínimo e incompleto (nombre y precio, solo el propietario edita).

## Decisiones ya escritas en el plan de V2

No las vuelvas a discutir salvo que el usuario lo pida. Están al cierre de la tarea 18 en `docs/superpowers/plans/2026-10-15-v2-ocupacion-apartados-implementation.md`:

- Datos y Precio solo se editan en `DRAFT`/`QUOTED`.
- «Marcar realizado» espera a que la ocupación haya terminado.
- `EXPIRED` y `CANCELLED` no se pintan en el calendario.
- Turnos (`SHIFTS`) no se apartan ni se bloquean en V2.
- Citas, pagos, fusión de fichas y KPIs de Inicio no entran en V2.

## Qué no reabrir

- No implementar V2 en este archivo. El siguiente paso es SDD del plan, cuando el usuario lo pida.
- No editar migraciones ya aplicadas: `20261012213505_init`, `20261013203336_appearance_and_modules`, `20261014194003_customers_events_catalog`.

## Siguiente paso

Ejecutar `docs/superpowers/plans/2026-10-15-v2-ocupacion-apartados-implementation.md` desde la tarea 1, con el alcance `docs/superpowers/plans/2026-10-14-v2-ocupacion-apartados-scope.md`. El usuario ya confirmó que el plan está listo para SDD; falta que lo pida.
