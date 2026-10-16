# V2 Correcciones tras la revisión — alcance corto

> Borrador para revisión del usuario. No es el plan TDD; con este alcance aprobado se escribe el plan (`writing-plans`). Base: revisión de solo lectura de `496938b..af86513` (17 revisores, uno por tarea, 2026-10-15). Spec: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md`. Alcance original: `docs/superpowers/plans/2026-10-14-v2-ocupacion-apartados-scope.md`.

**Objetivo:** cerrar los defectos de V2 antes de pasar a V3. Sin funcionalidad nueva y sin migración nueva, salvo que una corrección la exija.

**Estado de la puerta (2026-10-15):** `check:versions`, `typecheck`, `test` (unitarias), `test:db` (32 archivos, 142 pruebas), `build` y `test:e2e` (3/3) en verde. `pnpm lint` falla solo porque analiza `.worktrees/` (ver C-10).

Clasificación revisada por el usuario el 2026-10-16. Cada corrección lleva su prueba de riesgo (Vitest contra PostgreSQL real salvo que se diga otra cosa).

## 1. Debían quedar en V2 — se corrigen en este cierre

- **C-1 Mutaciones de V1 sin candado.** El alcance de V2 solo mandó el candado en cancelar y cambiar vendedor; no asignó el resto a otro plan, se omitió. `quoteEventLine`, `removeEventLine` (`src/usecases/quote-event-line.ts`) y `eventsService.updateNonMonetary` (`src/modules/events/service.ts`) leen con `findUnique` y escriben sin condición. Con un apartado en juego pueden dejar un evento cotizado con la fecha ocupada, devolver un cancelado a cotizado, o mover `eventDate` debajo de una ocupación viva (I-02b).
  - Corrección: `lockEventInScope` y estado comprobado bajo el candado en las tres vías; `DRAFT→QUOTED` como `updateMany … WHERE status='DRAFT'`.
  - Prueba: dos conexiones con `waitForLockWait` (gana `holdEvent` → la línea o el guardado recibe error y el evento sigue `HOLD`).
- **C-5 Cambiar vendedor al mismo vendedor reescribe la tasa.** V2 reescribió `changeSeller`; volver a copiar `defaultCommissionBps` aunque el vendedor no cambie contradice D-19. Corrección: rechazar si `sellerId` es el actual.
- **C-6 Día "libre" con ocupación real.** El alcance dice que un día está libre solo si no hay ocupación real; el plan pintó solo `eventDate`. Un evento que cruza medianoche, o cuyo buffer cae al día siguiente, sigue abriendo la captura ese día. Corrección: marcar también los días que toca `occupancies.period` de eventos `HOLD`/`CONFIRMED`/`COMPLETED`, igual que `listBlocks`.
- **C-7 Aviso viejo de duplicado.** En la captura rápida, el aviso del servidor sigue ofreciendo "Usar este cliente" después de cambiar el teléfono. Corrección: mostrarlo solo si `phone === alertPhone`; si no, la sugerencia en vivo del número nuevo. Prueba: Playwright.
- **C-8 Clave idempotente perdida en el Detalle.** `useSubmit` (`eventos/[id]/scheduling-actions.tsx`) no tiene `try/finally`: un fallo de red pierde la clave y deja "enviando" pegado. Corrección: `try/finally` y conservar la clave en el reintento.
- **C-9 Formularios que se vacían con error.** React 19 limpia los campos no controlados al terminar la acción aunque devuelva error (Detalle, bloqueo, cancelar, nueva reserva). Corrección: conservar lo enviado (campos controlados o valores devueltos en el `Result`), como ya hace la captura rápida.
- **D-A Reprogramar un apartado ya vencido.** Hoy responde éxito y el minuto siguiente lo expira el cron; el plan ni refresca el vencimiento ni lo rechaza. No es de V3. **Decidido (2026-10-16): rechazar** con "El apartado venció; extiéndelo primero".

## 2. Hueco heredado que se corrige en este cierre

- **C-2 Horario invertido aceptado por los buffers.** `computePeriod` es de V0 y el alcance prohibió reimplementarlo, pero ahora Apartar y Bloquear convierten esas horas en ocupación real. Con buffers 60/60, 18:00–17:00 sin "cruza medianoche" pasa la duración mínima. Corrección: validar `fin > inicio + 15 min` antes de aplicar buffers, dentro de `computePeriod`.

## 3. Dejadas así a propósito — no se tocan

- **D-B** Un bloqueo no expira apartados en línea; choca por la exclusión (plan y §5.4). La opción contraria reabriría esa decisión.
- **D-D** Datos y Precio solo se editan en borrador y cotizado; editar líneas en apartado o confirmado se decide con el saldo, en V3.
- **D-C** Aviso al vendedor al vencer un apartado (§3.2) y sugerir etapa Ganado al confirmar (§3.3): fuera de V2. Se anotan como pendientes en `docs/status.md`, sin implementarlos.
- **C-4** Carrera de D-23 entre apartar/bloquear y cambiar zona: el alcance dejó intacto el rechazo de V0 y la carrera solo existe antes de la primera ocupación. No se abre esa vía.
- **C-11** Latido de `events.complete`: el plan solo pidió el de `holds.expire`; §8.3 habla de latido por cron, así que es un hueco del plan frente al spec, no una pieza de V3.

## 4. Sin entrega asignada — entran en este cierre (decidido 2026-10-16)

- **C-3 Fechas imposibles.** `localDateSchema` solo usa regex: `2030-02-31` se guarda como fecha del evento y ocupa el 3 de marzo. Viene de V1; V2 lo hereda en la captura y en los datos.
- **C-10 Lint con worktrees.** `pnpm lint` en `main` falla por el `.next` del worktree de V2. No es comportamiento de producto; se resuelve ignorando `.worktrees/**` en `eslint.config.mjs` o retirando el worktree.
- **C-12 "Quitar bloqueo" sin confirmación.** La pantalla de V2 lo describe sin confirmación; si el spec exige confirmar toda acción irreversible, el alcance de V2 no lo escribió.

## Fuera de este alcance

Pagos, citas, fusión de clientes, KPIs. Los huecos de cobertura de pruebas sin escenario de fallo (casos faltantes en `complete-event`, `admin-block`, DST) se agregan solo junto a la corrección que los toca.
