# Compilación — 2026-10-16

HEAD al escribir esto: `9e6e346` en `main`, ya en `origin/main`. Si Git ya avanzó, manda `git log`, no este número.

## Dónde vamos

V2 y el primer cierre de correcciones están en `main` y empujados. El siguiente trabajo es el segundo cierre, `docs/superpowers/plans/2026-10-16-v2-correcciones-2-implementation.md`. Su predecesor ya está integrado: hay candado al cotizar y `HOLD_EXPIRED` al reprogramar un apartado vencido.

## Hecho (no rehacer)

- V1: clientes, catálogo mínimo, eventos `DRAFT`/`QUOTED`, captura rápida, calendario, ficha y detalle.
- V2: apartar, confirmar sin anticipo, extender, reprogramar, cancelar con cargo, completar, bloqueo administrativo, calendario de 5 estados, teléfono en vivo y «Nueva reserva». Migración `20261015132200_v2_occupancy_holds`. No se editaron las migraciones anteriores.
- Correcciones 1: candado en cotizar, quitar línea y guardar datos; horario validado antes de los buffers; fechas civiles reales; el mismo vendedor no reescribe la tasa; el calendario marca los días que toca la ocupación; el aviso de teléfono no sobrevive a otro número; los formularios conservan la clave y lo escrito; quitar bloqueo pide confirmación; ESLint ignora `.worktrees`.
- Inicio real (`/inicio`) sigue siendo el saludo de V0. Las cifras están en `/prototipo/inicio` y en V7.
- Catálogo de paquetes y servicios: mínimo e incompleto (nombre y precio, solo el propietario edita).

## Dejado así a propósito

No lo reabras en el segundo cierre salvo que el usuario lo pida. El alcance del primer cierre lo sacó:

- D-B: un bloqueo no expira en línea un apartado vencido.
- D-D: Datos y Precio no se editan en `HOLD`/`CONFIRMED`. El segundo plan solo cambia el borrado de líneas por una anulación con marca.
- C-4: la carrera de `timeZoneLockedAt` no se tocó.
- C-11: `events.complete` no registra latido. Solo `holds.expire` aparece en el health.
- D-C: aviso al vendedor al vencer un apartado, y sugerir la etapa Ganado al confirmar (§3.3). Siguen sin entrega. El segundo plan deja la etapa Cotizado como está y pide anotar la desviación en el spec; no la implementa.
- Pagos, citas, fusión de fichas, KPIs de Inicio y turnos (`SHIFTS`) no entran.

## Qué no reabrir

- No editar migraciones aplicadas: `20261012213505_init`, `20261013203336_appearance_and_modules`, `20261014194003_customers_events_catalog`, `20261015132200_v2_occupancy_holds`. El segundo plan trae una migración nueva, solo esa.
- La revisión renderizada de V2 (móvil 390×844 y escritorio) no se hizo. El segundo plan la incluye. No la declares hecha.

## Siguiente paso

Ejecutar `docs/superpowers/plans/2026-10-16-v2-correcciones-2-implementation.md` desde la tarea 1, en `main` o en un worktree nuevo a partir de `main`.
