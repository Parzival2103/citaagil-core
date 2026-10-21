# Hallazgos de la entrega de documentación

Spec: `docs/superpowers/specs/2026-10-21-documentacion-design.md` §6. Esta entrega **no** corrige código ni spec: anota y propone. El coordinador decide.

| ID | Dónde | Qué pasa | Fuente | Propuesta | Decisión |
|---|---|---|---|---|---|
| H-01 | `docs/agent/compilacion.md` | Describe V3b en curso; `main` ya tiene V4b y V5 está en ejecución | `git log`, `docs/status.md` | Reescribir en el cierre (coordinador) | Task 14 |
| H-02 | Cabecera del spec del producto | Dice «implementación no iniciada» (r4) | spec línea 3 | Actualizar la cabecera con aprobación del usuario | Usuario |
| H-03 | Plan maestro, tabla de entregas | V2 figura «pendiente de brainstorm» y V4 «pendiente», aunque ambas están en `main` | plan maestro | Corregir las filas | Task 14 |
| H-04 | `src/modules/commissions`, `tests/db/ca12-commissions.test.ts` | Hay código de comisiones aunque el módulo es V6 | árbol | Aclarar qué está Disponible (Task 7) | Pendiente |
| H-05 | `docs/decisions.md` D-26, D-27 | Están en el índice pero no en el spec del producto | `docs/decisions.md` | Escribirlas en el spec con aprobación del usuario | Usuario |
| H-06 | `src/app/(app)/(v0)/configuracion/empresa`, `src/modules/settings/service.ts` | El spec da al propietario la configuración de políticas (horas de apartado, anticipo mínimo, descuento máximo del vendedor, plazo de liquidación), pero en `main` la única política con pantalla es el contrato automático; el resto solo existe en el servicio y en los valores por defecto | spec línea 214 (matriz §4.3) y línea 467 (onboarding «Políticas»); `settings/service.ts` | Documentar los valores por defecto como fijos hasta V8, o confirmar con el coordinador si hace falta una pantalla antes | Pendiente |
| H-07 | `src/app/(app)/calendario/quick-capture-sheet.tsx` | Tras guardar la captura rápida, la hoja ofrece solo «Completar»; el spec prevé también «Apartar ahora» y «Apartar y abonar» en ese momento (hoy se hacen desde el detalle del evento) | spec línea 473 (§7); código de la hoja | Describir el comportamiento del código; decidir si el spec o la hoja cambia | Pendiente |
| H-08 | `src/modules/scheduling/status-paint.ts` | El calendario agrupa Borrador y Cotizado bajo el rótulo «Interés», que no aparece en el spec; el spec solo usa «fecha de interés» como campo | `status-paint.ts` (`CALENDAR_PAINT`); spec | Anotar el rótulo en el glosario y en el catálogo; decidir si el spec lo incorpora | Pendiente |
