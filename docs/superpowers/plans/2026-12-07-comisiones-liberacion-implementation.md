# Comisiones liberadas por evento — plan de implementación

**Meta:** la comisión se sigue anotando al cobrar, pero solo se puede pagar desde el día del evento.

**Aprobación:** el usuario aprobó la opción A el 2026-12-07 (D-36, spec r31). Predecesor integrado: V6b y r27.

**Requisitos y criterios:** R-08, R-12 · CA-8, CA-12, CA-16 (g) · D-19, D-33, D-36.

**Restricciones:** sin migración; los asientos no se editan ni se borran; nada de estados derivados almacenados; tiempo solo con `src/lib/time`.

## Regla

- Liberado: evento `CONFIRMED` o `COMPLETED` cuya `eventDate` ya llegó en la zona del evento.
- Cancelado: sus asientos no suman a disponible ni a por liberar.
- Cualquier otro estado, o fecha futura: por liberar.
- Pagos de comisión y sus anulaciones (sin evento): siempre en disponible.
- Disponible puede ser negativo y se compensa con comisiones siguientes.

## Tareas

- [ ] 1. `src/modules/commissions/domain/release.ts` con `releaseState` y `splitBalance`; prueba unitaria primero (`tests/unit/commission-release.test.ts`).
- [ ] 2. `commissionsService.split` reemplaza a `balance`; `payCommission` paga hasta lo disponible. Pruebas: `tests/db/pay-commission.test.ts`, `tests/db/ca12-commissions.test.ts`.
- [ ] 3. `commissionsQueries`: disponible y por liberar; lo generado del Administrador no cuenta cancelados. Prueba: `tests/db/commission-queries.test.ts`.
- [ ] 4. Reportes: la comisión de un cancelado no cuenta en el resultado (`reports/lens.ts`, `reports/queries.ts`). Prueba: `tests/db/reports-lens.test.ts`.
- [ ] 5. Pantalla Comisiones: «Disponible», «Por liberar» y etiqueta por evento; sin botón «Pagar» si no hay disponible. E2E y semilla `v6b`.
- [ ] 6. Documentación: `docs/funciones/comisiones.md`, manual, QA, `docs/status.md`; `docs:check`.

Estado 2026-12-07: las seis tareas están escritas en `feat/comisiones-liberacion`. Las casillas quedan abiertas hasta correr las pruebas de base, el E2E y la revisión renderizada.

## Fuera de alcance

Cambiar cuándo se escribe el devengo, el aviso «Comisión sobre la base» y la tasa por evento.
