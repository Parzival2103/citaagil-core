# Hallazgos de la entrega de documentación

Spec: `docs/superpowers/specs/2026-10-21-documentacion-design.md` §6. Esta entrega **no** corrige código ni spec: anota y propone. El coordinador decide.

| ID | Dónde | Qué pasa | Fuente | Propuesta | Decisión |
|---|---|---|---|---|---|
| H-01 | `docs/agent/compilacion.md` | Describe V3b en curso; `main` ya tiene V4b y V5 está en ejecución | `git log`, `docs/status.md` | Reescribir en el cierre (coordinador) | Task 14 |
| H-02 | Cabecera del spec del producto | Dice «implementación no iniciada» (r4) | spec línea 3 | Actualizar la cabecera con aprobación del usuario | Usuario |
| H-03 | Plan maestro, tabla de entregas | V2 figura «pendiente de brainstorm» y V4 «pendiente», aunque ambas están en `main` | plan maestro | Corregir las filas | Task 14 |
| H-04 | `src/modules/commissions`, `tests/db/ca12-commissions.test.ts` | Hay código de comisiones aunque el módulo es V6 | árbol | Aclarar qué está Disponible (Task 7) | Pendiente |
| H-05 | `docs/decisions.md` D-26, D-27 | Están en el índice pero no en el spec del producto | `docs/decisions.md` | Escribirlas en el spec con aprobación del usuario | Usuario |
