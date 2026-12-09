# Comentarios posteriores en eventos realizados — plan de implementación

**Meta:** el Propietario y el Administrador dejan comentarios sobre cómo salió un evento realizado, sin tocar sus datos ni sus notas.

**Aprobación:** el usuario aprobó el 2026-12-09 la lista de comentarios y pidió que el vendedor la vea (D-37, spec r33). Predecesor integrado: V6b y r32.

**Requisitos y criterios:** R-19 · CA-30 · D-34, D-37 · I-09, I-10.

**Restricciones:** una migración, solo aditiva; los comentarios no se editan ni se borran; Server Action = `requireCtx()` → `eventsService` → `Result<T>`.

## Regla

- Se escriben solo con el evento `COMPLETED`: Propietario y Administrador del salón.
- Los ve quien ve el detalle del evento (D-34): Propietario, Administrador del salón y vendedor asignado. El vendedor no escribe.
- Texto de 1 a 2000 caracteres, con autor y fecha. No salen en documentos ni mensajes. En todos los planes.

## Archivos

- `prisma/schema.prisma` y migración `20261209120000_event_comments`.
- `src/modules/events/domain/comments.ts`, `schemas.ts`, `service.ts`, `queries.ts`.
- `src/app/(app)/eventos/[id]/`: `actions.ts`, `event-comments.tsx`, `event-detail-view.tsx`, `page.tsx`, `event-history-tab.tsx`.

## Tareas

- [ ] 1. Regla de dominio con prueba unitaria primero (`tests/unit/event-comments-policy.test.ts`).
- [ ] 2. Migración, `eventsService.addComment` y `eventsQueries.listComments`. Prueba: `tests/db/event-comments.test.ts`.
- [ ] 3. Sección «Comentarios posteriores» en la pestaña Datos y «Comentario agregado» en Historial.
- [ ] 4. Documentación: catálogo, manual, QA, técnica, `docs/status.md`; `docs:check`.

## Fuera de alcance

Editar o borrar comentarios, adjuntar fotos, avisos, reportes de comentarios y el texto de EVT-RN-19 (H-26).

Estado 2026-12-09: las cuatro tareas están escritas en `claude/cranky-mestorf-b18f4d`. Las casillas quedan abiertas hasta correr la prueba de base y la revisión renderizada.
